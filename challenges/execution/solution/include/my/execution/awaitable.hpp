// my/execution/awaitable.hpp - awaiting a sender from a coroutine
// (reference solution, stage 9).
//
//   T x = co_await as_awaitable(s);
//
//   one value  -> that value       several values -> std::tuple of them
//   no value   -> void             error          -> rethrown (exception_ptr as is,
//                                                    any other error thrown by value)
//   stopped    -> throws my::execution::operation_stopped
#pragma once

#include <atomic>
#include <coroutine>
#include <exception>
#include <optional>
#include <tuple>
#include <type_traits>
#include <utility>
#include <variant>

#include "core.hpp"

namespace my::execution {

// Thrown by co_await when the awaited sender completes with set_stopped.
struct operation_stopped : std::exception {
    const char* what() const noexcept override { return "my::execution::operation_stopped"; }
};

namespace detail {

template <class Tuple>
struct await_result {
    using type = Tuple;
};
template <>
struct await_result<std::tuple<>> {
    using type = void;
};
template <class T>
struct await_result<std::tuple<T>> {
    using type = T;
};

template <class S>
class sender_awaiter {
    using values_t = value_types_of_t<S, decayed_tuple>;
    using result_t = typename await_result<values_t>::type;

    struct receiver {
        using receiver_concept = receiver_t;
        sender_awaiter* self;

        template <class... Vs>
        void set_value(Vs&&... vs) && noexcept {
            try {
                self->result_.template emplace<1>(static_cast<Vs&&>(vs)...);
            } catch (...) {
                self->result_.template emplace<2>(std::current_exception());
            }
            self->done();
        }
        template <class E>
        void set_error(E&& e) && noexcept {
            self->result_.template emplace<2>(as_exception_ptr(static_cast<E&&>(e)));
            self->done();
        }
        void set_stopped() && noexcept {
            self->result_.template emplace<3>();
            self->done();
        }
    };
    using op_t = connect_result_t<S, receiver>;

public:
    explicit sender_awaiter(S&& s) : sender_(std::move(s)) {}
    // Movable until it is awaited (the operation state is created in await_suspend).
    sender_awaiter(sender_awaiter&& other) : sender_(std::move(other.sender_)) {}
    sender_awaiter& operator=(sender_awaiter&&) = delete;

    bool await_ready() const noexcept { return false; }

    // Starts the operation. If it completed during start() (synchronously), do
    // not suspend: return false and let the coroutine continue on this stack.
    // Otherwise the completion, on whatever thread, resumes it - but only
    // after await_suspend has returned, never inside it.
    bool await_suspend(std::coroutine_handle<> h) {
        handle_ = h;
        op_.emplace(emplace_from{[this] { return execution::connect(std::move(*sender_), receiver{this}); }});
        execution::start(*op_);
        // The first of {await_suspend finishing, the completion} to arrive
        // flips the flag; the second one is responsible for resuming.
        return !arrived_.exchange(true, std::memory_order_acq_rel);
    }

    result_t await_resume() {
        switch (result_.index()) {
        case 2:
            std::rethrow_exception(std::get<2>(result_));
        case 3:
            throw operation_stopped{};
        default:
            break;
        }
        if constexpr (!std::is_void_v<result_t>) {
            if constexpr (std::tuple_size_v<values_t> == 1)
                return std::move(std::get<0>(std::get<1>(result_)));
            else
                return std::move(std::get<1>(result_));
        }
    }

private:
    void done() noexcept {
        if (arrived_.exchange(true, std::memory_order_acq_rel)) handle_.resume();
    }

    std::optional<S> sender_;
    std::coroutine_handle<> handle_;
    std::atomic<bool> arrived_{false};
    std::variant<std::monostate, values_t, std::exception_ptr, std::monostate> result_;
    std::optional<op_t> op_;
};

}  // namespace detail

struct as_awaitable_t {
    template <sender S>
    auto operator()(S&& s) const {
        return detail::sender_awaiter<std::remove_cvref_t<S>>(std::remove_cvref_t<S>(static_cast<S&&>(s)));
    }
};
inline constexpr as_awaitable_t as_awaitable{};

}  // namespace my::execution
