// Stage 9 - Awaiting senders from coroutines: as_awaitable.
#include "support/harness.hpp"
#include "support/sender_task.hpp"

#define CPPATLAS_STAGE_NUM 9
#define CPPATLAS_STAGE "stage 9 (awaitable-senders)"
#include "support/exec_preflight.hpp"
CPPATLAS_STAGE_GATE(exec_preflight::all);

using namespace cppatlas;
using test::sender_task;

CPPATLAS_TEST("co_await a sender: one value, several values, no value") {
    auto t = []() -> sender_task<ex, int> {
        int a = co_await ex::just(40);
        auto [b, c] = co_await ex::just(1, std::string("x"));
        co_await ex::just();
        int d = co_await (ex::just(3) | ex::then([](int x) { return x - 3; }));
        co_return a + b + static_cast<int>(c.size()) + d;
    }();
    t.start();
    CHECK_MESSAGE(t.done(), "a coroutine awaiting senders that complete inside start() should run to the end "
                            "without being resumed from elsewhere");
    CHECK(t.result() == 42);
}

CPPATLAS_TEST("co_await a move-only value") {
    auto t = []() -> sender_task<ex, int> {
        MoveOnly m = co_await ex::just(MoveOnly(6));
        co_return m.value();
    }();
    t.start();
    CHECK(t.result() == 6);
}

CPPATLAS_TEST("co_await: an error is thrown inside the coroutine") {
    auto t = []() -> sender_task<ex, int> {
        try {
            co_await (ex::just(1) | ex::then([](int) -> int { throw test::Boom(4); }));
        } catch (const test::Boom& b) {
            co_return b.code;
        }
        co_return -1;
    }();
    t.start();
    CHECK_MESSAGE(t.result() == 4, "await_resume() must rethrow the sender's error inside the coroutine");

    auto t2 = []() -> sender_task<ex, void> { co_await ex::just_error(test::Boom(5)); }();
    t2.start();
    bool caught = false;
    try {
        t2.result();
    } catch (const test::Boom& b) {
        caught = b.code == 5;
    }
    CHECK_MESSAGE(caught, "co_await just_error(Boom(5)) must throw Boom(5) (a non-exception_ptr error is thrown by value)");
}

CPPATLAS_TEST("co_await: stopped throws my::execution::operation_stopped") {
    auto t = []() -> sender_task<ex, int> {
        try {
            co_await ex::just_stopped();
        } catch (const typename ex::operation_stopped&) {
            co_return 1;
        }
        co_return 0;
    }();
    t.start();
    CHECK_MESSAGE(t.result() == 1, "co_await of a stopped sender must throw my::execution::operation_stopped");
}

CPPATLAS_TEST("co_await a sender that completes on another thread: the coroutine resumes there") {
    typename ex::static_thread_pool pool(2);
    auto sch = pool.get_scheduler();
    const auto main_id = std::this_thread::get_id();
    std::latch gate(1);
    // The worker completes only after start() has returned, i.e. after the
    // coroutine really suspended; so it must be resumed on the worker.
    auto t = [](auto s, std::latch& gate) -> sender_task<ex, std::thread::id> {
        co_await (ex::schedule(s) | ex::then([&gate] { gate.wait(); }));
        co_return std::this_thread::get_id();
    }(sch, gate);
    t.start();
    gate.count_down();
    const std::thread::id resumed_on = t.result();
    CHECK_MESSAGE(resumed_on != main_id, "after co_await schedule(pool), the coroutine should continue on a pool thread");
}

CPPATLAS_TEST("co_await of senders that complete inline does not grow the stack") {
    // If await_suspend starts the operation and the completion resumes the
    // coroutine directly (h.resume() inside set_value), every co_await nests
    // one level deeper on the stack. 100000 of them would overflow it.
    constexpr int n = 100000;
    std::uintptr_t first = 0;
    std::uintptr_t deepest = 0;
    bool too_deep = false;
    auto t = [](std::uintptr_t& first, std::uintptr_t& deepest, bool& too_deep) -> sender_task<ex, long> {
        long sum = 0;
        for (int i = 0; i < n; ++i) {
            sum += co_await ex::just(1);
            const std::uintptr_t here = test::stack_marker();
            if (i == 0) first = deepest = here;
            if (here < deepest) deepest = here;
            if (first - deepest > 256 * 1024) {
                too_deep = true;
                co_return sum;
            }
        }
        co_return sum;
    }(first, deepest, too_deep);
    t.start();
    const long sum = t.result();
    CHECK_MESSAGE(!too_deep, "the stack grew by more than 256 KiB over "
                                 << sum << " co_awaits of just(1): the coroutine is being resumed from inside "
                                           "await_suspend.\n-> when the sender completes during start(), "
                                           "await_suspend must return false (continue without suspending) instead "
                                           "of the completion calling h.resume()");
    CHECK(sum == n);
}

CPPATLAS_TEST("a completion racing await_suspend resumes the coroutine exactly once") {
    constexpr int rounds = 2000;
    for (int i = 0; i < rounds; ++i) {
        test::manual<int> src;
        std::atomic<int> resumes{0};
        auto t = [](test::manual<int>& src, std::atomic<int>& resumes) -> sender_task<ex, int> {
            int v = co_await src.sender();
            resumes.fetch_add(1);
            co_return v;
        }(src, resumes);
        std::thread completer([&] {
            test::spin_until([&] { return src.waiting(); });
            src.set_value(i);  // may run while the coroutine is still inside await_suspend
        });
        t.start();
        completer.join();
        REQUIRE(t.result() == i);
        REQUIRE_MESSAGE(resumes.load() == 1, "round " << i << ": the code after co_await ran " << resumes.load()
                                                      << " times");
    }
}

CPPATLAS_TEST("a sender that completes on another thread DURING start(): the coroutine continues correctly") {
    // start() returns only after the completion ran on another thread, so
    // await_suspend sees "already completed" and must not suspend; the value
    // was written on the other thread and must be visible here (publish it
    // with release/acquire on your flag).
    auto t = []() -> sender_task<ex, long> {
        long sum = 0;
        for (int i = 0; i < 200; ++i) sum += co_await test::completes_elsewhere(i);
        co_return sum;
    }();
    t.start();
    CHECK_MESSAGE(t.done(), "the coroutine suspended although every sender had completed before start() returned");
    CHECK(t.result() == 199 * 200 / 2);
}

CPPATLAS_TEST("co_await of a sender allocates nothing (beyond the coroutine frame)") {
    auto t = []() -> sender_task<ex, int> {
        int sum = 0;
        for (int i = 0; i < 100; ++i) sum += co_await (ex::just(i) | ex::then([](int x) noexcept { return x; }));
        co_return sum;
    }();  // the frame is allocated here
    alloc_check::AllocWindow window;
    t.start();
    VERIFY(expect::no_allocations(window.count(), "100 co_awaits of just(i) | then(f)",
                                  "keep the operation state inside the awaiter (it lives in the coroutine frame): "
                                  "std::optional<connect_result_t<...>> built in place with detail::emplace_from"));
    CHECK(t.result() == 4950);
}

CPPATLAS_TEST("co_await composes with when_all and let_value on a pool") {
    typename ex::static_thread_pool pool(2);
    auto sch = pool.get_scheduler();
    auto t = [](auto sch) -> sender_task<ex, int> {
        auto [a, b] = co_await ex::when_all(ex::schedule(sch) | ex::then([] { return 20; }),
                                            ex::just(2) | ex::continues_on(sch) |
                                                ex::let_value([](int& x) { return ex::just(x + 20); }));
        co_return a + b;
    }(sch);
    t.start();
    CHECK(t.result() == 42);
}
