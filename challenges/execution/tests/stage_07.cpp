// Stage 7 - when_all: fork, join, and cancel the siblings.
#include "support/harness.hpp"

#define CPPATLAS_STAGE_NUM 7
#define CPPATLAS_STAGE "stage 7 (when-all)"
#include "support/exec_preflight.hpp"
CPPATLAS_STAGE_GATE(exec_preflight::all);

using namespace cppatlas;
using test::channel;
using test::recorder;
namespace vocab = ::my::execution;

CPPATLAS_TEST("when_all: every child's values, in argument order") {
    auto r = ex::sync_wait(ex::when_all(ex::just(1), ex::just(), ex::just(std::string("x"), 2.5)));
    REQUIRE_MESSAGE(r.has_value(), "when_all of three value senders did not produce a value");
    CHECK(std::get<0>(*r) == 1);
    CHECK(std::get<1>(*r) == "x");
    CHECK(std::get<2>(*r) == 2.5);

    auto r2 = ex::sync_wait(ex::when_all(ex::just(MoveOnly(4)), ex::just(5) | ex::then([](int x) { return x * 2; })));
    REQUIRE(r2.has_value());
    CHECK(std::get<0>(*r2) == 4);
    CHECK(std::get<1>(*r2) == 10);
}

CPPATLAS_TEST("when_all(): no children completes with set_value() right away") {
    recorder<> rec;
    auto op = ex::connect(ex::when_all(), rec.receiver());
    ex::start(op);
    VERIFY(expect::completed(rec, channel::value, "when_all() with no children",
                             "with zero children there is nothing to wait for: complete in start()"));
}

CPPATLAS_TEST("when_all: completes only after the LAST child completes, whatever the order") {
    test::manual<int> a;
    test::manual<std::string> b;
    test::manual<> c;
    recorder<int, std::string> rec;
    auto op = ex::connect(ex::when_all(a.sender(), b.sender(), c.sender()), rec.receiver());
    ex::start(op);
    REQUIRE_MESSAGE((a.waiting() && b.waiting() && c.waiting()), "start() must start every child");
    b.set_value("bee");
    VERIFY(expect::not_completed(rec, "when_all after 1 of 3 children completed"));
    c.set_value();
    VERIFY(expect::not_completed(rec, "when_all after 2 of 3 children completed",
                                 "count the children that have completed (an atomic counter) and complete only "
                                 "when it reaches zero"));
    a.set_value(7);
    REQUIRE_VERIFY(expect::completed(rec, channel::value, "when_all after all 3 children completed"));
    CHECK(rec.template value<0>() == 7);
    CHECK(rec.template value<1>() == "bee");
}

CPPATLAS_TEST("when_all: an error stops the siblings, waits for them, then reports the error") {
    test::manual<int> a;
    test::manual<int> b;  // cancellable
    test::manual<int> c;  // NOT cancellable: when_all must wait for it anyway
    recorder<int, int, int> rec;
    auto op = ex::connect(ex::when_all(a.sender(), b.cancellable_sender(), c.sender()), rec.receiver());
    ex::start(op);
    a.set_error(std::make_exception_ptr(test::Boom(3)));
    CHECK_MESSAGE(!b.waiting(), "after a child failed, the cancellable sibling is still waiting: request_stop() on "
                                "when_all's stop_source, whose token the children see through get_env()");
    VERIFY(expect::not_completed(rec, "when_all after one child failed while another is still running",
                                 "when_all must wait for EVERY child to complete before completing itself - "
                                 "the children's operation states live inside yours"));
    c.set_value(1);
    REQUIRE_VERIFY(expect::completed(rec, channel::error, "when_all after the error and the last sibling completed"));
    CHECK_MESSAGE(rec.boom_code() == 3, "when_all must report the child's error");
}

CPPATLAS_TEST("when_all: the FIRST error wins") {
    test::manual<int> a, b;
    recorder<int, int> rec;
    auto op = ex::connect(ex::when_all(a.sender(), b.sender()), rec.receiver());
    ex::start(op);
    b.set_error(std::make_exception_ptr(test::Boom(1)));
    a.set_error(std::make_exception_ptr(test::Boom(2)));
    REQUIRE_VERIFY(expect::completed(rec, channel::error, "when_all where both children failed"));
    CHECK_MESSAGE(rec.boom_code() == 1, "when_all reported the second error; keep the first one");
}

CPPATLAS_TEST("when_all: a stopped child stops the others; the result is set_stopped") {
    test::manual<int> a, b;
    recorder<int, int> rec;
    auto op = ex::connect(ex::when_all(a.sender(), b.cancellable_sender()), rec.receiver());
    ex::start(op);
    a.set_stopped();
    CHECK_MESSAGE(!b.waiting(), "a child completed with set_stopped, but the cancellable sibling was not stopped");
    VERIFY(expect::completed(rec, channel::stopped, "when_all with a stopped child"));
}

CPPATLAS_TEST("when_all: a stop request from downstream reaches every child") {
    test::manual<int> a, b;
    std::stop_source stop;
    recorder<int, int> rec;
    auto op = ex::connect(ex::when_all(a.cancellable_sender(), b.cancellable_sender()), rec.receiver(stop.get_token()));
    ex::start(op);
    stop.request_stop();
    CHECK_MESSAGE((!a.waiting() && !b.waiting()),
                  "the receiver's stop token was stopped, but when_all's children were not: register a "
                  "std::stop_callback on the receiver's token that calls request_stop() on your stop_source");
    VERIFY(expect::completed(rec, channel::stopped, "when_all after a downstream stop request"));

    // Already stopped before start(): complete with set_stopped.
    std::stop_source early;
    early.request_stop();
    recorder<int> rec2;
    test::manual<int> c;
    auto op2 = ex::connect(ex::when_all(c.cancellable_sender()), rec2.receiver(early.get_token()));
    ex::start(op2);
    VERIFY(expect::completed(rec2, channel::stopped, "when_all started with an already-stopped token"));
}

CPPATLAS_TEST("when_all: children see a stoppable token even when the receiver has none") {
    std::stop_token seen;
    recorder<> rec;
    auto op = ex::connect(ex::when_all(test::read_token(&seen)), rec.receiver());
    ex::start(op);
    VERIFY(expect::completed(rec, channel::value, "when_all(read_token)"));
    CHECK_MESSAGE(seen.stop_possible(), "when_all's children must see the token of when_all's OWN stop_source");
}

CPPATLAS_TEST("when_all: declares its completions") {
    using S = decltype(ex::when_all(ex::just(1), ex::just(std::string())));
    CHECK((test::sends<S, vocab::set_value_t(int, std::string)>));
    CHECK((test::sends<S, vocab::set_error_t(std::exception_ptr)>));
    CHECK((test::sends<S, vocab::set_stopped_t()>));
}

CPPATLAS_TEST("when_all: children completing on two threads at once complete the receiver exactly once") {
    constexpr int rounds = 2000;
    for (int i = 0; i < rounds; ++i) {
        test::manual<int> a, b;
        recorder<int, int> rec;
        auto op = ex::connect(ex::when_all(a.sender(), b.sender()), rec.receiver());
        ex::start(op);
        std::latch go(2);
        std::thread t([&] {
            go.arrive_and_wait();
            b.set_value(i + 1);
        });
        go.arrive_and_wait();
        a.set_value(i);
        t.join();
        REQUIRE_MESSAGE(rec.completions() == 1, "round " << i << ": when_all completed its receiver "
                                                         << rec.completions() << " times");
        REQUIRE(rec.got_value());
        REQUIRE(rec.template value<0>() == i);
        REQUIRE(rec.template value<1>() == i + 1);
    }
}

CPPATLAS_TEST("when_all: an error racing a value on another thread is reported once, as an error") {
    constexpr int rounds = 2000;
    for (int i = 0; i < rounds; ++i) {
        test::manual<int> a, b, c;
        recorder<int, int, int> rec;
        auto op = ex::connect(ex::when_all(a.sender(), b.sender(), c.sender()), rec.receiver());
        ex::start(op);
        std::latch go(3);
        std::thread t1([&] {
            go.arrive_and_wait();
            b.set_error(std::make_exception_ptr(test::Boom(i)));
        });
        std::thread t2([&] {
            go.arrive_and_wait();
            c.set_value(2);
        });
        go.arrive_and_wait();
        a.set_value(1);
        t1.join();
        t2.join();
        REQUIRE_MESSAGE(rec.completions() == 1, "round " << i << ": when_all completed its receiver "
                                                         << rec.completions() << " times");
        REQUIRE_MESSAGE(rec.got_error(), "round " << i << ": a child failed but when_all completed with "
                                                  << rec.describe());
        REQUIRE(rec.boom_code() == i);
    }
}

CPPATLAS_TEST("when_all allocates nothing but its std::stop_source") {
    recorder<int, int> rec;
    alloc_check::AllocWindow window;
    {
        auto op = ex::connect(ex::when_all(ex::just(1), ex::just(2) | ex::then([](int x) noexcept { return x; })),
                              rec.receiver());
        ex::start(op);
    }
    // std::stop_source allocates its shared state (once); nothing else may.
    if (alloc_check::enabled())
        VERIFY(expect::at_most(window.count(), 1, "allocations in connect + start of when_all(just(1), just(2) | then(f))",
                               "keep the children's operation states and values in a std::tuple inside when_all's "
                               "operation state; the one allowed allocation is std::stop_source's shared state"));
    VERIFY(expect::completed(rec, channel::value, "when_all(just(1), just(2) | then(f))"));
}
