// Stage 2 - then, upon_error, upon_stopped.
#include "support/harness.hpp"

#define CPPATLAS_STAGE_NUM 2
#define CPPATLAS_STAGE "stage 2 (then)"
#include "support/exec_preflight.hpp"
CPPATLAS_STAGE_GATE(exec_preflight::all);

using namespace cppatlas;
using test::channel;
using test::recorder;

namespace {

// Runs connect + start on a sender whose completion happens inside start().
template <class ex, class S, class Rec>
void run_inline(S&& s, Rec& rec) {
    auto op = ex::connect(static_cast<S&&>(s), rec.receiver());
    ex::start(op);
}

// A callable that carries a Tracked (to count copies of the function object).
struct add_tracked {
    Tracked t;
    int operator()(int x) const { return x + t.value(); }
};

// Takes a Tracked by value.
struct take_tracked {
    int operator()(Tracked t) const { return t.value() * 2; }
};

}  // namespace

CPPATLAS_TEST("then: transforms the value") {
    recorder<int> rec;
    run_inline<ex>(ex::then(ex::just(20), [](int x) { return x * 2 + 2; }), rec);
    REQUIRE_VERIFY(expect::completed(rec, channel::value, "then(just(20), f)",
                                     "your receiver's set_value(vs...) must call set_value(rcvr, f(vs...))"));
    CHECK(rec.template value<0>() == 42);
}

CPPATLAS_TEST("then: several values become several arguments; a different result type is fine") {
    recorder<std::string> rec;
    run_inline<ex>(ex::then(ex::just(2, 'x'), [](int n, char c) { return std::string(static_cast<std::size_t>(n), c); }),
                   rec);
    REQUIRE_VERIFY(expect::completed(rec, channel::value, "then(just(2, 'x'), f)"));
    CHECK(rec.template value<0>() == "xx");
}

CPPATLAS_TEST("then: a function returning void completes with set_value()") {
    int called = 0;
    recorder<> rec;
    run_inline<ex>(ex::then(ex::just(5), [&called](int x) { called += x; }), rec);
    REQUIRE_VERIFY(expect::completed(rec, channel::value, "then(just(5), f returning void)",
                                     "if f returns void, call f(vs...) and then set_value(rcvr) with no arguments"));
    CHECK(called == 5);
}

CPPATLAS_TEST("then: if the function throws, the receiver gets set_error with that exception") {
    recorder<int> rec;
    run_inline<ex>(ex::then(ex::just(1), test::thrower{7}), rec);
    REQUIRE_VERIFY(expect::completed(rec, channel::error, "then(just(1), f) where f throws Boom(7)",
                                     "wrap the call in try { ... } catch (...) { set_error(std::move(rcvr), "
                                     "std::current_exception()); }"));
    CHECK_MESSAGE(rec.boom_code() == 7, "the error must be the exception f threw (std::current_exception())");
}

CPPATLAS_TEST("then: errors and stopped pass through without calling the function") {
    int calls = 0;
    auto f = [&calls](int x) {
        ++calls;
        return x;
    };
    recorder<int> rec_err;
    run_inline<ex>(ex::then(ex::just_error(test::Boom(5)), f), rec_err);
    REQUIRE_VERIFY(expect::completed(rec_err, channel::error, "then(just_error(Boom(5)), f)",
                                     "set_error must be forwarded to the downstream receiver unchanged"));
    CHECK(rec_err.boom_code() == 5);

    recorder<int> rec_stop;
    run_inline<ex>(ex::then(ex::just_stopped(), f), rec_stop);
    VERIFY(expect::completed(rec_stop, channel::stopped, "then(just_stopped(), f)",
                             "set_stopped must be forwarded to the downstream receiver unchanged"));
    CHECK_MESSAGE(calls == 0, "then's function was called for an error or a stopped completion");
}

CPPATLAS_TEST("upon_error: turns an error into a value; values pass through") {
    recorder<int> rec;
    run_inline<ex>(ex::upon_error(ex::just_error(std::make_exception_ptr(test::Boom(4))),
                                  [](std::exception_ptr e) {
                                      try {
                                          std::rethrow_exception(e);
                                      } catch (const test::Boom& b) {
                                          return b.code * 10;
                                      }
                                  }),
                   rec);
    REQUIRE_VERIFY(expect::completed(rec, channel::value, "upon_error(just_error(exception_ptr to Boom(4)), f)",
                                     "upon_error calls f(e) for set_error(e) and completes with set_value(f(e))"));
    CHECK(rec.template value<0>() == 40);

    int calls = 0;
    recorder<int> rec2;
    run_inline<ex>(ex::upon_error(ex::just(3),
                                  [&calls](std::exception_ptr) {
                                      ++calls;
                                      return 0;
                                  }),
                   rec2);
    REQUIRE_VERIFY(expect::completed(rec2, channel::value, "upon_error(just(3), f)"));
    CHECK(rec2.template value<0>() == 3);
    CHECK_MESSAGE(calls == 0, "upon_error's function was called for a value");
}

CPPATLAS_TEST("upon_error: a throwing function becomes the new error") {
    recorder<int> rec;
    run_inline<ex>(ex::upon_error(ex::just_error(1), [](int) -> int { throw test::Boom(8); }), rec);
    REQUIRE_VERIFY(expect::completed(rec, channel::error, "upon_error(just_error(1), f) where f throws"));
    CHECK(rec.boom_code() == 8);
}

CPPATLAS_TEST("upon_stopped: turns stopped into a value; other channels pass through") {
    recorder<int> rec;
    run_inline<ex>(ex::upon_stopped(ex::just_stopped(), [] { return 11; }), rec);
    REQUIRE_VERIFY(expect::completed(rec, channel::value, "upon_stopped(just_stopped(), f)"));
    CHECK(rec.template value<0>() == 11);

    recorder<int> rec2;
    run_inline<ex>(ex::upon_stopped(ex::just_error(test::Boom(2)), [] { return 0; }), rec2);
    VERIFY(expect::completed(rec2, channel::error, "upon_stopped(just_error(Boom(2)), f)"));
    CHECK(rec2.boom_code() == 2);
}

CPPATLAS_TEST("then: the function and the receiver live in the operation state, until a LATER completion") {
    test::manual<int> src;
    recorder<int> rec;
    {
        auto op = ex::connect(ex::then(src.sender(), add_tracked{Tracked(100)}), rec.receiver());
        ex::start(op);
        VERIFY(expect::not_completed(rec, "then(manual sender, f) before the sender completes"));
        REQUIRE_MESSAGE(src.waiting(), "start() on then's operation must start the child operation");
        // The sender completes long after connect() and start() returned:
        // f and the receiver must still be alive inside `op`.
        CHECK(src.set_value(5));
        REQUIRE_VERIFY(expect::completed(rec, channel::value, "then(manual sender, f) after the sender completed"));
        CHECK(rec.template value<0>() == 105);
    }
    VERIFY(expect::lifetime_clean());
}

CPPATLAS_TEST("then: connecting an rvalue moves the function and the values (no copies)") {
    recorder<int> rec;
    auto s = ex::then(ex::just(Tracked(3)), take_tracked{});
    auto s2 = ex::then(ex::just(1), add_tracked{Tracked(2)});
    CounterScope scope;
    run_inline<ex>(std::move(s), rec);
    recorder<int> rec2;
    run_inline<ex>(std::move(s2), rec2);
    VERIFY(expect::no_copies(scope.delta(), "connecting rvalue then-senders and running them",
                             "move the child sender and f into the operation (connect() &&), and call f with "
                             "rvalues: f(std::forward<Vs>(vs)...)"));
    REQUIRE_VERIFY(expect::completed(rec, channel::value, "then(just(Tracked(3)), f)"));
    CHECK(rec.template value<0>() == 6);
    CHECK(rec2.template value<0>() == 3);
}

CPPATLAS_TEST("then: an lvalue sender can be connected twice") {
    auto s = ex::then(ex::just(4), [](int x) { return x + 1; });
    recorder<int> rec1, rec2;
    run_inline<ex>(s, rec1);
    run_inline<ex>(s, rec2);
    VERIFY(expect::completed(rec1, channel::value, "first connect of an lvalue then-sender"));
    VERIFY(expect::completed(rec2, channel::value, "second connect of the same lvalue then-sender"));
    CHECK(rec1.template value<0>() == 5);
    CHECK(rec2.template value<0>() == 5);
}

CPPATLAS_TEST("then: a five-deep chain allocates nothing") {
    auto inc = [](int x) { return x + 1; };
    recorder<int> rec;
    alloc_check::AllocWindow window;
    {
        auto op = ex::connect(ex::then(ex::then(ex::then(ex::then(ex::then(ex::just(0), inc), inc), inc), inc), inc),
                              rec.receiver());
        ex::start(op);
    }
    VERIFY(expect::no_allocations(window.count(), "connect + start of then(then(then(then(then(just(0))))))",
                                  "then's operation state should be the child's operation state (connected to "
                                  "your receiver), nested by value - not boxed on the heap"));
    REQUIRE_VERIFY(expect::completed(rec, channel::value, "five-deep then chain"));
    CHECK(rec.template value<0>() == 5);
}
