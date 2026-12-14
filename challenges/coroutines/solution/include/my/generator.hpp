// my/generator.hpp - reference solution, stages 1-3.
//
// A lazy, move-only, single-pass generator<T> with the shape of C++23's
// std::generator<T> (one template argument, reference type T&&).
#pragma once

#include <coroutine>
#include <cstddef>
#include <exception>
#include <iterator>
#include <memory>
#include <type_traits>
#include <utility>

namespace my {

template <class T>
class generator {
    static_assert(!std::is_reference_v<T>, "this challenge's generator<T> takes a non-reference T");

public:
    using value_type = std::remove_cv_t<T>;
    using reference = T&&;

    class promise_type {
    public:
        generator get_return_object() noexcept { return generator{handle::from_promise(*this)}; }

        // Stage 1: lazy. Nothing in the body runs until begin().
        std::suspend_always initial_suspend() const noexcept { return {}; }
        // Suspend at the end, so the generator (not the coroutine) frees the frame.
        std::suspend_always final_suspend() const noexcept { return {}; }

        // Stage 2: an rvalue lives in the coroutine frame until the next resume,
        // so pointing at it costs nothing.
        std::suspend_always yield_value(T&& value) noexcept {
            current_ = std::addressof(value);
            return {};
        }

        // An lvalue may be modified by the body after the next resume; std::generator
        // copies it into the awaiter (which lives in the frame across the suspension).
        auto yield_value(const T& value) requires std::is_copy_constructible_v<T> {
            struct copy_awaiter {
                value_type copy;
                promise_type* self;
                bool await_ready() const noexcept { return false; }
                void await_suspend(std::coroutine_handle<>) noexcept { self->current_ = std::addressof(copy); }
                void await_resume() const noexcept {}
            };
            return copy_awaiter{value_type(value), this};
        }

        void return_void() const noexcept {}

        // Stage 3: remember the exception; begin() / operator++ rethrow it.
        void unhandled_exception() noexcept { exception_ = std::current_exception(); }

        // A generator cannot co_await (std::generator forbids it too).
        template <class U>
        std::suspend_never await_transform(U&&) = delete;

        void rethrow_if_failed() {
            if (exception_) std::rethrow_exception(std::exchange(exception_, nullptr));
        }

        T& current() const noexcept { return *current_; }

    private:
        T* current_ = nullptr;
        std::exception_ptr exception_;
    };

    using handle = std::coroutine_handle<promise_type>;

    class iterator {
    public:
        using value_type = generator::value_type;
        using difference_type = std::ptrdiff_t;

        iterator(iterator&& other) noexcept : h_(std::exchange(other.h_, {})) {}
        iterator& operator=(iterator&& other) noexcept {
            h_ = std::exchange(other.h_, {});
            return *this;
        }

        reference operator*() const noexcept { return static_cast<reference>(h_.promise().current()); }

        iterator& operator++() {
            h_.resume();
            h_.promise().rethrow_if_failed();
            return *this;
        }
        void operator++(int) { ++*this; }

        friend bool operator==(const iterator& it, std::default_sentinel_t) noexcept { return it.h_.done(); }

    private:
        friend generator;
        explicit iterator(handle h) noexcept : h_(h) {}
        handle h_;
    };

    generator(generator&& other) noexcept : h_(std::exchange(other.h_, {})) {}

    generator& operator=(generator&& other) noexcept {
        if (this != &other) {
            if (h_) h_.destroy();
            h_ = std::exchange(other.h_, {});
        }
        return *this;
    }

    ~generator() {
        if (h_) h_.destroy();
    }

    // Runs the body up to the first co_yield (or to the end).
    iterator begin() {
        h_.resume();
        h_.promise().rethrow_if_failed();
        return iterator{h_};
    }

    std::default_sentinel_t end() const noexcept { return {}; }

    void swap(generator& other) noexcept { std::swap(h_, other.h_); }
    friend void swap(generator& a, generator& b) noexcept { a.swap(b); }

private:
    explicit generator(handle h) noexcept : h_(h) {}
    handle h_;
};

}  // namespace my
