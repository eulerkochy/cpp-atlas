// my/execution/awaitable.hpp - stage 9: awaiting a sender from a coroutine.
//
//   T x = co_await as_awaitable(s);
//
//   one value      -> that value          several values -> std::tuple of them
//   no value       -> void                error          -> rethrown in the coroutine
//                                                          (exception_ptr as is, any
//                                                           other error thrown by value)
//   stopped        -> throws my::execution::operation_stopped
//
// The operation state lives in the awaiter (and so in the coroutine frame):
// no allocation. A sender may complete INSIDE start(); then the coroutine must
// continue without being resumed from inside await_suspend.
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

// Thrown by co_await when the awaited sender completes with set_stopped. (Given.)
struct operation_stopped : std::exception {
    const char* what() const noexcept override { return "my::execution::operation_stopped"; }
};

// TODO(stage 9): `auto operator()(S&& s) const` returning an awaiter.
struct as_awaitable_t {};
inline constexpr as_awaitable_t as_awaitable{};

}  // namespace my::execution
