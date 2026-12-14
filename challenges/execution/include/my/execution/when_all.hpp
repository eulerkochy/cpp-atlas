// my/execution/when_all.hpp - stage 7: when_all.
//
//   when_all(s1, s2, ...)   starts every child; completes after ALL of them have:
//     - all values  -> set_value(values of s1..., values of s2..., ...) in argument order
//     - an error    -> stop the others (through a std::stop_source whose token
//                      the children see in their environment), wait for them,
//                      then set_error with the FIRST error (as std::exception_ptr)
//     - stopped     -> stop the others, wait, then set_stopped()
//   A stop request from downstream (the receiver's stop token) is forwarded to
//   every child. Children may complete on any thread, concurrently.
//
//   completion_signatures: set_value_t(all value types...),
//                          set_error_t(std::exception_ptr), set_stopped_t()
#pragma once

#include <atomic>
#include <cstddef>
#include <exception>
#include <optional>
#include <stop_token>
#include <tuple>
#include <type_traits>
#include <utility>

#include "core.hpp"

namespace my::execution {

// TODO(stage 7)
struct when_all_t {};
inline constexpr when_all_t when_all{};

}  // namespace my::execution
