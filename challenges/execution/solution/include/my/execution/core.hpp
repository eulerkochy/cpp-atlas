// my/execution/core.hpp - the vocabulary of senders and receivers (reference solution).
//
// The customization model is the C++26 one: senders, receivers, operation
// states and schedulers are ordinary classes with MEMBER functions
// (s.connect(r), op.start(), r.set_value(...), sch.schedule(), r.get_env()),
// and the objects in this namespace (connect, start, set_value, ...) call
// those members. No tag_invoke.
//
// Completion signatures are restricted (see the challenge overview):
//   - a sender declares   using completion_signatures = my::execution::completion_signatures<...>;
//   - at most one set_value_t(Ts...) signature,
//   - any number of set_error_t(E) and an optional set_stopped_t().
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
// Concept tags
// ---------------------------------------------------------------------------
struct sender_t {};
struct receiver_t {};
struct operation_state_t {};
struct scheduler_t {};

// ---------------------------------------------------------------------------
// Completion functions: set_value(r, vs...), set_error(r, e), set_stopped(r)
// call r's member functions on an rvalue receiver. They are noexcept: a
// receiver's completion members must not throw.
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
// Stage 3: the concepts
// ---------------------------------------------------------------------------
namespace detail {

template <class T>
inline constexpr bool is_completion_signatures = false;
template <class... Sigs>
inline constexpr bool is_completion_signatures<completion_signatures<Sigs...>> = true;

// Can receiver R take the completion described by Sig?
template <class R, class Sig>
inline constexpr bool accepts = false;
template <class R, class... As>
inline constexpr bool accepts<R, set_value_t(As...)> =
    requires(R&& r, As&&... as) { set_value(static_cast<R&&>(r), static_cast<As&&>(as)...); };
template <class R, class E>
inline constexpr bool accepts<R, set_error_t(E)> = requires(R&& r, E&& e) { set_error(static_cast<R&&>(r), static_cast<E&&>(e)); };
template <class R>
inline constexpr bool accepts<R, set_stopped_t()> = requires(R&& r) { set_stopped(static_cast<R&&>(r)); };

template <class R, class Sigs>
inline constexpr bool accepts_all = false;
template <class R, class... Sigs>
inline constexpr bool accepts_all<R, completion_signatures<Sigs...>> = (accepts<R, Sigs> && ...);

}  // namespace detail

template <class S>
concept sender = std::move_constructible<std::remove_cvref_t<S>> &&
                 requires { typename std::remove_cvref_t<S>::sender_concept; } &&
                 std::derived_from<typename std::remove_cvref_t<S>::sender_concept, sender_t> &&
                 requires { typename completion_signatures_of_t<S>; } &&
                 detail::is_completion_signatures<completion_signatures_of_t<S>>;

template <class R>
concept receiver = std::move_constructible<std::remove_cvref_t<R>> &&
                   std::constructible_from<std::remove_cvref_t<R>, std::remove_cvref_t<R>> &&
                   requires { typename std::remove_cvref_t<R>::receiver_concept; } &&
                   std::derived_from<typename std::remove_cvref_t<R>::receiver_concept, receiver_t>;

template <class R, class Sigs>
concept receiver_of = receiver<R> && detail::accepts_all<std::remove_cvref_t<R>, Sigs>;

template <class O>
concept operation_state = std::destructible<O> && std::is_object_v<O> && requires(O& o) {
    { o.start() } noexcept;
};

template <class S, class R>
concept sender_to = sender<S> && receiver_of<R, completion_signatures_of_t<S>> &&
                    requires(S&& s, R&& r) { static_cast<S&&>(s).connect(static_cast<R&&>(r)); };

// ---------------------------------------------------------------------------
// connect(s, r) and start(op)
// ---------------------------------------------------------------------------
struct connect_t {
    template <class S, class R>
        requires sender_to<S, std::remove_cvref_t<R>>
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
                    requires(Sch&& sch) {
                        { schedule(static_cast<Sch&&>(sch)) } -> sender;
                    };

// ---------------------------------------------------------------------------
// Stage 3: pipes. An adaptor closure is a "sender with a hole":
//   then(f) returns a closure c, and  s | c  is  c(s).
//   Closures compose:  c1 | c2  is a closure c such that  s | c == (s | c1) | c2.
// ---------------------------------------------------------------------------
template <class Derived>
struct sender_adaptor_closure {};

namespace detail {
template <class C>
concept adaptor_closure = std::derived_from<std::remove_cvref_t<C>, sender_adaptor_closure<std::remove_cvref_t<C>>> &&
                          std::move_constructible<std::remove_cvref_t<C>> && !sender<C>;

template <class C1, class C2>
struct composed_closure : sender_adaptor_closure<composed_closure<C1, C2>> {
    C1 first;
    C2 second;

    template <sender S>
        requires std::invocable<C1&&, S> && std::invocable<C2&&, std::invoke_result_t<C1&&, S>>
    auto operator()(S&& s) && {
        return std::move(second)(std::move(first)(static_cast<S&&>(s)));
    }
    template <sender S>
        requires std::invocable<const C1&, S> && std::invocable<const C2&, std::invoke_result_t<const C1&, S>>
    auto operator()(S&& s) const& {
        return second(first(static_cast<S&&>(s)));
    }
};

// A closure that binds the trailing arguments of an adaptor object:
// bound_closure<then_t, F>{f}(s) == then(s, f).
template <class Adaptor, class... Args>
struct bound_closure : sender_adaptor_closure<bound_closure<Adaptor, Args...>> {
    std::tuple<Args...> args;

    template <sender S>
        requires std::invocable<const Adaptor&, S, Args...>
    auto operator()(S&& s) && {
        return std::apply([&](Args&... as) { return Adaptor{}(static_cast<S&&>(s), std::move(as)...); }, args);
    }
    template <sender S>
        requires std::invocable<const Adaptor&, S, const Args&...>
    auto operator()(S&& s) const& {
        return std::apply([&](const Args&... as) { return Adaptor{}(static_cast<S&&>(s), as...); }, args);
    }
};
}  // namespace detail

template <sender S, detail::adaptor_closure C>
    requires std::invocable<C, S>
auto operator|(S&& s, C&& c) {
    return static_cast<C&&>(c)(static_cast<S&&>(s));
}

template <detail::adaptor_closure C1, detail::adaptor_closure C2>
auto operator|(C1&& c1, C2&& c2) {
    return detail::composed_closure<std::remove_cvref_t<C1>, std::remove_cvref_t<C2>>{
        {}, static_cast<C1&&>(c1), static_cast<C2&&>(c2)};
}

// ---------------------------------------------------------------------------
// Helpers shared by the algorithms (not part of the tested interface)
// ---------------------------------------------------------------------------
namespace detail {

// Constructs an immovable object in place from a function's prvalue result:
//   std::optional<Op> op;  op.emplace(emplace_from{[&] { return connect(s, r); }});
// T is direct-initialized from the conversion function's prvalue (guaranteed
// copy elision), so T needs no move constructor.
template <class Fn>
struct emplace_from {
    Fn fn;
    using result_type = std::invoke_result_t<Fn&&>;
    operator result_type() && { return std::move(fn)(); }  // NOLINT(google-explicit-constructor)
};
template <class Fn>
emplace_from(Fn) -> emplace_from<Fn>;

// Type-list plumbing over completion_signatures.
template <class... Lists>
struct concat_sigs;
template <>
struct concat_sigs<> {
    using type = completion_signatures<>;
};
template <class... A>
struct concat_sigs<completion_signatures<A...>> {
    using type = completion_signatures<A...>;
};
template <class... A, class... B, class... Rest>
struct concat_sigs<completion_signatures<A...>, completion_signatures<B...>, Rest...> {
    using type = typename concat_sigs<completion_signatures<A..., B...>, Rest...>::type;
};
template <class... Lists>
using concat_sigs_t = typename concat_sigs<Lists...>::type;

// The value types of a sender's (single) set_value_t signature, as
// Tuple<Ts...>; Tuple<> if it never completes with a value.
template <class Sigs, template <class...> class Tuple>
struct value_types_of;
template <template <class...> class Tuple>
struct value_types_of<completion_signatures<>, Tuple> {
    using type = Tuple<>;
    static constexpr bool has_value = false;
};
template <class First, class... Rest, template <class...> class Tuple>
struct value_types_of<completion_signatures<First, Rest...>, Tuple>
    : value_types_of<completion_signatures<Rest...>, Tuple> {};
template <class... Ts, class... Rest, template <class...> class Tuple>
struct value_types_of<completion_signatures<set_value_t(Ts...), Rest...>, Tuple> {
    using type = Tuple<Ts...>;
    static constexpr bool has_value = true;
};

template <class S, template <class...> class Tuple>
using value_types_of_t = typename value_types_of<completion_signatures_of_t<S>, Tuple>::type;

template <class... Ts>
using decayed_tuple = std::tuple<std::decay_t<Ts>...>;

template <class Sigs, class Sig>
inline constexpr bool contains_sig = false;
template <class... Sigs, class Sig>
inline constexpr bool contains_sig<completion_signatures<Sigs...>, Sig> = (std::same_as<Sigs, Sig> || ...);

// Every error and stopped signature of Sigs (no value signatures).
template <class Sig>
struct non_value {
    using type = completion_signatures<Sig>;
};
template <class... Ts>
struct non_value<set_value_t(Ts...)> {
    using type = completion_signatures<>;
};
template <class Sigs>
struct non_value_sigs;
template <class... Sigs>
struct non_value_sigs<completion_signatures<Sigs...>> {
    using type = concat_sigs_t<completion_signatures<>, typename non_value<Sigs>::type...>;
};
template <class Sigs>
using non_value_sigs_t = typename non_value_sigs<Sigs>::type;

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
