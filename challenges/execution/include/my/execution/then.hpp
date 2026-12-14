// my/execution/then.hpp - stage 2: then, upon_error, upon_stopped
// (completion signatures and the one-argument pipeable forms: stage 3;
// forwarding the environment: stage 6).
//
//   then(s, f)          s's set_value(vs...)  -> set_value(f(vs...))   (set_value() if f returns void)
//   upon_error(s, f)    s's set_error(e)      -> set_value(f(e))
//   upon_stopped(s, f)  s's set_stopped()     -> set_value(f())
//
// The other two channels pass through unchanged. If f throws, the result is
// set_error(std::current_exception()).
//
// The idea: then's operation state can simply BE the child's operation state,
// connected to a receiver of yours that holds the downstream receiver and f.
#pragma once

#include <exception>
#include <functional>
#include <type_traits>
#include <utility>

#include "core.hpp"

namespace my::execution {

// TODO(stage 2): `auto operator()(S&& s, F&& f) const` returning a sender.
// TODO(stage 3): `auto operator()(F&& f) const` returning a pipeable closure,
//                and a `completion_signatures` for the sender.
struct then_t {};
struct upon_error_t {};
struct upon_stopped_t {};

inline constexpr then_t then{};
inline constexpr upon_error_t upon_error{};
inline constexpr upon_stopped_t upon_stopped{};

}  // namespace my::execution
