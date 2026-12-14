// tests/support/subject.hpp - the ONE place that decides what the tests are testing.
//
// The tests always test <my/execution.hpp>, found through the include path
// CMake sets. There is no USE_STD mode: neither libstdc++ 16 nor libc++ 21
// ships std::execution (C++26), so there is nothing standard to compare
// against.
//
// cppatlas::api is a facade over my::execution. Test bodies receive it as the
// template parameter `ex` (see preflight.hpp), so `ex::then(...)` and
// `typename ex::run_loop` are DEPENDENT: they are compiled only when the
// stage's preflight checks pass, and a missing algorithm produces one clear
// static_assert message instead of a wall of template errors.
//
// The starter header declares every name below from stage 1 on (most of them
// as empty placeholders), so this facade always compiles.
#pragma once

#include <utility>

#include <my/execution.hpp>

namespace cppatlas {

struct api {
    // the vocabulary (given in the starter)
    static constexpr const auto& connect = my::execution::connect;
    static constexpr const auto& start = my::execution::start;
    static constexpr const auto& set_value = my::execution::set_value;
    static constexpr const auto& set_error = my::execution::set_error;
    static constexpr const auto& set_stopped = my::execution::set_stopped;
    static constexpr const auto& get_env = my::execution::get_env;
    static constexpr const auto& get_stop_token = my::execution::get_stop_token;
    static constexpr const auto& schedule = my::execution::schedule;

    // stage 1
    static constexpr const auto& just = my::execution::just;
    static constexpr const auto& just_error = my::execution::just_error;
    static constexpr const auto& just_stopped = my::execution::just_stopped;
    // stage 2 (one-argument pipeable forms: stage 3)
    static constexpr const auto& then = my::execution::then;
    static constexpr const auto& upon_error = my::execution::upon_error;
    static constexpr const auto& upon_stopped = my::execution::upon_stopped;
    // stage 4
    using run_loop = my::execution::run_loop;
    static constexpr const auto& sync_wait = my::execution::sync_wait;
    // stage 5
    static constexpr const auto& let_value = my::execution::let_value;
    // stage 7
    static constexpr const auto& when_all = my::execution::when_all;
    // stage 8
    using static_thread_pool = my::execution::static_thread_pool;
    static constexpr const auto& starts_on = my::execution::starts_on;
    static constexpr const auto& continues_on = my::execution::continues_on;
    // stage 9
    static constexpr const auto& as_awaitable = my::execution::as_awaitable;
    using operation_stopped = my::execution::operation_stopped;

    // stage 3: the concepts, as variable templates (concepts cannot be members)
    template <class S>
    static constexpr bool is_sender = my::execution::sender<S>;
    template <class R>
    static constexpr bool is_receiver = my::execution::receiver<R>;
    template <class O>
    static constexpr bool is_operation_state = my::execution::operation_state<O>;
    template <class S, class R>
    static constexpr bool is_sender_to = my::execution::sender_to<S, R>;

    template <class S, class R>
    using connect_result_t = decltype(my::execution::connect(std::declval<S>(), std::declval<R>()));
};

}  // namespace cppatlas
