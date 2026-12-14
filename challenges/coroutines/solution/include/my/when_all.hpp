// my/when_all.hpp - reference solution, stage 8.
//
// when_all(tasks...) starts every child, in argument order, before waiting for
// any of them, and resumes the awaiting coroutine exactly once, after the last
// child has finished (on whichever thread finished it). Results come back in
// argument order. If children throw, every child still runs to completion and
// the first exception captured is rethrown.
#pragma once

#include <atomic>
#include <coroutine>
#include <cstddef>
#include <exception>
#include <memory>
#include <mutex>
#include <optional>
#include <tuple>
#include <type_traits>
#include <utility>
#include <vector>

#include "task.hpp"

namespace my {

namespace detail {

// Shared by the when_all frame and its children. The counter starts at N + 1:
// one per child plus one for the parent, so children that finish while the
// parent is still starting the others cannot resume it too early.
struct when_all_state {
    explicit when_all_state(std::size_t children) noexcept : count(children + 1) {}

    std::atomic<std::size_t> count;
    std::coroutine_handle<> parent;
    std::mutex error_mutex;
    std::exception_ptr first_error;

    void record_error(std::exception_ptr e) noexcept {
        std::lock_guard lock(error_mutex);
        if (!first_error) first_error = std::move(e);
    }

    // True if this was the last arrival.
    bool arrive() noexcept { return count.fetch_sub(1, std::memory_order_acq_rel) == 1; }
};

class when_all_child {
public:
    struct promise_type {
        when_all_state* state = nullptr;

        when_all_child get_return_object() noexcept {
            return when_all_child{std::coroutine_handle<promise_type>::from_promise(*this)};
        }
        std::suspend_always initial_suspend() const noexcept { return {}; }

        struct final_awaiter {
            bool await_ready() const noexcept { return false; }
            std::coroutine_handle<> await_suspend(std::coroutine_handle<promise_type> h) const noexcept {
                when_all_state* s = h.promise().state;
                if (s->arrive()) return s->parent;
                return std::noop_coroutine();
            }
            void await_resume() const noexcept {}
        };
        final_awaiter final_suspend() const noexcept { return {}; }
        void return_void() const noexcept {}
        void unhandled_exception() noexcept { state->record_error(std::current_exception()); }
    };

    when_all_child(when_all_child&& o) noexcept : h_(std::exchange(o.h_, {})) {}
    ~when_all_child() {
        if (h_) h_.destroy();
    }

    void start(when_all_state& s) {
        h_.promise().state = &s;
        h_.resume();
    }

private:
    explicit when_all_child(std::coroutine_handle<promise_type> h) noexcept : h_(h) {}
    std::coroutine_handle<promise_type> h_;
};

template <class T, class Slot>
when_all_child make_when_all_child(task<T> t, Slot& slot) {
    if constexpr (std::is_void_v<T>) {
        co_await std::move(t);
        (void)slot;
    } else {
        slot.emplace(co_await std::move(t));
    }
}

// Starts every child, then suspends unless they all finished already.
template <class Children>
struct when_all_awaiter {
    when_all_state& state;
    Children& children;

    bool await_ready() const noexcept { return false; }
    bool await_suspend(std::coroutine_handle<> parent) {
        state.parent = parent;
        for (auto& c : children) c.start(state);
        // Our own arrival: if it is the last one, every child finished
        // synchronously and we simply continue (return false = do not suspend).
        return !state.arrive();
    }
    void await_resume() const noexcept {}
};

}  // namespace detail

template <class... Ts>
    requires((!std::is_void_v<Ts> && !std::is_reference_v<Ts>) && ...)
task<std::tuple<Ts...>> when_all(task<Ts>... tasks) {
    std::tuple<std::optional<Ts>...> slots;
    detail::when_all_state state(sizeof...(Ts));
    std::vector<detail::when_all_child> children;
    children.reserve(sizeof...(Ts));
    [&]<std::size_t... I>(std::index_sequence<I...>) {
        (children.push_back(detail::make_when_all_child(std::move(tasks), std::get<I>(slots))), ...);
    }(std::index_sequence_for<Ts...>{});

    co_await detail::when_all_awaiter<std::vector<detail::when_all_child>>{state, children};

    if (state.first_error) std::rethrow_exception(state.first_error);
    co_return std::apply([](std::optional<Ts>&... s) { return std::tuple<Ts...>(std::move(*s)...); }, slots);
}

inline task<void> when_all(std::vector<task<void>> tasks) {
    detail::when_all_state state(tasks.size());
    std::vector<detail::when_all_child> children;
    children.reserve(tasks.size());
    char unused = 0;
    for (auto& t : tasks) children.push_back(detail::make_when_all_child(std::move(t), unused));

    co_await detail::when_all_awaiter<std::vector<detail::when_all_child>>{state, children};

    if (state.first_error) std::rethrow_exception(state.first_error);
}

}  // namespace my
