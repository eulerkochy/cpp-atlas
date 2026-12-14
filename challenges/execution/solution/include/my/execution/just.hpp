// my/execution/just.hpp - just, just_error, just_stopped (reference solution, stage 1).
#pragma once

#include <tuple>
#include <type_traits>
#include <utility>

#include "core.hpp"

namespace my::execution {

namespace detail {

// One sender template for all three factories: Tag is the completion channel
// (set_value_t, set_error_t or set_stopped_t) and Vs are the stored arguments.
template <class Tag, class... Vs>
struct just_sender {
    using sender_concept = sender_t;
    using completion_signatures = execution::completion_signatures<Tag(Vs...)>;

    std::tuple<Vs...> values;

    template <class R>
    struct operation {
        using operation_state_concept = operation_state_t;

        std::tuple<Vs...> values;
        R rcvr;

        // The receiver and the values are MOVED in at connect; nothing runs
        // until start(). The operation state never moves: whoever holds it
        // (a parent operation, a coroutine frame) may give out pointers to it.
        template <class Tup>
        operation(Tup&& vs, R&& r) : values(static_cast<Tup&&>(vs)), rcvr(std::move(r)) {}
        operation(operation&&) = delete;
        operation& operator=(operation&&) = delete;

        void start() & noexcept {
            std::apply([this](Vs&... vs) { Tag{}(std::move(rcvr), std::move(vs)...); }, values);
        }
    };

    template <class R>
    operation<R> connect(R r) && {
        return operation<R>(std::move(values), std::move(r));
    }
    template <class R>
        requires(std::copy_constructible<Vs> && ...)
    operation<R> connect(R r) const& {
        return operation<R>(values, std::move(r));
    }
};

}  // namespace detail

struct just_t {
    template <class... Vs>
        requires(std::constructible_from<std::decay_t<Vs>, Vs> && ...)
    auto operator()(Vs&&... vs) const {
        return detail::just_sender<set_value_t, std::decay_t<Vs>...>{{static_cast<Vs&&>(vs)...}};
    }
};
struct just_error_t {
    template <class E>
        requires std::constructible_from<std::decay_t<E>, E>
    auto operator()(E&& e) const {
        return detail::just_sender<set_error_t, std::decay_t<E>>{{static_cast<E&&>(e)}};
    }
};
struct just_stopped_t {
    auto operator()() const noexcept { return detail::just_sender<set_stopped_t>{}; }
};

inline constexpr just_t just{};
inline constexpr just_error_t just_error{};
inline constexpr just_stopped_t just_stopped{};

}  // namespace my::execution
