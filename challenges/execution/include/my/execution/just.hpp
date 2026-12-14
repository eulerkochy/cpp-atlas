// my/execution/just.hpp - stage 1: just, just_error, just_stopped.
//
// just_stopped() is written for you below, as a worked example of the three
// pieces every sender has: the sender, its operation state, and connect().
// Write just(vs...) and just_error(e) the same way.
//
//   just(vs...)     sends set_value(vs...)   completion_signatures<set_value_t(decay_t<Vs>...)>
//   just_error(e)   sends set_error(e)       completion_signatures<set_error_t(decay_t<E>)>
//   just_stopped()  sends set_stopped()      completion_signatures<set_stopped_t()>
//
// What the stage 1 tests check:
//   - nothing happens at connect(); the receiver is completed in start(), once;
//   - connect() MOVES the receiver into the operation state (the receiver you
//     passed is often a temporary that is gone by the time start() runs);
//   - connecting an rvalue sender moves the values out of it; connecting an
//     lvalue copies them, and is not allowed for move-only values;
//   - operation states can be neither copied nor moved;
//   - connect() and start() allocate nothing.
#pragma once

#include <tuple>
#include <type_traits>
#include <utility>

#include "core.hpp"

namespace my::execution {

namespace detail {

// --- worked example: just_stopped() -------------------------------------------
struct just_stopped_sender {
    using sender_concept = sender_t;
    using completion_signatures = execution::completion_signatures<set_stopped_t()>;

    // The operation state: what connect() returns. It owns the receiver.
    template <class R>
    struct operation {
        using operation_state_concept = operation_state_t;

        R rcvr;

        explicit operation(R&& r) : rcvr(std::move(r)) {}
        // Immovable: whoever holds an operation state may hand out pointers to
        // it (a parent operation, a coroutine frame), so it never moves.
        operation(operation&&) = delete;
        operation& operator=(operation&&) = delete;

        // Begins the work. Here the work is "complete right away".
        void start() & noexcept { execution::set_stopped(std::move(rcvr)); }
    };

    // Returning a prvalue of an immovable type is fine (guaranteed copy elision).
    template <class R>
    operation<R> connect(R r) const {
        return operation<R>(std::move(r));
    }
};

}  // namespace detail

// TODO(stage 1): give just_t a call operator `auto operator()(Vs&&... vs) const`
// that returns a sender storing std::decay_t<Vs>... (a std::tuple is handy).
struct just_t {};

// TODO(stage 1): give just_error_t a call operator `auto operator()(E&& e) const`.
struct just_error_t {};

struct just_stopped_t {
    auto operator()() const noexcept { return detail::just_stopped_sender{}; }
};

inline constexpr just_t just{};
inline constexpr just_error_t just_error{};
inline constexpr just_stopped_t just_stopped{};

}  // namespace my::execution
