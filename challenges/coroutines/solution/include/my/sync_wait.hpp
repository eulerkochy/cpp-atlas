// my/sync_wait.hpp - reference solution, stage 7.
//
// sync_wait(task) starts the task on the calling thread and blocks until it
// has finished, wherever it finishes. The task may hop to another thread; the
// driver coroutine's final awaiter wakes the waiting thread, and the waiting
// thread (not the other one) destroys the driver frame afterwards.
#pragma once

#include <condition_variable>
#include <coroutine>
#include <exception>
#include <memory>
#include <mutex>
#include <optional>
#include <type_traits>
#include <utility>

#include "task.hpp"

namespace my {

namespace detail {

// Lives on sync_wait's stack, NOT in a coroutine frame, so the thread that
// signals never touches memory the waiting thread is about to free.
template <class T>
struct sync_wait_state {
    std::mutex m;
    std::condition_variable cv;
    bool done = false;
    std::exception_ptr exception;
    std::conditional_t<std::is_void_v<T>, char,
                       std::conditional_t<std::is_reference_v<T>, std::remove_reference_t<T>*, std::optional<T>>>
        value{};
};

template <class T>
class sync_wait_driver {
public:
    struct promise_type {
        sync_wait_state<T>* state = nullptr;

        sync_wait_driver get_return_object() noexcept {
            return sync_wait_driver{std::coroutine_handle<promise_type>::from_promise(*this)};
        }
        std::suspend_always initial_suspend() const noexcept { return {}; }

        struct final_awaiter {
            bool await_ready() const noexcept { return false; }
            void await_suspend(std::coroutine_handle<promise_type> h) const noexcept {
                sync_wait_state<T>* s = h.promise().state;
                // Notify under the lock: the waiter cannot observe `done` and destroy
                // the state until we have released the mutex.
                std::lock_guard lock(s->m);
                s->done = true;
                s->cv.notify_one();
            }
            void await_resume() const noexcept {}
        };
        final_awaiter final_suspend() const noexcept { return {}; }
        void return_void() const noexcept {}
        void unhandled_exception() noexcept { state->exception = std::current_exception(); }
    };

    explicit sync_wait_driver(std::coroutine_handle<promise_type> h) noexcept : h_(h) {}
    sync_wait_driver(sync_wait_driver&& o) noexcept : h_(std::exchange(o.h_, {})) {}
    ~sync_wait_driver() {
        if (h_) h_.destroy();
    }

    void start(sync_wait_state<T>& s) {
        h_.promise().state = &s;
        h_.resume();
    }

private:
    std::coroutine_handle<promise_type> h_;
};

template <class T>
sync_wait_driver<T> make_sync_wait_driver(task<T> t, sync_wait_state<T>& s) {
    if constexpr (std::is_void_v<T>) {
        co_await std::move(t);
    } else if constexpr (std::is_reference_v<T>) {
        s.value = std::addressof(co_await std::move(t));
    } else {
        s.value.emplace(co_await std::move(t));
    }
}

}  // namespace detail

template <class T>
T sync_wait(task<T> t) {
    detail::sync_wait_state<T> state;
    {
        auto driver = detail::make_sync_wait_driver<T>(std::move(t), state);
        driver.start(state);
        std::unique_lock lock(state.m);
        state.cv.wait(lock, [&] { return state.done; });
    }  // driver (and with it the task frame) is destroyed here, on this thread
    if (state.exception) std::rethrow_exception(state.exception);
    if constexpr (std::is_void_v<T>) {
        return;
    } else if constexpr (std::is_reference_v<T>) {
        return *state.value;
    } else {
        return std::move(*state.value);
    }
}

}  // namespace my
