// my/execution/let_value.hpp - let_value (reference solution, stage 5;
// environment forwarding in stage 6).
#pragma once

#include <exception>
#include <functional>
#include <optional>
#include <tuple>
#include <type_traits>
#include <utility>

#include "core.hpp"

namespace my::execution {

namespace detail {

// let_value(s, f): when s completes with values vs..., the values are stored
// in the operation state, f(stored...) returns a new sender, and that sender
// is connected and started IN PLACE, in the same operation state.
template <class S, class F, class R>
struct let_value_operation {
    using operation_state_concept = operation_state_t;
    using values_t = value_types_of_t<S, decayed_tuple>;

    template <class Tuple>
    struct result_sender;
    template <class... Ts>
    struct result_sender<std::tuple<Ts...>> {
        using type = std::invoke_result_t<F, Ts&...>;
    };
    using second_sender_t = typename result_sender<values_t>::type;

    // Receives the FIRST sender's completion.
    struct first_receiver {
        using receiver_concept = receiver_t;
        let_value_operation* op;

        template <class... Vs>
        void set_value(Vs&&... vs) && noexcept {
            op->on_value(static_cast<Vs&&>(vs)...);
        }
        template <class E>
        void set_error(E&& e) && noexcept {
            execution::set_error(std::move(op->rcvr), static_cast<E&&>(e));
        }
        void set_stopped() && noexcept { execution::set_stopped(std::move(op->rcvr)); }
        decltype(auto) get_env() const noexcept { return execution::get_env(op->rcvr); }
    };

    // Receives the SECOND sender's completion and forwards it downstream.
    struct second_receiver {
        using receiver_concept = receiver_t;
        let_value_operation* op;

        template <class... Vs>
        void set_value(Vs&&... vs) && noexcept {
            execution::set_value(std::move(op->rcvr), static_cast<Vs&&>(vs)...);
        }
        template <class E>
        void set_error(E&& e) && noexcept {
            execution::set_error(std::move(op->rcvr), static_cast<E&&>(e));
        }
        void set_stopped() && noexcept { execution::set_stopped(std::move(op->rcvr)); }
        decltype(auto) get_env() const noexcept { return execution::get_env(op->rcvr); }
    };

    using first_op_t = connect_result_t<S, first_receiver>;
    using second_op_t = connect_result_t<second_sender_t, second_receiver>;

    R rcvr;
    F fn;
    std::optional<values_t> values;  // the first sender's values live HERE, as long as the operation
    first_op_t first;
    std::optional<second_op_t> second;

    template <class S2>
    let_value_operation(S2&& s, F&& f, R&& r)
        : rcvr(std::move(r)),
          fn(std::move(f)),
          first(execution::connect(static_cast<S2&&>(s), first_receiver{this})) {}
    let_value_operation(let_value_operation&&) = delete;
    let_value_operation& operator=(let_value_operation&&) = delete;

    void start() & noexcept { execution::start(first); }

    template <class... Vs>
    void on_value(Vs&&... vs) noexcept {
        try {
            values.emplace(static_cast<Vs&&>(vs)...);
            second.emplace(emplace_from{[this] {
                return execution::connect(std::apply(std::ref(fn), *values), second_receiver{this});
            }});
        } catch (...) {
            execution::set_error(std::move(rcvr), std::current_exception());
            return;
        }
        execution::start(*second);
    }
};

template <class S, class F>
struct let_value_sender {
    using sender_concept = sender_t;

    template <class Tuple>
    struct second_sigs;
    template <class... Ts>
    struct second_sigs<std::tuple<Ts...>> {
        using type = completion_signatures_of_t<std::invoke_result_t<F, Ts&...>>;
    };
    using completion_signatures =
        concat_sigs_t<non_value_sigs_t<completion_signatures_of_t<S>>,
                      typename second_sigs<value_types_of_t<S, decayed_tuple>>::type,
                      execution::completion_signatures<set_error_t(std::exception_ptr)>>;

    S child;
    F fn;

    template <class R>
    let_value_operation<S, F, R> connect(R r) && {
        return let_value_operation<S, F, R>(std::move(child), std::move(fn), std::move(r));
    }
    template <class R>
        requires std::copy_constructible<S> && std::copy_constructible<F>
    let_value_operation<S, F, R> connect(R r) const& {
        F f = fn;
        return let_value_operation<S, F, R>(child, std::move(f), std::move(r));
    }
};

}  // namespace detail

struct let_value_t {
    template <sender S, class F>
        requires std::move_constructible<std::decay_t<F>>
    auto operator()(S&& s, F&& f) const {
        return detail::let_value_sender<std::remove_cvref_t<S>, std::decay_t<F>>{static_cast<S&&>(s),
                                                                                  static_cast<F&&>(f)};
    }
    template <class F>
        requires std::move_constructible<std::decay_t<F>>
    auto operator()(F&& f) const {
        return detail::bound_closure<let_value_t, std::decay_t<F>>{{}, {static_cast<F&&>(f)}};
    }
};
inline constexpr let_value_t let_value{};

}  // namespace my::execution
