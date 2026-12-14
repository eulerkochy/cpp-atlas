// Stage 3 - Concepts, completion signatures, pipes.
#include "support/harness.hpp"

#define CPPATLAS_STAGE_NUM 3
#define CPPATLAS_STAGE "stage 3 (pipes-and-signatures)"
#include "support/exec_preflight.hpp"
CPPATLAS_STAGE_GATE(exec_preflight::all);

using namespace cppatlas;
using test::channel;
using test::recorder;
using test::sends;
namespace vocab = ::my::execution;

namespace {

template <class ex, class S, class Rec>
void run_inline(S&& s, Rec& rec) {
    auto op = ex::connect(static_cast<S&&>(s), rec.receiver());
    ex::start(op);
}

// A receiver that accepts only set_value(int) and set_stopped() - no errors.
struct int_or_stopped_receiver {
    using receiver_concept = vocab::receiver_t;
    int* out;
    void set_value(int v) && noexcept { *out = v; }
    void set_stopped() && noexcept { *out = -1; }
};

// Something that looks like a sender but forgot its sender_concept.
struct not_quite_sender {
    using completion_signatures = vocab::completion_signatures<vocab::set_value_t()>;
};

// Something that has sender_concept but no completion_signatures.
struct sender_without_sigs {
    using sender_concept = vocab::sender_t;
};

// An operation state whose start() may throw.
struct throwing_start {
    void start() & {}
};

struct nothrow_inc {
    int operator()(int x) const noexcept { return x + 1; }
};

}  // namespace

CPPATLAS_TEST("sender<S>: needs sender_concept AND completion_signatures") {
    CHECK(ex::template is_sender<decltype(ex::just(1))>);
    CHECK(ex::template is_sender<decltype(ex::just_error(1))>);
    CHECK(ex::template is_sender<decltype(ex::just_stopped())>);
    CHECK(ex::template is_sender<decltype(ex::then(ex::just(1), nothrow_inc{}))>);
    CHECK_MESSAGE(!ex::template is_sender<not_quite_sender>,
                  "sender<S> holds for a type without `sender_concept`: require "
                  "std::derived_from<typename S::sender_concept, sender_t>");
    CHECK_MESSAGE(!ex::template is_sender<sender_without_sigs>,
                  "sender<S> holds for a type without `completion_signatures`");
    CHECK_MESSAGE(ex::template is_sender<const decltype(ex::just(1))&>,
                  "sender<const S&> must hold too: check std::remove_cvref_t<S>");
}

CPPATLAS_TEST("receiver<R> and operation_state<O>") {
    using R = typename recorder<int>::receiver_type;
    CHECK(ex::template is_receiver<R>);
    CHECK(ex::template is_receiver<int_or_stopped_receiver>);
    CHECK(!ex::template is_receiver<int>);
    CHECK_MESSAGE(!ex::template is_receiver<not_quite_sender>, "receiver<R> must require receiver_concept");

    using op_t = typename ex::template connect_result_t<decltype(ex::just(1)), R>;
    CHECK(ex::template is_operation_state<op_t>);
    CHECK_MESSAGE(!ex::template is_operation_state<throwing_start>,
                  "operation_state<O> holds for a type whose start() is not noexcept: require "
                  "`{ o.start() } noexcept`");
}

CPPATLAS_TEST("sender_to: the receiver must accept EVERY completion the sender declares") {
    using int_rec = typename recorder<int>::receiver_type;
    // A receiver that cannot take an error is not enough for a sender that may fail.
    CHECK((ex::template is_sender_to<decltype(ex::just(1)), int_or_stopped_receiver>));
    CHECK((ex::template is_sender_to<decltype(ex::just_stopped()), int_or_stopped_receiver>));
    CHECK_MESSAGE((!ex::template is_sender_to<decltype(ex::just_error(1)), int_or_stopped_receiver>),
                  "sender_to holds for just_error(1) and a receiver without set_error: receiver_of must check "
                  "set_error_t(E) signatures too");
    CHECK_MESSAGE((!ex::template is_sender_to<decltype(ex::just(std::string())), int_rec>),
                  "sender_to holds for just(std::string) and a receiver of set_value(int)");
    CHECK_MESSAGE((!ex::template is_sender_to<decltype(ex::just(1)), int>), "sender_to<S, int> must be false");

    // then(f) where f may throw adds set_error_t(exception_ptr): a receiver
    // without set_error can no longer be connected...
    CHECK_MESSAGE((!ex::template is_sender_to<decltype(ex::then(ex::just(1), [](int x) { return x; })),
                                              int_or_stopped_receiver>),
                  "then(just(1), f) with a potentially-throwing f must declare set_error_t(std::exception_ptr), so "
                  "a receiver without set_error cannot be connected to it");
    // ... but a noexcept f does not.
    CHECK_MESSAGE((ex::template is_sender_to<decltype(ex::then(ex::just(1), nothrow_inc{})), int_or_stopped_receiver>),
                  "then(just(1), f) with a noexcept f should NOT declare set_error_t(std::exception_ptr) (check "
                  "std::is_nothrow_invocable_v)");

    int out = 0;
    auto op = ex::connect(ex::then(ex::just(41), nothrow_inc{}), int_or_stopped_receiver{&out});
    ex::start(op);
    CHECK(out == 42);
}

CPPATLAS_TEST("then: completion signatures map every channel") {
    auto throwing = [](int x) { return x * 1.5; };
    using S = decltype(ex::then(ex::just(1), throwing));
    CHECK((sends<S, vocab::set_value_t(double)>));
    CHECK((sends<S, vocab::set_error_t(std::exception_ptr)>));
    CHECK_MESSAGE(!(sends<S, vocab::set_value_t(int)>), "then must REPLACE set_value_t(int) with set_value_t(f's result)");

    using S2 = decltype(ex::then(ex::just_error(test::Boom(1)), throwing));
    CHECK_MESSAGE((sends<S2, vocab::set_error_t(test::Boom)>), "then must pass the child's set_error_t(E) through");

    using S3 = decltype(ex::then(ex::just_stopped(), throwing));
    CHECK_MESSAGE((sends<S3, vocab::set_stopped_t()>), "then must pass the child's set_stopped_t() through");
    CHECK_MESSAGE(!(sends<S3, vocab::set_error_t(std::exception_ptr)>),
                  "then(just_stopped(), f) never calls f, so it cannot fail: it should not declare an error");

    using U = decltype(ex::upon_error(ex::just_error(1), [](int) noexcept { return std::string(); }));
    CHECK_MESSAGE((sends<U, vocab::set_value_t(std::string)>), "upon_error must turn set_error_t(E) into set_value_t(f(E))");
    CHECK_MESSAGE(!(sends<U, vocab::set_error_t(int)>), "upon_error must REMOVE set_error_t(E) it handles");

    using P = decltype(ex::upon_stopped(ex::just_stopped(), [] { return 2; }));
    CHECK((sends<P, vocab::set_value_t(int)>));
    CHECK(!(sends<P, vocab::set_stopped_t()>));
}

CPPATLAS_TEST("connect rejects a receiver that does not fit (and accepts one that does)") {
    using int_rec = typename recorder<int>::receiver_type;
    constexpr bool bad = requires(int_rec r) { ex::connect(ex::just(std::string("x")), std::move(r)); };
    constexpr bool bad2 = requires { ex::connect(ex::just_error(1), int_or_stopped_receiver{nullptr}); };
    constexpr bool good = requires(int_rec r) { ex::connect(ex::just(1), std::move(r)); };
    CHECK_MESSAGE(!bad, "connect(just(std::string), receiver of set_value(int)) compiles: constrain connect_t's "
                        "call operator with sender_to<S, std::remove_cvref_t<R>>");
    CHECK_MESSAGE(!bad2, "connect(just_error(1), receiver without set_error) compiles: receiver_of must check "
                         "set_error_t(E) too");
    CHECK(good);
}

CPPATLAS_TEST("pipes: s | then(f) is then(s, f), and chains read left to right") {
    recorder<std::string> rec;
    run_inline<ex>(ex::just(3) | ex::then([](int x) { return x * 2; }) |
                       ex::then([](int x) { return std::to_string(x) + "!"; }),
                   rec);
    REQUIRE_VERIFY(expect::completed(rec, channel::value, "just(3) | then(f) | then(g)"));
    CHECK(rec.template value<0>() == "6!");

    recorder<int> rec2;
    run_inline<ex>(ex::just_error(test::Boom(2)) | ex::then([](int x) { return x; }) |
                       ex::upon_error([](auto) noexcept { return 7; }),
                   rec2);
    REQUIRE_VERIFY(expect::completed(rec2, channel::value, "just_error | then | upon_error"));
    CHECK(rec2.template value<0>() == 7);

    recorder<int> rec3;
    run_inline<ex>(ex::just_stopped() | ex::upon_stopped([] { return 9; }), rec3);
    REQUIRE_VERIFY(expect::completed(rec3, channel::value, "just_stopped() | upon_stopped(f)"));
    CHECK(rec3.template value<0>() == 9);
}

CPPATLAS_TEST("pipes: closures compose before they meet a sender") {
    auto twice_plus_one = ex::then([](int x) { return x * 2; }) | ex::then([](int x) { return x + 1; });
    static_assert(!ex::template is_sender<decltype(twice_plus_one)>, "a closure is not a sender");
    recorder<int> rec1, rec2;
    run_inline<ex>(ex::just(5) | twice_plus_one, rec1);
    run_inline<ex>(ex::just(10) | twice_plus_one, rec2);  // a closure can be used more than once (as an lvalue)
    REQUIRE_VERIFY(expect::completed(rec1, channel::value, "just(5) | (then(f) | then(g))"));
    REQUIRE_VERIFY(expect::completed(rec2, channel::value, "just(10) | the same closure again"));
    CHECK_MESSAGE(rec1.template value<0>() == 11, "(then(f) | then(g)) must apply f FIRST, then g");
    CHECK(rec2.template value<0>() == 21);

    // Three-way composition, grouped either way.
    auto inc = ex::then([](int x) { return x + 1; });
    recorder<int> rec3, rec4;
    run_inline<ex>(ex::just(0) | ((inc | inc) | inc), rec3);
    run_inline<ex>(ex::just(0) | (inc | (inc | inc)), rec4);
    CHECK(rec3.template value<0>() == 3);
    CHECK(rec4.template value<0>() == 3);
}

CPPATLAS_TEST("pipes: a closure owns its function; piping an rvalue moves it") {
    recorder<Tracked> rec;
    auto closure = ex::then([t = Tracked(4)](int x) { return Tracked(x + t.value()); });
    CounterScope scope;
    run_inline<ex>(ex::just(1) | std::move(closure), rec);
    VERIFY(expect::no_copies(scope.delta(), "just(1) | std::move(closure)",
                             "an rvalue closure should move its stored function into the sender"));
    REQUIRE_VERIFY(expect::completed(rec, channel::value, "just(1) | then(f) with a Tracked capture"));
    CHECK(rec.template value<0>() == 5);
}

CPPATLAS_TEST("pipes: piping into a non-sender does not compile") {
    auto c = ex::then([](int x) { return x; });
    constexpr bool int_pipes = requires { 5 | c; };
    CHECK_MESSAGE(!int_pipes, "`5 | then(f)` compiles: constrain operator| on sender<S>");
}

CPPATLAS_TEST("pipes allocate nothing") {
    recorder<int> rec;
    alloc_check::AllocWindow window;
    {
        auto op = ex::connect(ex::just(1) | ex::then(nothrow_inc{}) | ex::then(nothrow_inc{}), rec.receiver());
        ex::start(op);
    }
    VERIFY(expect::no_allocations(window.count(), "connect + start of just(1) | then(f) | then(g)"));
    CHECK(rec.template value<0>() == 3);
}
