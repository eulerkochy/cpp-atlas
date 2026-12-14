## Your task

Make `co_yield` hand values to a consumer that iterates with range-for, in `include/my/generator.hpp`:

```cpp
my::generator<int> count_to(int n) {
    for (int i = 1; i <= n; ++i) co_yield i;
}

for (int x : count_to(3)) std::print("{} ", x);   // 1 2 3
```

`my::generator<T>` has the interface of C++23's `std::generator<T>` for a non-reference `T`:

```cpp
// in promise_type
std::suspend_always yield_value(T&& value) noexcept;     // co_yield of an rvalue
auto yield_value(const T& value);                        // co_yield of an lvalue (see below)

// in generator
iterator begin();                                        // resumes the body to the first co_yield
std::default_sentinel_t end() const noexcept;

// in generator::iterator (a move-only input iterator)
using value_type = T;
using difference_type = std::ptrdiff_t;
T&& operator*() const;                                   // the value of the current co_yield
iterator& operator++();                                  // resumes the body to the next co_yield
void operator++(int);
friend bool operator==(const iterator&, std::default_sentinel_t);   // true when the body finished
```

- `co_yield expr` calls `promise.yield_value(expr)` and `co_await`s what it returns. Store **a pointer** to the yielded object in the promise and suspend. The operand of `co_yield` stays alive until the body is resumed, so the consumer can read it, and move from it, in the meantime.
- `begin()` resumes the coroutine once; `operator++` resumes it again. The iterator is at the end when the coroutine is done (`handle.done()`).
- `*it` returns the stored object as a `T&&`, so `T x = *it;` moves out of it, as with `std::generator<T>`.
- A yielded **lvalue** must not be moved from: `co_yield name;` must leave `name` intact in the body even if the consumer moves from `*it`. So `yield_value(const T&)` copies the value into a place that lives across the suspension, and the pointer points at that copy.

## What the tests check

- Range-for sees every yielded value, in order; a body that yields nothing is an empty range (`begin() == end()`).
- The body runs lazily, one `co_yield` at a time: an event trace shows the body and the consumer interleaving exactly as written. An infinite generator works, and `break` stops it.
- `co_yield` of an rvalue (`co_yield Tracked(1);`) copies nothing: the consumer sees the very object, and `Tracked t = *it;` is one move.
- `*it` is a `T&&`, and move-only types (`co_yield MoveOnly(5);`) can be yielded and moved out.
- A yielded lvalue is copied once, and moving from `*it` leaves the body's variable unchanged.
- `std::string` values, both as lvalues and rvalues.
- `std::ranges::input_range<my::generator<T>>` holds, and the generator works with views: `std::ranges::ref_view(g) | std::views::filter(...)`.
- Two generators iterated in an interleaved way do not interfere.

These tests pass against `std::generator<T>` too, so they check only what the standard specifies.

## Hints

- The promise needs a pointer member, `std::add_pointer_t<T> value_ = nullptr;` (or `T*`), that `yield_value` sets.
- For the lvalue overload, return an awaiter that holds a copy of the value and points the promise at it in `await_suspend`:

  ```cpp
  struct copy_awaiter {
      T copy;
      promise_type* p;
      bool await_ready() const noexcept { return false; }
      void await_suspend(std::coroutine_handle<>) noexcept { p->value_ = std::addressof(copy); }
      void await_resume() const noexcept {}
  };
  auto yield_value(const T& v) { return copy_awaiter{v, this}; }
  ```

  The awaiter is a temporary in the full-expression `co_yield name`, so it lives in the frame until the body resumes. Point at it in `await_suspend`, not in `yield_value`: the awaiter may be moved between the two calls.
- The iterator only needs the handle: `std::coroutine_handle<promise_type> h_;`. `operator==` with the sentinel is `h_.done()`.
- `std::ranges::input_range` needs the iterator to satisfy `std::input_iterator`: `value_type`, `difference_type`, a `const` `operator*`, both increments, and it must be movable. It does not need to be copyable, and should not be.

## Gotchas

- **Do not store the value by copy in the promise for rvalues.** It costs a move per element and requires a default constructor or `std::optional`. The `co_yield` operand already lives across the suspension: a pointer is enough. The tests count copies and moves.
- **Do not point at a yielded lvalue directly.** If `*it` hands out the body's own variable as `T&&`, a consumer that writes `auto x = *it;` empties the body's variable behind its back. `std::generator` copies lvalues for exactly this reason.
- **`end()` is not an iterator.** Return `std::default_sentinel` and compare with `done()`; there is no "one past the last value" position in a suspended function.
- **`begin()` resumes; call it once.** A second `begin()` on a generator is not supported by `std::generator` either (it is an input range). The tests never do it.
- Range adaptors take an *lvalue* generator through `ref_view`; piping an rvalue `generator | views::filter(...)` also needs move assignment, which is stage 3.

## Now read the real one

- libstdc++: [`include/std/generator`](https://github.com/gcc-mirror/gcc/blob/master/libstdc%2B%2B-v3/include/std/generator). `_Promise_erased::yield_value` stores `std::addressof(__val)` for rvalues and returns a `_Copy_awaiter` for lvalues of a non-reference type, the design this stage asks for. `_Iterator::operator*` returns `static_cast<_Ref>(*_M_coro.promise()._M_value())`.
- MSVC STL: [`stl/inc/generator`](https://github.com/microsoft/STL/blob/main/stl/inc/generator). Look for `_Element_awaiter`.
- cppcoro: [`include/cppcoro/generator.hpp`](https://github.com/lewissbaker/cppcoro/blob/master/include/cppcoro/generator.hpp), the pre-standard design: it stores a pointer and hands out a reference.

Standard: [coro.generator] (in particular [coro.generator.promise] for `yield_value`), [expr.yield]. cppreference: [`std::generator`](https://en.cppreference.com/w/cpp/coroutine/generator), [`co_yield`](https://en.cppreference.com/w/cpp/language/coroutines#co_yield).
