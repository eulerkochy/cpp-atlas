## Your task

Finish `my::generator<T>` in `include/my/generator.hpp`: ownership transfer, exceptions, and generators that are thrown away half-way.

```cpp
generator& operator=(generator&& other) noexcept;   // destroy the frame you own, take other's
void unhandled_exception();                          // in promise_type: remember the exception
```

- **Move assignment** replaces the starter's `= delete`. Destroy the frame you currently own (if any), then take `other`'s handle and leave `other` empty. With it, `std::ranges::swap` works on generators, and generators can live in a `std::vector`.
- **Exceptions.** When the body throws, the compiler catches the exception and calls `promise.unhandled_exception()`, then goes to the final suspend point. Store `std::current_exception()` in the promise. After `begin()` or `operator++` resumes the body, check for a stored exception and rethrow it, so it comes out of the expression that asked for the next value.
- **Abandonment.** A consumer may stop iterating at any time (`break`, an exception, or simply dropping the generator). Destroying the generator then destroys a frame that is suspended at a `co_yield`. `destroy()` runs the destructors of everything alive in the frame at that point: locals, parameters, the `co_yield` operand. Make sure your destructor does that, and nothing more.

## What the tests check

- Abandoning a generator half-way destroys the locals of the suspended body (they are instrumented `Tracked` objects), exactly once, and frees the frame.
- A generator that ran to its end has already destroyed its locals before the consumer sees `it == end()`; destroying the generator then frees the frame.
- An exception thrown before the first `co_yield` comes out of `begin()`.
- An exception thrown after some values comes out of `operator++`, and afterwards the iteration is over: `it == end()`.
- Move assignment destroys the frame it replaces (its locals die during the assignment) and takes over the other one; assigning into a moved-from generator works.
- `std::ranges::swap(a, b)` exchanges the frames.
- A `std::vector` of generators survives reallocation and destroys every frame once.

These tests pass against `std::generator<T>` too.

## Hints

- Move assignment can be the classic pair: `if (this != &other) { if (h_) h_.destroy(); h_ = std::exchange(other.h_, {}); } return *this;`. Or move-construct a temporary and swap the handles.
- A small helper in the iterator keeps both resume sites identical:

  ```cpp
  void advance() {
      h_.resume();
      if (h_.promise().exception_) std::rethrow_exception(std::exchange(h_.promise().exception_, {}));
  }
  ```

- After `unhandled_exception` returns, the coroutine is at its final suspend point: `done()` is true. That is why the iteration ends by itself after the exception.

## Gotchas

- **Do not rethrow inside `unhandled_exception`** for a generator. It would propagate out of `resume()` before `final_suspend`, leaving the coroutine suspended nowhere in particular; `std::generator` stores and rethrows from the iterator instead.
- **Do not swallow the exception** (the starter does). A consumer that sees a short sequence and no error has no way to tell that the producer failed.
- **Move assignment that forgets the old frame leaks it**, including everything alive in it. The tester reports the leaked bytes and the still-alive `Tracked` locals.
- **Destroy only a suspended coroutine.** Calling `destroy()` on a coroutine that is running (for example from inside its own body) is undefined behavior. A generator is only destroyed by its consumer, while the body is suspended, so this cannot happen here, but it will matter for tasks.
- `operator=` should be `noexcept`; it only destroys a frame and moves a pointer, and `std::vector` relocates by move only when the move is `noexcept`.

## Now read the real one

- libstdc++: [`include/std/generator`](https://github.com/gcc-mirror/gcc/blob/master/libstdc%2B%2B-v3/include/std/generator). `unhandled_exception` stores the exception (`_M_except`) for the outermost generator; `_Iterator::operator++` calls `_M_next()`, which resumes and rethrows. `generator::operator=` is `swap`-based.
- MSVC STL: [`stl/inc/generator`](https://github.com/microsoft/STL/blob/main/stl/inc/generator). Compare how it handles exceptions with nested (`ranges::elements_of`) generators, which this challenge leaves out.

Standard: [coro.generator.class] (move assignment), [coro.generator.promise] (`unhandled_exception`), [dcl.fct.def.coroutine]/12-13 (what `destroy()` destroys). cppreference: [`std::generator::operator=`](https://en.cppreference.com/w/cpp/coroutine/generator/operator%3D), [`std::exception_ptr`](https://en.cppreference.com/w/cpp/error/exception_ptr).
