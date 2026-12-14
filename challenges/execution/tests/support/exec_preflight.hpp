// tests/support/exec_preflight.hpp - the preflight checks of stages 1..N, for stage N.
//
// Every stage's tests use the algorithms of all earlier stages too, so a stage
// checks everything up to itself. Include it AFTER "support/harness.hpp":
//
//     #define CPPATLAS_STAGE_NUM 5
//     #define CPPATLAS_STAGE "stage 5 (let-value)"
//     #include "support/exec_preflight.hpp"
//     CPPATLAS_STAGE_GATE(exec_preflight::all);
//
// Each check is one requirement on the facade V (= cppatlas::api); a failed
// check prints exactly one "static assertion failed: <message>" line, labelled
// with the stage that introduces the requirement (so stage 5 failing a stage 1
// check says "stage 1 (just-and-receivers): ...").
#pragma once

#if !defined(CPPATLAS_STAGE_NUM) || !defined(CPPATLAS_STAGE)
#error "define CPPATLAS_STAGE_NUM and CPPATLAS_STAGE before including exec_preflight.hpp"
#endif

#include <optional>
#include <string>
#include <tuple>

namespace exec_preflight {

using cppatlas::test::recorder;
namespace vocab = ::my::execution;

using rec_void = recorder<>::receiver_type;
using rec_int = recorder<int>::receiver_type;
using rec_int_str = recorder<int, std::string>::receiver_type;

struct plus_one {
    int operator()(int x) const { return x + 1; }
};
struct to_double {
    double operator()(int x) const { return x + 0.5; }
};
struct to_void {
    void operator()(int) const {}
};
struct error_to_int {
    int operator()(std::exception_ptr) const { return 1; }
    int operator()(int) const { return 1; }
};
struct stopped_to_int {
    int operator()() const { return 1; }
};

template <class V, class S, class R>
concept connects = requires { typename V::template connect_result_t<S, R>; } &&
                   requires(typename V::template connect_result_t<S, R>& op) { V::start(op); };

template <class Opt, class... Ts>
concept is_optional_tuple = std::same_as<Opt, std::optional<std::tuple<Ts...>>>;

// ----------------------------------------------------------------- stage 1
CPPATLAS_PREFLIGHT(just_int,
                   "stage 1 (just-and-receivers): my::execution::just(vs...) must return a sender: `just(1)` connected to a receiver "
                                  "of set_value(int) gives an operation state with start() (give just_t a call "
                                  "operator; see just_stopped in just.hpp for the shape).",
                   cppatlas::api, requires { V::just(1); } && connects<V, decltype(V::just(1)), rec_int>);

CPPATLAS_PREFLIGHT(just_many,
                   "stage 1 (just-and-receivers): my::execution::just must take any number of values: `just(1, std::string(\"x\"))` "
                                  "and `just()` must connect to receivers of set_value(int, std::string) and set_value().",
                   cppatlas::api,
                   connects<V, decltype(V::just(1, std::string("x"))), rec_int_str> &&
                       connects<V, decltype(V::just()), rec_void>);

CPPATLAS_PREFLIGHT(just_sigs,
                   "stage 1 (just-and-receivers): the sender just(vs...) returns must declare `using completion_signatures = "
                                  "my::execution::completion_signatures<set_value_t(decay_t<Vs>...)>;`.",
                   cppatlas::api,
                   cppatlas::test::sends<decltype(V::just(1)), vocab::set_value_t(int)> &&
                       cppatlas::test::sends<decltype(V::just()), vocab::set_value_t()>);

CPPATLAS_PREFLIGHT(just_error_ok,
                   "stage 1 (just-and-receivers): my::execution::just_error(e) must return a sender declaring "
                                  "completion_signatures<set_error_t(decay_t<E>)> that connects to a receiver.",
                   cppatlas::api,
                   requires { V::just_error(1); } && connects<V, decltype(V::just_error(1)), rec_void> &&
                       cppatlas::test::sends<decltype(V::just_error(1)), vocab::set_error_t(int)>);

CPPATLAS_PREFLIGHT(just_stopped_ok,
                   "stage 1 (just-and-receivers): my::execution::just_stopped() (given in the starter) must still connect to a receiver.",
                   cppatlas::api, connects<V, decltype(V::just_stopped()), rec_void>);

inline constexpr bool stage1 = just_int && just_many && just_sigs && just_error_ok && just_stopped_ok;

#if CPPATLAS_STAGE_NUM >= 2
// ----------------------------------------------------------------- stage 2
CPPATLAS_PREFLIGHT(then_ok,
                   "stage 2 (then): my::execution::then(s, f) must return a sender: `then(just(1), f)` with "
                                  "f(int) -> int connects to a receiver of set_value(int), and with f(int) -> void to "
                                  "a receiver of set_value().",
                   cppatlas::api,
                   requires { V::then(V::just(1), plus_one{}); } &&
                       connects<V, decltype(V::then(V::just(1), plus_one{})), rec_int> &&
                       connects<V, decltype(V::then(V::just(1), to_void{})), rec_void>);

CPPATLAS_PREFLIGHT(upon_ok,
                   "stage 2 (then): my::execution::upon_error(s, f) and upon_stopped(s, f) must return senders: "
                                  "`upon_error(just_error(1), f)` and `upon_stopped(just_stopped(), f)` with f "
                                  "returning int connect to a receiver of set_value(int).",
                   cppatlas::api,
                   connects<V, decltype(V::upon_error(V::just_error(1), error_to_int{})), rec_int> &&
                       connects<V, decltype(V::upon_stopped(V::just_stopped(), stopped_to_int{})), rec_int>);

inline constexpr bool stage2 = then_ok && upon_ok;
#endif

#if CPPATLAS_STAGE_NUM >= 3
// ----------------------------------------------------------------- stage 3
CPPATLAS_PREFLIGHT(concept_sender,
                   "stage 3 (pipes-and-signatures): the concept my::execution::sender<S> must hold for senders (just(1)) and NOT for "
                                  "other types (int): require `sender_concept` derived from sender_t and a "
                                  "`completion_signatures` that is a completion_signatures<...>.",
                   cppatlas::api,
                   V::template is_sender<decltype(V::just(1))> && !V::template is_sender<int> &&
                       !V::template is_sender<rec_int>);

CPPATLAS_PREFLIGHT(concept_receiver,
                   "stage 3 (pipes-and-signatures): the concepts receiver<R> and operation_state<O> must hold for receivers and "
                                  "operation states only (receiver<int> and operation_state<int> are false).",
                   cppatlas::api,
                   V::template is_receiver<rec_int> && !V::template is_receiver<int> &&
                       !V::template is_receiver<decltype(V::just(1))> &&
                       V::template is_operation_state<typename V::template connect_result_t<decltype(V::just(1)), rec_int>> &&
                       !V::template is_operation_state<int>);

CPPATLAS_PREFLIGHT(connect_checks,
                   "stage 3 (pipes-and-signatures): connect(s, r) must be constrained with sender_to: connecting just(std::string) "
                                  "to a receiver that only accepts set_value(int) must not compile, and "
                                  "sender_to<decltype(just(1)), R> must hold for a receiver of set_value(int).",
                   cppatlas::api,
                   !requires { V::connect(V::just(std::string()), std::declval<rec_int>()); } &&
                       V::template is_sender_to<decltype(V::just(1)), rec_int> &&
                       !V::template is_sender_to<decltype(V::just(std::string())), rec_int>);

CPPATLAS_PREFLIGHT(then_sigs,
                   "stage 3 (pipes-and-signatures): then(s, f)'s sender must declare its completion_signatures: "
                                  "then(just(1), f) with f(int) -> double sends set_value_t(double), "
                                  "set_error_t(std::exception_ptr) (f may throw), and with f(int) -> void "
                                  "sends set_value_t().",
                   cppatlas::api,
                   cppatlas::test::sends<decltype(V::then(V::just(1), to_double{})), vocab::set_value_t(double)> &&
                       cppatlas::test::sends<decltype(V::then(V::just(1), to_double{})),
                                             vocab::set_error_t(std::exception_ptr)> &&
                       cppatlas::test::sends<decltype(V::then(V::just(1), to_void{})), vocab::set_value_t()>);

CPPATLAS_PREFLIGHT(pipes,
                   "stage 3 (pipes-and-signatures): then(f), upon_error(f) and upon_stopped(f) must return pipeable closures: "
                                  "`just(1) | then(f)` is a sender, and `then(f) | then(g)` is a closure "
                                  "(write operator| in namespace my::execution).",
                   cppatlas::api,
                   connects<V, decltype(V::just(1) | V::then(plus_one{})), rec_int> &&
                       connects<V, decltype(V::just(1) | (V::then(plus_one{}) | V::then(plus_one{}))), rec_int> &&
                       connects<V, decltype(V::just_error(1) | V::upon_error(error_to_int{})), rec_int> &&
                       connects<V, decltype(V::just_stopped() | V::upon_stopped(stopped_to_int{})), rec_int>);

inline constexpr bool stage3 = concept_sender && concept_receiver && connect_checks && then_sigs && pipes;
#endif

#if CPPATLAS_STAGE_NUM >= 4
// ----------------------------------------------------------------- stage 4
CPPATLAS_PREFLIGHT(run_loop_ok,
                   "stage 4 (run-loop-and-sync-wait): my::execution::run_loop needs get_scheduler(), run() and finish(), and "
                                  "schedule(loop.get_scheduler()) must be a sender that connects to a receiver "
                                  "of set_value().",
                   cppatlas::api,
                   std::default_initializable<typename V::run_loop> &&
                       requires(typename V::run_loop& l) {
                           l.get_scheduler();
                           l.run();
                           l.finish();
                       } &&
                       connects<V, decltype(V::schedule(std::declval<typename V::run_loop&>().get_scheduler())), rec_void> &&
                       std::equality_comparable<decltype(std::declval<typename V::run_loop&>().get_scheduler())>);

CPPATLAS_PREFLIGHT(sync_wait_ok,
                   "stage 4 (run-loop-and-sync-wait): my::execution::sync_wait(s) must return std::optional<std::tuple<Ts...>>: "
                                  "sync_wait(just(1, std::string())) is std::optional<std::tuple<int, std::string>> "
                                  "and sync_wait(just()) is std::optional<std::tuple<>>.",
                   cppatlas::api,
                   is_optional_tuple<decltype(V::sync_wait(V::just(1, std::string()))), int, std::string> &&
                       is_optional_tuple<decltype(V::sync_wait(V::just()))>);

inline constexpr bool stage4 = run_loop_ok && sync_wait_ok;
#endif

#if CPPATLAS_STAGE_NUM >= 5
// ----------------------------------------------------------------- stage 5
struct let_just {
    // A template, so the call to just is compiled only once just exists.
    template <class X>
    auto operator()(X& x) const {
        return cppatlas::api::just(x + 1);
    }
};

CPPATLAS_PREFLIGHT(let_value_ok,
                   "stage 5 (let-value): my::execution::let_value(s, f) must return a sender: with f(int&) returning "
                                  "just(int), sync_wait(let_value(just(1), f)) is std::optional<std::tuple<int>>, "
                                  "and `just(1) | let_value(f)` works too.",
                   cppatlas::api,
                   is_optional_tuple<decltype(V::sync_wait(V::let_value(V::just(1), let_just{}))), int> &&
                       is_optional_tuple<decltype(V::sync_wait(V::just(1) | V::let_value(let_just{}))), int>);

inline constexpr bool stage5 = let_value_ok;
#endif

#if CPPATLAS_STAGE_NUM >= 7
// ----------------------------------------------------------------- stage 7
CPPATLAS_PREFLIGHT(when_all_ok,
                   "stage 7 (when-all): my::execution::when_all(s...) must return a sender whose value is every child's "
                                  "values in order: sync_wait(when_all(just(1), just(), just(std::string()))) is "
                                  "std::optional<std::tuple<int, std::string>>, and sync_wait(when_all()) is "
                                  "std::optional<std::tuple<>>.",
                   cppatlas::api,
                   is_optional_tuple<decltype(V::sync_wait(V::when_all(V::just(1), V::just(), V::just(std::string())))),
                                     int, std::string> &&
                       is_optional_tuple<decltype(V::sync_wait(V::when_all()))>);

CPPATLAS_PREFLIGHT(when_all_sigs,
                   "stage 7 (when-all): when_all's sender must declare set_error_t(std::exception_ptr) and "
                                  "set_stopped_t() in its completion_signatures.",
                   cppatlas::api,
                   cppatlas::test::sends<decltype(V::when_all(V::just(1))), vocab::set_error_t(std::exception_ptr)> &&
                       cppatlas::test::sends<decltype(V::when_all(V::just(1))), vocab::set_stopped_t()>);

inline constexpr bool stage7 = when_all_ok && when_all_sigs;
#endif

#if CPPATLAS_STAGE_NUM >= 8
// ----------------------------------------------------------------- stage 8
CPPATLAS_PREFLIGHT(pool_ok,
                   "stage 8 (thread-pool): my::execution::static_thread_pool(n) needs get_scheduler(), and "
                                  "schedule(pool.get_scheduler()) must be a sender that connects to a receiver of "
                                  "set_value().",
                   cppatlas::api,
                   std::constructible_from<typename V::static_thread_pool, unsigned> &&
                       requires(typename V::static_thread_pool& p) { p.get_scheduler(); } &&
                       connects<V, decltype(V::schedule(std::declval<typename V::static_thread_pool&>().get_scheduler())),
                                rec_void>);

CPPATLAS_PREFLIGHT(transfer_ok,
                   "stage 8 (thread-pool): starts_on(sch, s), continues_on(s, sch) and `s | continues_on(sch)` must return "
                                  "senders that keep s's values: each sync_waits to std::optional<std::tuple<int>> "
                                  "for s = just(1).",
                   cppatlas::api,
                   is_optional_tuple<decltype(V::sync_wait(V::starts_on(
                                         std::declval<typename V::static_thread_pool&>().get_scheduler(), V::just(1)))),
                                     int> &&
                       is_optional_tuple<decltype(V::sync_wait(V::continues_on(
                                             V::just(1), std::declval<typename V::static_thread_pool&>().get_scheduler()))),
                                         int> &&
                       is_optional_tuple<decltype(V::sync_wait(
                                             V::just(1) |
                                             V::continues_on(std::declval<typename V::static_thread_pool&>().get_scheduler()))),
                                         int>);

inline constexpr bool stage8 = pool_ok && transfer_ok;
#endif

#if CPPATLAS_STAGE_NUM >= 9
// ----------------------------------------------------------------- stage 9
CPPATLAS_PREFLIGHT(awaitable_ok,
                   "stage 9 (awaitable-senders): my::execution::as_awaitable(s) must return an awaiter (await_ready, "
                                  "await_suspend(std::coroutine_handle<>), await_resume) whose await_resume() "
                                  "returns int for just(1), void for just() and std::tuple<int, int> for just(1, 2).",
                   cppatlas::api,
                   cppatlas::coro::rvalue_awaitable<decltype(V::as_awaitable(V::just(1)))> &&
                       std::same_as<cppatlas::coro::await_result_t<decltype(V::as_awaitable(V::just(1)))&&>, int> &&
                       std::is_void_v<cppatlas::coro::await_result_t<decltype(V::as_awaitable(V::just()))&&>> &&
                       std::same_as<cppatlas::coro::await_result_t<decltype(V::as_awaitable(V::just(1, 2)))&&>,
                                    std::tuple<int, int>>);

inline constexpr bool stage9 = awaitable_ok;
#endif

inline constexpr bool all = stage1
#if CPPATLAS_STAGE_NUM >= 2
                            && stage2
#endif
#if CPPATLAS_STAGE_NUM >= 3
                            && stage3
#endif
#if CPPATLAS_STAGE_NUM >= 4
                            && stage4
#endif
#if CPPATLAS_STAGE_NUM >= 5
                            && stage5
#endif
#if CPPATLAS_STAGE_NUM >= 7
                            && stage7
#endif
#if CPPATLAS_STAGE_NUM >= 8
                            && stage8
#endif
#if CPPATLAS_STAGE_NUM >= 9
                            && stage9
#endif
    ;

}  // namespace exec_preflight
