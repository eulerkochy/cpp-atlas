// my/execution/then.hpp - then, upon_error, upon_stopped (reference solution,
// stage 2; completion signatures and pipes in stage 3; environment forwarding
// in stage 6).
#pragma once

#include <exception>
#include <functional>
#include <type_traits>
#include <utility>

#include "core.hpp"

namespace my::execution {

namespace detail {

// What calling F with a completion's arguments produces, as a completion
// signature: set_value_t() for void, set_value_t(R) otherwise.
template <class Result>
struct value_sig_for {
    using type = set_value_t(Result);
};
template <>
struct value_sig_for<void> {
    using type = set_value_t();
};
template <class F, class... As>
using then_value_sig = typename value_sig_for<std::invoke_result_t<F, As...>>::type;

// Maps one child signature through the adaptor. Tag is the channel the
// function applies to (set_value_t for then, set_error_t for upon_error,
// set_stopped_t for upon_stopped); other channels pass through unchanged.
template <class Tag, class F, class Sig>
struct then_transform {
    using type = completion_signatures<Sig>;
};
template <class Tag, class F, class... As>
    requires std::same_as<Tag, set_value_t>
struct then_transform<Tag, F, set_value_t(As...)> {
    using type = std::conditional_t<std::is_nothrow_invocable_v<F, As...>, completion_signatures<then_value_sig<F, As...>>,
                                    completion_signatures<then_value_sig<F, As...>, set_error_t(std::exception_ptr)>>;
};
template <class Tag, class F, class E>
    requires std::same_as<Tag, set_error_t>
struct then_transform<Tag, F, set_error_t(E)> {
    using type = std::conditional_t<std::is_nothrow_invocable_v<F, E>, completion_signatures<then_value_sig<F, E>>,
                                    completion_signatures<then_value_sig<F, E>, set_error_t(std::exception_ptr)>>;
};
template <class Tag, class F>
    requires std::same_as<Tag, set_stopped_t>
struct then_transform<Tag, F, set_stopped_t()> {
    using type = std::conditional_t<std::is_nothrow_invocable_v<F>, completion_signatures<then_value_sig<F>>,
                                    completion_signatures<then_value_sig<F>, set_error_t(std::exception_ptr)>>;
};

template <class Tag, class F, class Sigs>
struct then_sigs;
template <class Tag, class F, class... Sigs>
struct then_sigs<Tag, F, completion_signatures<Sigs...>> {
    using type = concat_sigs_t<completion_signatures<>, typename then_transform<Tag, F, Sigs>::type...>;
};

// Calls f(args...) and completes r with the result, or with set_error if f throws.
template <class R, class F, class... As>
void invoke_and_complete(R& r, F& f, As&&... as) noexcept {
    auto go = [&] {
        if constexpr (std::is_void_v<std::invoke_result_t<F, As...>>) {
            std::invoke(std::move(f), static_cast<As&&>(as)...);
            execution::set_value(std::move(r));
        } else {
            execution::set_value(std::move(r), std::invoke(std::move(f), static_cast<As&&>(as)...));
        }
    };
    if constexpr (std::is_nothrow_invocable_v<F, As...>) {
        go();
    } else {
        try {
            go();
        } catch (...) {
            execution::set_error(std::move(r), std::current_exception());
        }
    }
}

template <class Tag, class R, class F>
struct then_receiver {
    using receiver_concept = receiver_t;

    R rcvr;
    F fn;

    template <class... Vs>
    void set_value(Vs&&... vs) && noexcept {
        if constexpr (std::same_as<Tag, set_value_t>)
            invoke_and_complete(rcvr, fn, static_cast<Vs&&>(vs)...);
        else
            execution::set_value(std::move(rcvr), static_cast<Vs&&>(vs)...);
    }
    template <class E>
    void set_error(E&& e) && noexcept {
        if constexpr (std::same_as<Tag, set_error_t>)
            invoke_and_complete(rcvr, fn, static_cast<E&&>(e));
        else
            execution::set_error(std::move(rcvr), static_cast<E&&>(e));
    }
    void set_stopped() && noexcept {
        if constexpr (std::same_as<Tag, set_stopped_t>)
            invoke_and_complete(rcvr, fn);
        else
            execution::set_stopped(std::move(rcvr));
    }

    // Stage 6: queries (the stop token) go to the receiver downstream.
    decltype(auto) get_env() const noexcept { return execution::get_env(rcvr); }
};

template <class Tag, class S, class F>
struct then_sender {
    using sender_concept = sender_t;
    using completion_signatures = typename then_sigs<Tag, F, completion_signatures_of_t<S>>::type;

    S child;
    F fn;

    // then's operation state IS the child's operation state, connected to a
    // receiver that holds the downstream receiver and the function: nothing
    // is allocated, and the function lives as long as the operation.
    template <class R>
    auto connect(R r) && {
        return execution::connect(std::move(child), then_receiver<Tag, R, F>{std::move(r), std::move(fn)});
    }
    template <class R>
        requires std::copy_constructible<S> && std::copy_constructible<F>
    auto connect(R r) const& {
        return execution::connect(child, then_receiver<Tag, R, F>{std::move(r), fn});
    }
};

template <class Tag, class Self>
struct then_like {
    template <sender S, class F>
        requires std::move_constructible<std::decay_t<F>>
    auto operator()(S&& s, F&& f) const {
        return then_sender<Tag, std::remove_cvref_t<S>, std::decay_t<F>>{static_cast<S&&>(s), static_cast<F&&>(f)};
    }
    template <class F>
        requires std::move_constructible<std::decay_t<F>>
    auto operator()(F&& f) const {
        return bound_closure<Self, std::decay_t<F>>{{}, {static_cast<F&&>(f)}};
    }
};

}  // namespace detail

struct then_t : detail::then_like<set_value_t, then_t> {};
struct upon_error_t : detail::then_like<set_error_t, upon_error_t> {};
struct upon_stopped_t : detail::then_like<set_stopped_t, upon_stopped_t> {};

inline constexpr then_t then{};
inline constexpr upon_error_t upon_error{};
inline constexpr upon_stopped_t upon_stopped{};

}  // namespace my::execution
