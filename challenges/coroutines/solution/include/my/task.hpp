// my/task.hpp - reference solution, stages 4-6.
//
// A lazy, move-only task<T>: nothing runs until it is awaited; the awaiting
// coroutine is resumed when the task finishes, by symmetric transfer, so a
// chain of synchronously completing tasks runs in constant stack space.
#pragma once

#include <coroutine>
#include <exception>
#include <memory>
#include <optional>
#include <type_traits>
#include <utility>

namespace my {

template <class T = void>
class task;

namespace detail {

class task_promise_base {
public:
    // Stage 4: lazy.
    std::suspend_always initial_suspend() const noexcept { return {}; }

    // Stage 6: hand control straight to whoever awaited us (symmetric transfer).
    struct final_awaiter {
        bool await_ready() const noexcept { return false; }
        template <class Promise>
        std::coroutine_handle<> await_suspend(std::coroutine_handle<Promise> h) const noexcept {
            return h.promise().continuation_;
        }
        void await_resume() const noexcept {}
    };
    final_awaiter final_suspend() const noexcept { return {}; }

    // Stage 5: capture, rethrow in the awaiter's await_resume.
    void unhandled_exception() noexcept { exception_ = std::current_exception(); }

    void set_continuation(std::coroutine_handle<> c) noexcept { continuation_ = c; }

protected:
    void rethrow_if_failed() const {
        if (exception_) std::rethrow_exception(exception_);
    }

private:
    // A task finishing without an awaiter (never happens through co_await) would
    // transfer to noop_coroutine(), which simply returns to the resumer.
    std::coroutine_handle<> continuation_ = std::noop_coroutine();
    std::exception_ptr exception_;
};

template <class T>
class task_promise final : public task_promise_base {
public:
    task<T> get_return_object() noexcept;

    template <class U = T>
        requires std::convertible_to<U&&, T>
    void return_value(U&& value) noexcept(std::is_nothrow_constructible_v<T, U&&>) {
        value_.emplace(std::forward<U>(value));
    }

    // No default construction of T anywhere: std::optional holds raw storage.
    T result() && {
        rethrow_if_failed();
        return std::move(*value_);
    }

private:
    std::optional<T> value_;
};

template <class T>
class task_promise<T&> final : public task_promise_base {
public:
    task<T&> get_return_object() noexcept;
    void return_value(T& value) noexcept { value_ = std::addressof(value); }
    T& result() && {
        rethrow_if_failed();
        return *value_;
    }

private:
    T* value_ = nullptr;
};

template <>
class task_promise<void> final : public task_promise_base {
public:
    task<void> get_return_object() noexcept;
    void return_void() const noexcept {}
    void result() && { rethrow_if_failed(); }
};

}  // namespace detail

template <class T>
class [[nodiscard]] task {
public:
    using promise_type = detail::task_promise<T>;
    using handle = std::coroutine_handle<promise_type>;

    task(task&& other) noexcept : h_(std::exchange(other.h_, {})) {}
    task& operator=(task&& other) noexcept {
        if (this != &other) {
            if (h_) h_.destroy();
            h_ = std::exchange(other.h_, {});
        }
        return *this;
    }
    ~task() {
        if (h_) h_.destroy();
    }

    struct awaiter {
        handle h;
        bool await_ready() const noexcept { return false; }
        // Stage 6: start the child by returning its handle instead of calling
        // h.resume() from in here (which would nest one native frame per await).
        std::coroutine_handle<> await_suspend(std::coroutine_handle<> awaiting) const noexcept {
            h.promise().set_continuation(awaiting);
            return h;
        }
        decltype(auto) await_resume() const { return std::move(h.promise()).result(); }
    };

    awaiter operator co_await() && noexcept { return awaiter{h_}; }

private:
    friend promise_type;
    explicit task(handle h) noexcept : h_(h) {}
    handle h_;
};

namespace detail {
template <class T>
task<T> task_promise<T>::get_return_object() noexcept {
    return task<T>{std::coroutine_handle<task_promise>::from_promise(*this)};
}
template <class T>
task<T&> task_promise<T&>::get_return_object() noexcept {
    return task<T&>{std::coroutine_handle<task_promise>::from_promise(*this)};
}
inline task<void> task_promise<void>::get_return_object() noexcept {
    return task<void>{std::coroutine_handle<task_promise>::from_promise(*this)};
}
}  // namespace detail

}  // namespace my
