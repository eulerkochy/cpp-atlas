// my/execution/core.hpp - the vocabulary of senders and receivers.
//
// MOST OF THIS FILE IS GIVEN. It defines the names every algorithm uses:
// the completion functions (set_value, set_error, set_stopped), connect,
// start, schedule, get_env and get_stop_token. Read it once; you will call
// these from every file you write.
//
// You edit it in two stages:
//   stage 3  the concepts (sender, receiver, receiver_of, operation_state,
//            sender_to), constraining connect, and the pipe operator |
//   (stage 6 is about forwarding get_env() in your algorithms; the functions
//    it needs are already here)
//
// The customization model is the C++26 one: senders, receivers, operation
// states and schedulers are ordinary classes with MEMBER functions:
//
//   s.connect(r)          -> an operation state          (sender)
//   op.start()            -> begins the work, noexcept   (operation state)
//   r.set_value(vs...)    |
//   r.set_error(e)        |  exactly one of these, once  (receiver)
//   r.set_stopped()       |
//   r.get_env()           -> queries such as the stop token (optional)
//   sch.schedule()        -> a sender that completes on sch's context (scheduler)
//
// and the objects below (connect, start, set_value, ...) call those members.
//
// Completion signatures are deliberately restricted (see the overview):
//   - a sender declares   using completion_signatures = my::execution::completion_signatures<...>;
//   - at most ONE set_value_t(Ts...) signature,
//   - any number of set_error_t(E), and an optional set_stopped_t().
#pragma once

#include <concepts>
#include <cstddef>
#include <exception>
#include <functional>
#include <stop_token>
#include <tuple>
#include <type_traits>
#include <utility>

namespace my::execution {

// ---------------------------------------------------------------------------
// Concept tags: a sender says   using sender_concept = my::execution::sender_t;
//               a receiver says using receiver_concept = my::execution::receiver_t;
// ---------------------------------------------------------------------------
struct sender_t {};
struct receiver_t {};
struct operation_state_t {};
struct scheduler_t {};

// ---------------------------------------------------------------------------
// Completion functions: set_value(r, vs...), set_error(r, e), set_stopped(r)
// call the receiver's member on an RVALUE receiver (std::move(r)). They are
// noexcept: a receiver's completion members must not throw.
// ---------------------------------------------------------------------------
struct set_value_t {
    template <class R, class... Vs>
        requires requires(R&& r, Vs&&... vs) { static_cast<R&&>(r).set_value(static_cast<Vs&&>(vs)...); }
    void operator()(R&& r, Vs&&... vs) const noexcept {
        static_cast<R&&>(r).set_value(static_cast<Vs&&>(vs)...);
    }
};
struct set_error_t {
    template <class R, class E>
        requires requires(R&& r, E&& e) { static_cast<R&&>(r).set_error(static_cast<E&&>(e)); }
    void operator()(R&& r, E&& e) const noexcept {
        static_cast<R&&>(r).set_error(static_cast<E&&>(e));
    }
};
struct set_stopped_t {
    template <class R>
        requires requires(R&& r) { static_cast<R&&>(r).set_stopped(); }
    void operator()(R&& r) const noexcept {
        static_cast<R&&>(r).set_stopped();
    }
};
inline constexpr set_value_t set_value{};
inline constexpr set_error_t set_error{};
inline constexpr set_stopped_t set_stopped{};

// ---------------------------------------------------------------------------
// completion_signatures<Sigs...>: a list of function types such as
// set_value_t(int), set_error_t(std::exception_ptr), set_stopped_t().
// It is never instantiated as a value; it only carries the types.
// ---------------------------------------------------------------------------
template <class... Sigs>
struct completion_signatures {};

template <class S>
using completion_signatures_of_t = typename std::remove_cvref_t<S>::completion_signatures;

// ---------------------------------------------------------------------------
// Environments: get_env(r) returns r.get_env() if r has one, otherwise an
// empty environment. get_stop_token(env) asks env.query(get_stop_token) and
// falls back to a std::stop_token that can never be stopped.
// ---------------------------------------------------------------------------
struct empty_env {};

struct get_env_t {
    template <class R>
    decltype(auto) operator()(const R& r) const noexcept {
        if constexpr (requires { r.get_env(); })
            return r.get_env();
        else
            return empty_env{};
    }
};
inline constexpr get_env_t get_env{};

template <class R>
using env_of_t = decltype(get_env(std::declval<const R&>()));

struct get_stop_token_t {
    template <class Env>
    std::stop_token operator()(const Env& env) const noexcept {
        if constexpr (requires { env.query(get_stop_token_t{}); })
            return env.query(get_stop_token_t{});
        else
            return std::stop_token{};
    }
};
inline constexpr get_stop_token_t get_stop_token{};

// An environment that answers get_stop_token with a given token.
struct stop_token_env {
    std::stop_token token;
    std::stop_token query(get_stop_token_t) const noexcept { return token; }
};

// ---------------------------------------------------------------------------
// TODO(stage 3): the concepts. Until then they accept everything.
//
//   sender<S>             remove_cvref_t<S> is move-constructible, has a
//                         `sender_concept` derived from sender_t, and a
//                         `completion_signatures` that is a
//                         completion_signatures<...>.
//   receiver<R>           move-constructible, `receiver_concept` derived
//                         from receiver_t.
//   receiver_of<R, Sigs>  receiver<R>, and R accepts EVERY signature in
//                         Sigs: for set_value_t(As...),
//                         set_value(std::move(r), As...) is valid; for
//                         set_error_t(E), set_error(std::move(r), E);
//                         for set_stopped_t(), set_stopped(std::move(r)).
//   operation_state<O>    an object type with `o.start()` that is noexcept.
//   sender_to<S, R>       sender<S>, receiver_of<R, completion_signatures_of_t<S>>,
//                         and s.connect(r) is valid.
// ---------------------------------------------------------------------------
template <class S>
concept sender = true;

template <class R>
concept receiver = true;

template <class R, class Sigs>
concept receiver_of = true;

template <class O>
concept operation_state = true;

template <class S, class R>
concept sender_to = true;

// ---------------------------------------------------------------------------
// connect(s, r) and start(op)
// ---------------------------------------------------------------------------
struct connect_t {
    // TODO(stage 3): constrain with sender_to<S, std::remove_cvref_t<R>>, so a
    // receiver that cannot take one of the sender's completions is rejected
    // here, with one clear error.
    template <class S, class R>
        requires requires(S&& s, R&& r) { static_cast<S&&>(s).connect(std::remove_cvref_t<R>(static_cast<R&&>(r))); }
    auto operator()(S&& s, R&& r) const {
        return static_cast<S&&>(s).connect(std::remove_cvref_t<R>(static_cast<R&&>(r)));
    }
};
inline constexpr connect_t connect{};

template <class S, class R>
using connect_result_t = decltype(connect(std::declval<S>(), std::declval<R>()));

struct start_t {
    template <class O>
        requires requires(O& o) {
            { o.start() } noexcept;
        }
    void operator()(O& o) const noexcept {
        o.start();
    }
};
inline constexpr start_t start{};

// ---------------------------------------------------------------------------
// Schedulers: sch.schedule() returns a sender that completes on sch's context.
// ---------------------------------------------------------------------------
struct schedule_t {
    template <class Sch>
        requires requires(Sch&& sch) { static_cast<Sch&&>(sch).schedule(); }
    auto operator()(Sch&& sch) const {
        return static_cast<Sch&&>(sch).schedule();
    }
};
inline constexpr schedule_t schedule{};

template <class Sch>
concept scheduler = std::copy_constructible<std::remove_cvref_t<Sch>> &&
                    std::equality_comparable<std::remove_cvref_t<Sch>> &&
                    requires(Sch&& sch) { schedule(static_cast<Sch&&>(sch)); };

// ---------------------------------------------------------------------------
// TODO(stage 3): pipes.
//
// An adaptor closure is a "sender with a hole": then(f) (one argument) returns
// a closure c, and  s | c  means  c(s).  Closures compose:  c1 | c2  is a
// closure c with  s | c  ==  (s | c1) | c2.
//
// Suggested shape (the tests only use the results):
//
//   template <class Derived> struct sender_adaptor_closure {};   // CRTP marker
//   template <sender S, class C> requires <C derives from sender_adaptor_closure<C>>
//   auto operator|(S&& s, C&& c);                                // c(s)
//   template <closure C1, closure C2> auto operator|(C1&&, C2&&); // composed closure
//
// Put operator| in THIS namespace and derive your closures from
// sender_adaptor_closure<...>, so argument-dependent lookup finds it.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Helpers you may find useful (keep, change or delete them)
// ---------------------------------------------------------------------------
namespace detail {

// Constructs an immovable object in place from a function's prvalue result:
//   std::optional<Op> op;  op.emplace(emplace_from{[&] { return connect(s, r); }});
// T is direct-initialized from the conversion function's prvalue (guaranteed
// copy elision), so T needs no move constructor. You will want it in stage 5.
template <class Fn>
struct emplace_from {
    Fn fn;
    using result_type = std::invoke_result_t<Fn&&>;
    operator result_type() && { return std::move(fn)(); }  // NOLINT(google-explicit-constructor)
};
template <class Fn>
emplace_from(Fn) -> emplace_from<Fn>;

// Turns any error value into a std::exception_ptr.
template <class E>
std::exception_ptr as_exception_ptr(E&& e) noexcept {
    if constexpr (std::same_as<std::decay_t<E>, std::exception_ptr>)
        return static_cast<E&&>(e);
    else
        return std::make_exception_ptr(static_cast<E&&>(e));
}

}  // namespace detail

}  // namespace my::execution
