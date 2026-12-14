// Stage 4 - run_loop, schedulers, sync_wait.
#include "support/harness.hpp"

#define CPPATLAS_STAGE_NUM 4
#define CPPATLAS_STAGE "stage 4 (run-loop-and-sync-wait)"
#include "support/exec_preflight.hpp"
CPPATLAS_STAGE_GATE(exec_preflight::all);

using namespace cppatlas;
using test::channel;
using test::recorder;
namespace vocab = ::my::execution;

namespace {

// Heap-allocates an operation state so it can outlive the scope that made it
// (an immovable prvalue goes straight into `new`).
template <class ex, class S, class R>
auto connect_on_heap(S&& s, R&& r) {
    using op_t = typename ex::template connect_result_t<S, R>;
    return std::unique_ptr<op_t>(new op_t(ex::connect(static_cast<S&&>(s), static_cast<R&&>(r))));
}

}  // namespace

CPPATLAS_TEST("run_loop: schedule() completes only when run() runs it, on the thread that calls run()") {
    typename ex::run_loop loop;
    auto sch = loop.get_scheduler();
    recorder<> rec;
    auto op = ex::connect(ex::schedule(sch), rec.receiver());
    ex::start(op);
    VERIFY(expect::not_completed(rec, "schedule(run_loop scheduler) after start() and before run()",
                                 "start() must only QUEUE the operation; run() executes it"));
    loop.finish();
    loop.run();
    REQUIRE_VERIFY(expect::completed(rec, channel::value, "schedule(sch) after loop.finish(); loop.run()",
                                     "run() must execute every queued operation before returning"));
    CHECK_MESSAGE(rec.thread_id() == std::this_thread::get_id(), "the operation must complete on the thread calling run()");
}

CPPATLAS_TEST("run_loop: queued work runs in FIFO order") {
    typename ex::run_loop loop;
    auto sch = loop.get_scheduler();
    test::order_trace trace;
    auto mk = [&trace](int i) { return [&trace, i] { trace("run " + std::to_string(i)); }; };
    recorder<> r1, r2, r3;
    auto a = ex::connect(ex::then(ex::schedule(sch), mk(1)), r1.receiver());
    auto b = ex::connect(ex::then(ex::schedule(sch), mk(2)), r2.receiver());
    auto c = ex::connect(ex::then(ex::schedule(sch), mk(3)), r3.receiver());
    ex::start(a);
    ex::start(b);
    ex::start(c);
    loop.finish();
    loop.run();
    VERIFY(expect::order(trace.events(), {"run 1", "run 2", "run 3"}, "three operations started in order 1, 2, 3",
                                "run_loop's queue must be FIFO: push at the tail, pop at the head"));
}

CPPATLAS_TEST("run_loop: work queued while run() is running also runs, and run() waits for finish()") {
    typename ex::run_loop loop;
    auto sch = loop.get_scheduler();
    recorder<> first, second;
    std::unique_ptr<typename ex::template connect_result_t<decltype(ex::schedule(sch)), typename recorder<>::receiver_type>>
        op2;
    // The first operation, when run, queues a second one. run() must pick it up.
    auto op1 = ex::connect(ex::then(ex::schedule(sch),
                                    [&] {
                                        op2 = connect_on_heap<ex>(ex::schedule(sch), second.receiver());
                                        ex::start(*op2);
                                    }),
                           first.receiver());
    ex::start(op1);

    std::latch first_ran(1);
    recorder<> marker;
    auto op3 = ex::connect(ex::then(ex::schedule(sch), [&] { first_ran.count_down(); }), marker.receiver());
    ex::start(op3);

    std::thread runner([&] { loop.run(); });
    first_ran.wait();  // run() is now running (and will block when the queue is empty)
    loop.finish();     // from ANOTHER thread
    runner.join();
    VERIFY(expect::completed(first, channel::value, "the first scheduled operation"));
    VERIFY(expect::completed(second, channel::value, "an operation scheduled from inside run()",
                             "run() must keep popping until the queue is empty AND finish() was called"));
}

CPPATLAS_TEST("run_loop: many threads can schedule onto one loop concurrently") {
    typename ex::run_loop loop;
    auto sch = loop.get_scheduler();
    constexpr int per_thread = 2000;
    std::atomic<int> ran{0};
    auto body = [&ran]() noexcept { ran.fetch_add(1, std::memory_order_relaxed); };
    using op_t = typename ex::template connect_result_t<decltype(ex::then(ex::schedule(sch), body)),
                                                        typename recorder<>::receiver_type>;
    std::vector<std::unique_ptr<op_t>> ops_a, ops_b;
    std::vector<std::unique_ptr<recorder<>>> recs;
    for (int i = 0; i < 2 * per_thread; ++i) recs.push_back(std::make_unique<recorder<>>());
    ops_a.reserve(per_thread);
    ops_b.reserve(per_thread);

    std::latch go(3);
    std::thread runner([&] {
        go.arrive_and_wait();
        loop.run();
    });
    auto producer = [&](std::vector<std::unique_ptr<op_t>>& ops, int base) {
        go.arrive_and_wait();
        for (int i = 0; i < per_thread; ++i) {
            ops.push_back(connect_on_heap<ex>(ex::then(ex::schedule(sch), body), recs[base + i]->receiver()));
            ex::start(*ops.back());
        }
    };
    std::thread p1(producer, std::ref(ops_a), 0);
    std::thread p2(producer, std::ref(ops_b), per_thread);
    p1.join();
    p2.join();
    loop.finish();
    runner.join();
    CHECK_MESSAGE(ran.load() == 2 * per_thread, "only " << ran.load() << " of " << 2 * per_thread
                                                         << " operations ran: the queue lost work under concurrent "
                                                            "pushes (guard it with a mutex)");
    int done = 0;
    for (auto& r : recs) done += r->completions();
    CHECK(done == 2 * per_thread);
}

CPPATLAS_TEST("run_loop: schedulers compare equal for the same loop, and schedule() allocates nothing") {
    typename ex::run_loop a, b;
    CHECK(a.get_scheduler() == a.get_scheduler());
    CHECK_MESSAGE(!(a.get_scheduler() == b.get_scheduler()), "schedulers of two different run_loops compare equal");
    auto copy = a.get_scheduler();
    CHECK(copy == a.get_scheduler());
    CHECK(vocab::scheduler<decltype(copy)>);

    recorder<> rec;
    alloc_check::AllocWindow window;
    {
        auto op = ex::connect(ex::schedule(a.get_scheduler()), rec.receiver());
        ex::start(op);
        a.finish();
        a.run();
    }
    VERIFY(expect::no_allocations(window.count(), "connect + start + run of schedule(run_loop scheduler)",
                                  "make the queue intrusive: each operation state is a node with a `next` pointer"));
    VERIFY(expect::completed(rec, channel::value, "schedule(sch)"));
}

CPPATLAS_TEST("sync_wait: values come back as an optional tuple") {
    auto r = ex::sync_wait(ex::just(1, std::string("two")));
    REQUIRE(r.has_value());
    CHECK(std::get<0>(*r) == 1);
    CHECK(std::get<1>(*r) == "two");

    auto r2 = ex::sync_wait(ex::just(20) | ex::then([](int x) { return x + 22; }));
    REQUIRE(r2.has_value());
    CHECK(std::get<0>(*r2) == 42);

    auto r3 = ex::sync_wait(ex::just());
    CHECK(r3.has_value());

    auto r4 = ex::sync_wait(ex::just(MoveOnly(3)));
    REQUIRE(r4.has_value());
    CHECK(std::get<0>(*r4) == 3);
}

CPPATLAS_TEST("sync_wait: an error is thrown, stopped is an empty optional") {
    bool caught = false;
    try {
        (void)ex::sync_wait(ex::just(1) | ex::then([](int) -> int { throw test::Boom(5); }));
    } catch (const test::Boom& b) {
        caught = b.code == 5;
    }
    CHECK_MESSAGE(caught, "sync_wait must rethrow the exception_ptr it was given (std::rethrow_exception)");

    caught = false;
    try {
        (void)ex::sync_wait(ex::just_error(test::Boom(6)));
    } catch (const test::Boom& b) {
        caught = b.code == 6;
    }
    CHECK_MESSAGE(caught, "sync_wait(just_error(Boom(6))) must throw the Boom");

    auto r = ex::sync_wait(ex::just_stopped());
    CHECK_MESSAGE(!r.has_value(), "sync_wait of a stopped sender must return an empty optional");
}

CPPATLAS_TEST("sync_wait: drives the run_loop until a sender completes on ANOTHER thread") {
    test::manual<int> src;
    std::thread completer([&] {
        test::spin_until([&] { return src.waiting(); });
        src.set_value(77);
    });
    auto r = ex::sync_wait(src.sender());
    completer.join();
    REQUIRE_MESSAGE(r.has_value(), "sync_wait returned no value for a sender that completed with set_value(77)");
    CHECK(std::get<0>(*r) == 77);
}

CPPATLAS_TEST("sync_wait: work scheduled on the sync_wait's own loop runs on the calling thread") {
    // A sender whose completion schedules more work on a separate run_loop that
    // we drive ourselves - the point is that sync_wait blocks only until ITS
    // sender completes, and returns the right value.
    typename ex::run_loop loop;
    auto sch = loop.get_scheduler();
    std::thread runner([&] { loop.run(); });
    auto r = ex::sync_wait(ex::schedule(sch) | ex::then([] { return std::this_thread::get_id(); }));
    loop.finish();
    runner.join();
    REQUIRE(r.has_value());
    CHECK_MESSAGE(std::get<0>(*r) != std::this_thread::get_id(),
                  "then's function should have run on the run_loop's thread, not sync_wait's");
}
