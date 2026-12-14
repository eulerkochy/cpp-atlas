// tests/support/sender_task.hpp - a minimal coroutine type for the stage 9 tests.
//
//   template <class ex> static void run() {
//       auto t = []() -> test::sender_task<ex, int> { co_return co_await ex::just(41) + 1; }();
//       t.start();               // runs until the first suspension (or the end)
//       t.wait();                // spins until the coroutine has finished (on any thread)
//       CHECK(t.result() == 42); // rethrows an exception that escaped the coroutine
//   }
//
// Every `co_await s` in the body goes through Api::as_awaitable(s) (the
// learner's my::execution::as_awaitable), via await_transform. The coroutine
// starts suspended; when it finishes it suspends at final_suspend and flags
// `done`, so the owner can destroy the frame safely from any thread.
#pragma once

#include <atomic>
#include <cstdint>
#include <coroutine>
#include <exception>
#include <optional>
#include <thread>
#include <type_traits>
#include <utility>

namespace cppatlas::test {

namespace detail {

template <class T>
struct task_result {
    std::optional<T> value;
    template <class U>
    void return_value(U&& u) {
        value.emplace(static_cast<U&&>(u));
    }
};
template <>
struct task_result<void> {
    void return_void() noexcept {}
};

}  // namespace detail

template <class Api, class T>
class [[nodiscard]] sender_task {
public:
    struct promise_type : detail::task_result<T> {
        std::exception_ptr error;
        std::atomic<bool> done{false};

        sender_task get_return_object() noexcept {
            return sender_task(std::coroutine_handle<promise_type>::from_promise(*this));
        }
        std::suspend_always initial_suspend() noexcept { return {}; }
        auto final_suspend() noexcept {
            struct final_awaiter {
                bool await_ready() noexcept { return false; }
                void await_suspend(std::coroutine_handle<promise_type> h) noexcept {
                    // The frame is suspended now; the owner may destroy it as soon as it sees this.
                    h.promise().done.store(true, std::memory_order_release);
                }
                void await_resume() noexcept {}
            };
            return final_awaiter{};
        }
        void unhandled_exception() noexcept { error = std::current_exception(); }

        template <class S>
        decltype(auto) await_transform(S&& s) {
            return Api::as_awaitable(static_cast<S&&>(s));
        }
    };

    sender_task(sender_task&& o) noexcept : h_(std::exchange(o.h_, {})), started_(o.started_) {}
    sender_task& operator=(sender_task&&) = delete;
    ~sender_task() {
        if (h_) {
            if (started_) wait();
            h_.destroy();
        }
    }

    void start() {
        started_ = true;
        h_.resume();
    }
    bool done() const noexcept { return h_.promise().done.load(std::memory_order_acquire); }
    void wait() const noexcept {
        while (!done()) std::this_thread::yield();
    }

    T result() {
        wait();
        if (h_.promise().error) std::rethrow_exception(h_.promise().error);
        if constexpr (!std::is_void_v<T>) return std::move(*h_.promise().value);
    }

private:
    explicit sender_task(std::coroutine_handle<promise_type> h) noexcept : h_(h) {}
    std::coroutine_handle<promise_type> h_;
    bool started_ = false;
};

// An approximation of the current stack depth: the address of a local in a
// function that is not inlined. Deeper calls give smaller addresses (on every
// platform these tests run on).
[[gnu::noinline]] inline std::uintptr_t stack_marker() noexcept {
    return reinterpret_cast<std::uintptr_t>(__builtin_frame_address(0));
}

}  // namespace cppatlas::test
