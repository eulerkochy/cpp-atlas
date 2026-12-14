// Stage 8 - static_thread_pool, starts_on, continues_on.
#include "support/harness.hpp"

#define CPPATLAS_STAGE_NUM 8
#define CPPATLAS_STAGE "stage 8 (thread-pool)"
#include "support/exec_preflight.hpp"
CPPATLAS_STAGE_GATE(exec_preflight::all);

using namespace cppatlas;
using test::channel;
using test::recorder;
namespace vocab = ::my::execution;

namespace {

// Pools in these tests have at most 4 threads.
constexpr unsigned kThreads = 2;

template <class ex, class S, class R>
auto connect_on_heap(S&& s, R&& r) {
    using op_t = typename ex::template connect_result_t<S, R>;
    return std::unique_ptr<op_t>(new op_t(ex::connect(static_cast<S&&>(s), static_cast<R&&>(r))));
}

}  // namespace

CPPATLAS_TEST("static_thread_pool: schedule() completes on a worker thread") {
    typename ex::static_thread_pool pool(kThreads);
    auto sch = pool.get_scheduler();
    CHECK(vocab::scheduler<decltype(sch)>);
    CHECK(sch == pool.get_scheduler());
    auto r = ex::sync_wait(ex::schedule(sch) | ex::then([] { return std::this_thread::get_id(); }));
    REQUIRE(r.has_value());
    CHECK_MESSAGE(std::get<0>(*r) != std::this_thread::get_id(),
                  "work scheduled on the pool ran on the calling thread, not on a worker");
}

CPPATLAS_TEST("static_thread_pool: thousands of operations from two threads all complete") {
    constexpr int per_thread = 2000;
    std::atomic<int> ran{0};
    std::latch all_done(2 * per_thread);
    auto body = [&]() noexcept {
        ran.fetch_add(1, std::memory_order_relaxed);
        all_done.count_down();
    };
    typename ex::static_thread_pool pool(kThreads);
    auto sch = pool.get_scheduler();
    using op_t = typename ex::template connect_result_t<decltype(ex::schedule(sch) | ex::then(body)),
                                                        typename recorder<>::receiver_type>;
    std::vector<std::unique_ptr<recorder<>>> recs;
    for (int i = 0; i < 2 * per_thread; ++i) recs.push_back(std::make_unique<recorder<>>());
    std::vector<std::unique_ptr<op_t>> ops_a, ops_b;
    std::latch go(2);
    auto producer = [&](std::vector<std::unique_ptr<op_t>>& ops, int base) {
        go.arrive_and_wait();
        for (int i = 0; i < per_thread; ++i) {
            ops.push_back(connect_on_heap<ex>(ex::schedule(sch) | ex::then(body), recs[base + i]->receiver()));
            ex::start(*ops.back());
        }
    };
    std::thread p1(producer, std::ref(ops_a), 0);
    std::thread p2(producer, std::ref(ops_b), per_thread);
    p1.join();
    p2.join();
    all_done.wait();
    CHECK(ran.load() == 2 * per_thread);
    // Each receiver completes after `body` returns; wait for the last of them.
    test::spin_until([&] {
        for (auto& r : recs)
            if (!r->done()) return false;
        return true;
    });
}

CPPATLAS_TEST("static_thread_pool: the destructor finishes queued work and joins the workers") {
    constexpr int n = 200;
    std::vector<std::unique_ptr<recorder<>>> recs;
    for (int i = 0; i < n; ++i) recs.push_back(std::make_unique<recorder<>>());
    std::atomic<int> ran{0};
    std::latch gate(1);
    std::latch busy(kThreads);
    auto blocker = [&]() noexcept {
        busy.count_down();
        gate.wait();
        ran.fetch_add(1);
    };
    auto counter = [&]() noexcept { ran.fetch_add(1); };
    using sch_t = decltype(std::declval<typename ex::static_thread_pool&>().get_scheduler());
    using block_op = typename ex::template connect_result_t<decltype(ex::schedule(std::declval<sch_t&>()) | ex::then(blocker)),
                                                            typename recorder<>::receiver_type>;
    using count_op = typename ex::template connect_result_t<decltype(ex::schedule(std::declval<sch_t&>()) | ex::then(counter)),
                                                            typename recorder<>::receiver_type>;
    // The operation states outlive the pool.
    std::vector<std::unique_ptr<block_op>> blockers;
    std::vector<std::unique_ptr<count_op>> counters;
    {
        typename ex::static_thread_pool pool(kThreads);
        auto sch = pool.get_scheduler();
        // Occupy every worker, so the rest of the work is still QUEUED when the
        // pool is destroyed.
        for (unsigned i = 0; i < kThreads; ++i) {
            blockers.push_back(connect_on_heap<ex>(ex::schedule(sch) | ex::then(blocker), recs[i]->receiver()));
            ex::start(*blockers.back());
        }
        busy.wait();
        for (int i = static_cast<int>(kThreads); i < n; ++i) {
            counters.push_back(connect_on_heap<ex>(ex::schedule(sch) | ex::then(counter), recs[i]->receiver()));
            ex::start(*counters.back());
        }
        gate.count_down();
    }  // ~static_thread_pool()
    int completed = 0;
    for (auto& r : recs) completed += r->completions();
    CHECK_MESSAGE(completed == n,
                  "after ~static_thread_pool() returned, only "
                      << completed << " of " << n
                      << " scheduled operations had completed.\n-> the destructor must let the workers drain the "
                         "queue (or complete what is left with set_stopped) and join() them");
    CHECK(ran.load() <= n);
}

CPPATLAS_TEST("static_thread_pool: an operation whose token is stopped before it runs completes with set_stopped") {
    std::latch gate(1);
    std::latch busy(kThreads);
    std::stop_source stop;
    recorder<> stopped_rec;
    std::vector<std::unique_ptr<recorder<>>> blockers_rec;
    for (unsigned i = 0; i < kThreads; ++i) blockers_rec.push_back(std::make_unique<recorder<>>());
    {
        typename ex::static_thread_pool pool(kThreads);
        auto sch = pool.get_scheduler();
        auto blocker = [&]() noexcept {
            busy.count_down();
            gate.wait();
        };
        using block_op = typename ex::template connect_result_t<decltype(ex::schedule(sch) | ex::then(blocker)),
                                                                typename recorder<>::receiver_type>;
        std::vector<std::unique_ptr<block_op>> blockers;
        for (unsigned i = 0; i < kThreads; ++i) {
            blockers.push_back(connect_on_heap<ex>(ex::schedule(sch) | ex::then(blocker), blockers_rec[i]->receiver()));
            ex::start(*blockers.back());
        }
        busy.wait();
        auto op = ex::connect(ex::schedule(sch), stopped_rec.receiver(stop.get_token()));
        ex::start(op);
        stop.request_stop();
        gate.count_down();
        test::spin_until([&] { return stopped_rec.done(); });
        VERIFY(expect::completed(stopped_rec, channel::stopped, "schedule(pool) whose token was stopped while queued",
                                 "when a worker runs an operation, check the receiver's stop token first"));
        test::spin_until([&] {
            for (auto& r : blockers_rec)
                if (!r->done()) return false;
            return true;
        });
    }
}

CPPATLAS_TEST("starts_on: the sender is started on the scheduler's context") {
    typename ex::static_thread_pool pool(kThreads);
    auto r = ex::sync_wait(ex::starts_on(pool.get_scheduler(), ex::just(3) | ex::then([](int x) {
                                             return std::pair(x * 2, std::this_thread::get_id());
                                         })));
    REQUIRE(r.has_value());
    CHECK(std::get<0>(*r).first == 6);
    CHECK_MESSAGE(std::get<0>(*r).second != std::this_thread::get_id(),
                  "starts_on(pool, s) ran s on the calling thread: start s from inside a completion of "
                  "schedule(sch) (let_value is one way)");
}

CPPATLAS_TEST("continues_on: values are delivered on the scheduler's context") {
    typename ex::static_thread_pool pool(kThreads);
    typename ex::run_loop loop;
    std::thread loop_thread([&] { loop.run(); });
    const std::thread::id loop_id = loop_thread.get_id();

    auto r = ex::sync_wait(ex::starts_on(loop.get_scheduler(), ex::just(MoveOnly(5), std::string("v"))) |
                           ex::continues_on(pool.get_scheduler()) | ex::then([](MoveOnly m, std::string s) {
                               return std::tuple(m.value() * 2, s, std::this_thread::get_id());
                           }));
    loop.finish();
    loop_thread.join();
    REQUIRE(r.has_value());
    auto [v, s, tid] = std::get<0>(*r);
    CHECK(v == 10);
    CHECK(s == "v");
    CHECK_MESSAGE(tid != loop_id, "continues_on(pool) delivered the values on the run_loop thread, not on the pool");
    CHECK(tid != std::this_thread::get_id());

    auto r2 = ex::sync_wait(ex::continues_on(ex::just(1), pool.get_scheduler()));
    REQUIRE(r2.has_value());
    CHECK(std::get<0>(*r2) == 1);
}

CPPATLAS_TEST("continues_on: errors still arrive") {
    typename ex::static_thread_pool pool(kThreads);
    bool caught = false;
    try {
        (void)ex::sync_wait(ex::just(1) | ex::then([](int) -> int { throw test::Boom(2); }) |
                            ex::continues_on(pool.get_scheduler()));
    } catch (const test::Boom& b) {
        caught = b.code == 2;
    }
    CHECK(caught);
}

CPPATLAS_TEST("when_all over pool work: two workers completing together, many times") {
    typename ex::static_thread_pool pool(kThreads);
    auto sch = pool.get_scheduler();
    for (int i = 0; i < 2000; ++i) {
        auto r = ex::sync_wait(ex::when_all(ex::schedule(sch) | ex::then([i] { return i; }),
                                            ex::schedule(sch) | ex::then([i] { return i * 2; })));
        REQUIRE(r.has_value());
        REQUIRE(std::get<0>(*r) == i);
        REQUIRE(std::get<1>(*r) == i * 2);
    }
}
