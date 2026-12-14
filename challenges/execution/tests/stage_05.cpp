// Stage 5 - let_value: the next sender depends on the previous value.
#include "support/harness.hpp"

#define CPPATLAS_STAGE_NUM 5
#define CPPATLAS_STAGE "stage 5 (let-value)"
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

template <class T>
bool points_into(const T* p, const void* obj, std::size_t size) {
    auto a = reinterpret_cast<std::uintptr_t>(p);
    auto lo = reinterpret_cast<std::uintptr_t>(obj);
    return a >= lo && a + sizeof(T) <= lo + size;
}

}  // namespace

CPPATLAS_TEST("let_value: the function's sender decides the result") {
    recorder<int> rec;
    run_inline<ex>(ex::just(20) | ex::let_value([](int& x) { return ex::just(x * 2 + 2); }), rec);
    REQUIRE_VERIFY(expect::completed(rec, channel::value, "just(20) | let_value(x -> just(2x + 2))",
                                     "on set_value(vs...): store vs, call f(stored...), connect the sender it "
                                     "returns to a receiver that completes yours, start it"));
    CHECK(rec.template value<0>() == 42);

    recorder<std::string> rec2;
    run_inline<ex>(ex::let_value(ex::just(3, 'z'), [](int& n, char& c) { return ex::just(std::string(static_cast<std::size_t>(n), c)); }), rec2);
    REQUIRE_VERIFY(expect::completed(rec2, channel::value, "let_value(just(3, 'z'), f) where f returns just(string)"));
    CHECK(rec2.template value<0>() == "zzz");
}

CPPATLAS_TEST("let_value: the function's sender may fail or stop, and that is the result") {
    recorder<int> rec;
    run_inline<ex>(ex::just(1) | ex::let_value([](int&) { return ex::just_error(test::Boom(4)); }), rec);
    REQUIRE_VERIFY(expect::completed(rec, channel::error, "let_value(f) where f returns just_error(Boom(4))"));
    CHECK(rec.boom_code() == 4);

    recorder<int> rec2;
    run_inline<ex>(ex::just(1) | ex::let_value([](int&) { return ex::just_stopped(); }), rec2);
    VERIFY(expect::completed(rec2, channel::stopped, "let_value(f) where f returns just_stopped()"));
}

CPPATLAS_TEST("let_value: errors and stopped from the first sender skip the function") {
    int calls = 0;
    auto f = [&calls](int& x) {
        ++calls;
        return ex::just(x);
    };
    test::manual<int> failing;
    recorder<int> rec;
    auto op1 = ex::connect(failing.sender() | ex::let_value(f), rec.receiver());
    ex::start(op1);
    failing.set_error(std::make_exception_ptr(test::Boom(2)));
    REQUIRE_VERIFY(expect::completed(rec, channel::error, "manual sender completing with set_error | let_value(f)",
                                     "forward set_error from the first sender to your receiver unchanged"));
    CHECK(rec.boom_code() == 2);

    test::manual<int> src;
    recorder<int> rec2;
    auto op = ex::connect(src.sender() | ex::let_value(f), rec2.receiver());
    ex::start(op);
    src.set_stopped();
    VERIFY(expect::completed(rec2, channel::stopped, "manual sender completing with set_stopped | let_value(f)"));
    CHECK_MESSAGE(calls == 0, "let_value's function was called for an error or stopped completion");
}

CPPATLAS_TEST("let_value: if the function throws, the result is set_error") {
    recorder<int> rec;
    run_inline<ex>(ex::just(1) | ex::let_value([](int&) {
                       if (true) throw test::Boom(9);
                       return ex::just(0);
                   }),
                   rec);
    REQUIRE_VERIFY(expect::completed(rec, channel::error, "let_value(f) where f throws Boom(9)",
                                     "calling f and connecting its sender can throw: catch and set_error(std::move(rcvr), "
                                     "std::current_exception())"));
    CHECK(rec.boom_code() == 9);
    using S = decltype(ex::just(1) | ex::let_value([](int&) { return ex::just(0); }));
    CHECK_MESSAGE((sends<S, vocab::set_error_t(std::exception_ptr)>),
                  "let_value's sender must declare set_error_t(std::exception_ptr): f may throw");
    CHECK((sends<S, vocab::set_value_t(int)>));
}

CPPATLAS_TEST("let_value: the values live IN the operation state until the second operation completes") {
    test::manual<> later;
    const Tracked* seen = nullptr;
    recorder<int> rec;
    auto s = ex::just(Tracked(7)) | ex::let_value([&](Tracked& t) {
                 seen = &t;
                 // The second sender reads t when IT completes, after f has returned.
                 return later.sender() | ex::then([&t] { return t.value() * 6; });
             });
    auto op = ex::connect(std::move(s), rec.receiver());
    ex::start(op);
    REQUIRE_MESSAGE(seen != nullptr, "let_value did not call its function");
    CHECK_MESSAGE(points_into(seen, &op, sizeof(op)),
                  "the value f received is not stored inside let_value's operation state (did you call f with a "
                  "local copy, or keep the values on the stack in set_value?).\n-> keep them in an "
                  "std::optional<std::tuple<...>> member and call f with references into it");
    VERIFY(expect::not_completed(rec, "let_value whose second sender has not completed yet"));
    later.set_value();
    REQUIRE_VERIFY(expect::completed(rec, channel::value, "let_value after the second sender completed"));
    CHECK(rec.template value<0>() == 42);
    VERIFY(expect::lifetime_clean());
}

CPPATLAS_TEST("let_value: the second sender is connected only after the first one completes") {
    test::manual<int> first;
    test::manual<> second;
    recorder<> rec;
    auto op = ex::connect(first.sender() | ex::let_value([&](int&) { return second.sender(); }), rec.receiver());
    ex::start(op);
    CHECK_MESSAGE(second.connects() == 0, "let_value connected the second sender before the first one completed");
    first.set_value(1);
    CHECK(second.connects() == 1);
    REQUIRE(second.waiting());
    second.set_value();
    VERIFY(expect::completed(rec, channel::value, "first | let_value(-> second)"));
}

CPPATLAS_TEST("let_value: move-only values, and nesting") {
    recorder<MoveOnly> rec;
    run_inline<ex>(ex::just(MoveOnly(3)) | ex::let_value([](MoveOnly& m) { return ex::just(std::move(m)); }), rec);
    REQUIRE_VERIFY(expect::completed(rec, channel::value, "just(MoveOnly) | let_value(m -> just(std::move(m)))"));
    CHECK(rec.template value<0>() == 3);

    recorder<int> rec2;
    run_inline<ex>(ex::just(1) | ex::let_value([](int& a) {
                       return ex::just(a + 1) | ex::let_value([&a](int& b) { return ex::just(a * 10 + b); });
                   }) | ex::let_value([](int& c) { return ex::just(c + 100); }),
                   rec2);
    REQUIRE_VERIFY(expect::completed(rec2, channel::value, "nested let_value"));
    CHECK(rec2.template value<0>() == 112);
}

CPPATLAS_TEST("let_value: works across a run_loop, through sync_wait") {
    typename ex::run_loop loop;
    auto sch = loop.get_scheduler();
    std::thread runner([&] { loop.run(); });
    auto r = ex::sync_wait(ex::just(4) | ex::let_value([sch](int& x) {
                               return ex::schedule(sch) | ex::then([&x] { return x * x; });
                           }));
    loop.finish();
    runner.join();
    REQUIRE(r.has_value());
    CHECK(std::get<0>(*r) == 16);
}

CPPATLAS_TEST("let_value allocates nothing") {
    recorder<int> rec;
    alloc_check::AllocWindow window;
    {
        auto op = ex::connect(ex::just(1, 2) | ex::let_value([](int& a, int& b) { return ex::just(a + b); }) |
                                  ex::let_value([](int& c) { return ex::just(c * 2); }),
                              rec.receiver());
        ex::start(op);
    }
    VERIFY(expect::no_allocations(window.count(), "connect + start of just(1, 2) | let_value(f) | let_value(g)",
                                  "keep the values and the second operation state in std::optional members of "
                                  "the operation state, and build the second one in place (detail::emplace_from)"));
    CHECK(rec.template value<0>() == 6);
}
