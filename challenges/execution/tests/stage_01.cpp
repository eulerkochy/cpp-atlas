// Stage 1 - Senders, receivers, operation states: just, just_error, just_stopped.
#include "support/harness.hpp"

#define CPPATLAS_STAGE_NUM 1
#define CPPATLAS_STAGE "stage 1 (just-and-receivers)"
#include "support/exec_preflight.hpp"
CPPATLAS_STAGE_GATE(exec_preflight::all);

using namespace cppatlas;
using test::channel;
using test::recorder;

CPPATLAS_TEST("just: nothing happens at connect; start completes the receiver once, with the values") {
    recorder<int, std::string> rec;
    auto op = ex::connect(ex::just(7, std::string("seven")), rec.receiver());
    VERIFY(expect::not_completed(rec, "after connect(just(7, \"seven\"), r) and before start()",
                                 "connect() only builds the operation state; the receiver is completed in start()"));
    ex::start(op);
    REQUIRE_VERIFY(expect::completed(rec, channel::value, "after start()",
                                     "start() must call set_value(std::move(rcvr), values...)"));
    CHECK(rec.template value<0>() == 7);
    CHECK(rec.template value<1>() == "seven");
}

CPPATLAS_TEST("just(): completes with set_value() and no values") {
    recorder<> rec;
    auto op = ex::connect(ex::just(), rec.receiver());
    ex::start(op);
    VERIFY(expect::completed(rec, channel::value, "just() after start()"));
}

CPPATLAS_TEST("just_error: completes through the error channel") {
    recorder<int> rec;
    auto op = ex::connect(ex::just_error(test::Boom(3)), rec.receiver());
    VERIFY(expect::not_completed(rec, "just_error before start()"));
    ex::start(op);
    REQUIRE_VERIFY(expect::completed(rec, channel::error, "just_error(Boom(3)) after start()",
                                     "start() must call set_error(std::move(rcvr), e)"));
    CHECK_MESSAGE(rec.boom_code() == 3, "the receiver got a different error than the one just_error stored");

    recorder<int> rec2;
    auto op2 = ex::connect(ex::just_error(std::make_exception_ptr(test::Boom(4))), rec2.receiver());
    ex::start(op2);
    VERIFY(expect::completed(rec2, channel::error, "just_error(exception_ptr) after start()"));
    CHECK(rec2.boom_code() == 4);
}

CPPATLAS_TEST("just_stopped: completes through the stopped channel") {
    recorder<int> rec;
    auto op = ex::connect(ex::just_stopped(), rec.receiver());
    ex::start(op);
    VERIFY(expect::completed(rec, channel::stopped, "just_stopped() after start()"));
}

CPPATLAS_TEST("just: connecting an rvalue sender MOVES the values; an lvalue sender is copied") {
    {
        recorder<Tracked> rec;
        auto s = ex::just(Tracked(5));
        CounterScope scope;
        auto op = ex::connect(std::move(s), rec.receiver());
        ex::start(op);
        VERIFY(expect::no_copies(scope.delta(), "connecting an rvalue just(Tracked) and starting it",
                                 "connect() && should move the stored values into the operation state, and "
                                 "start() should move them into set_value"));
        REQUIRE_VERIFY(expect::completed(rec, channel::value, "rvalue just(Tracked)"));
        CHECK(rec.template value<0>() == 5);
    }
    {
        recorder<Tracked> rec1, rec2;
        auto s = ex::just(Tracked(6));
        CounterScope scope;
        auto op1 = ex::connect(s, rec1.receiver());
        auto op2 = ex::connect(s, rec2.receiver());
        const Counts d = scope.delta();
        CHECK_MESSAGE(d.copy_ctor == 2,
                      "connecting an lvalue sender twice must copy its value once per connect (the sender keeps its "
                      "own copy, so it can be connected again); saw "
                          << to_string(d));
        ex::start(op1);
        ex::start(op2);
        VERIFY(expect::completed(rec1, channel::value, "first connect of an lvalue just(Tracked)"));
        VERIFY(expect::completed(rec2, channel::value, "second connect of the same lvalue just(Tracked)"));
        CHECK(rec1.template value<0>() == 6);
        CHECK(rec2.template value<0>() == 6);
    }
}

CPPATLAS_TEST("just: a sender of move-only values can only be connected as an rvalue") {
    using S = decltype(ex::just(MoveOnly(1)));
    using R = typename recorder<MoveOnly>::receiver_type;
    constexpr bool lvalue_connects = requires(S& s, R r) { ex::connect(s, std::move(r)); };
    constexpr bool rvalue_connects = requires(S&& s, R r) { ex::connect(std::move(s), std::move(r)); };
    CHECK_MESSAGE(!lvalue_connects,
                  "connect(s, r) with an lvalue just(MoveOnly) compiles, but it would have to copy a move-only value."
                  "\n-> constrain the const& connect overload with std::copy_constructible on the values");
    CHECK_MESSAGE(rvalue_connects, "connect(std::move(s), r) with just(MoveOnly) must compile");

    recorder<MoveOnly> rec;
    auto op = ex::connect(ex::just(MoveOnly(9)), rec.receiver());
    ex::start(op);
    REQUIRE_VERIFY(expect::completed(rec, channel::value, "just(MoveOnly)"));
    CHECK(rec.template value<0>() == 9);
}

CPPATLAS_TEST("operation states can be neither moved nor copied") {
    using R = typename recorder<int>::receiver_type;
    using op_t = typename ex::template connect_result_t<decltype(ex::just(1)), R>;
    using err_op_t = typename ex::template connect_result_t<decltype(ex::just_error(1)), typename recorder<>::receiver_type>;
    CHECK_MESSAGE(!std::is_move_constructible_v<op_t>,
                  "just's operation state is move-constructible.\n-> declare `operation(operation&&) = delete;`: "
                  "operation states never move, so parents can point into them");
    CHECK(!std::is_copy_constructible_v<op_t>);
    CHECK(!std::is_move_assignable_v<op_t>);
    CHECK(!std::is_move_constructible_v<err_op_t>);
}

CPPATLAS_TEST("connect moves the receiver INTO the operation state (the argument may be a temporary)") {
    recorder<int> rec;
    // rec.receiver() is a temporary that dies at the end of this statement. An
    // operation state that keeps a reference to it would complete a dead
    // receiver in start() (reported as a protocol error at the end of the test).
    auto op = ex::connect(ex::just(1), rec.receiver());
    ex::start(op);
    VERIFY(expect::completed(rec, channel::value, "start() after connecting a temporary receiver"));
    VERIFY(expect::lifetime_clean());
}

CPPATLAS_TEST("connect and start allocate nothing") {
    recorder<int, double> rec;
    alloc_check::AllocWindow window;
    {
        auto op = ex::connect(ex::just(1, 2.5), rec.receiver());
        ex::start(op);
    }
    VERIFY(expect::no_allocations(window.count(), "connect(just(1, 2.5), r) + start(op)",
                                  "keep the values and the receiver as plain members of the operation state"));
    VERIFY(expect::completed(rec, channel::value, "just(1, 2.5)"));
    CHECK(rec.template value<1>() == 2.5);
}

CPPATLAS_TEST("just: values are decayed copies (an array or a string literal becomes a pointer)") {
    using S = decltype(ex::just("abc"));
    CHECK_MESSAGE((test::sends<S, my::execution::set_value_t(const char*)>),
                  "just(\"abc\") must declare set_value_t(const char*): store std::decay_t<Vs>");
    const int x = 3;
    using S2 = decltype(ex::just(x));
    CHECK_MESSAGE((test::sends<S2, my::execution::set_value_t(int)>),
                  "just(const int&) must declare set_value_t(int), not set_value_t(const int&)");
}
