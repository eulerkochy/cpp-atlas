// my/execution/let_value.hpp - stage 5: let_value.
//
//   let_value(s, f)   when s completes with set_value(vs...), store the values
//                     IN THE OPERATION STATE, call f(stored...) (f receives
//                     lvalue references to them), connect the sender f
//                     returns, start it, and complete with whatever it
//                     completes with. Errors and stopped from s skip f.
//                     If f (or connecting its sender) throws: set_error.
//   let_value(f)      the pipeable form.
//
// The values must outlive the second operation, and the second operation
// state cannot be moved: build it in place inside your operation state with
// detail::emplace_from from core.hpp.
#pragma once

#include <exception>
#include <functional>
#include <optional>
#include <tuple>
#include <type_traits>
#include <utility>

#include "core.hpp"

namespace my::execution {

// TODO(stage 5)
struct let_value_t {};
inline constexpr let_value_t let_value{};

}  // namespace my::execution
