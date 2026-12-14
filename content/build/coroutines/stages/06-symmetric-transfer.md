## Your task

Make a loop of a million `co_await`s of tasks that finish at once run in constant stack space, in `include/my/task.hpp`:

```cpp
my::task<int> one() { co_return 1; }

my::task<long> sum() {
    long s = 0;
    for (int i = 0; i < 1'000'000; ++i) s += co_await one();
    co_return s;
}
```

With the stage 5 design this overflows the stack. Each `co_await one()` calls `one`'s `resume()` from the awaiter, and when `one` finishes, its final awaiter calls `continuation.resume()`, which runs the next iteration of the loop **inside** those two calls. The stack grows by two frames' worth of `resume()` per iteration and never shrinks until the loop ends.

The fix is **symmetric transfer**: `await_suspend` may return a `std::coroutine_handle<>`, and the compiler then resumes that coroutine *instead of returning*, as a tail call. No frame of the current `resume()` stays on the stack.

- The task's awaiter: `await_suspend` stores the continuation and **returns** the task's handle instead of calling `resume()` on it.
- The final awaiter: `await_suspend` **returns** the continuation instead of calling `resume()` on it.
- A task that is resumed with no awaiter (the outermost one, started by `resume()` directly) must still be able to finish: make the continuation default to `std::noop_coroutine()`, a handle whose resumption does nothing and returns.

## What the tests check

- The tests first measure, over 2000 iterations, how far the stack spreads between the outermost and the innermost coroutine frame. Symmetric transfer keeps it at a few hundred bytes; nested `resume()` calls grow it by hundreds of bytes per iteration. Over 64 KB fails with the numbers and an explanation, before the big loop can crash.
- A million `co_await`s in a loop complete and produce the right sum; so does a `task<void>` loop of 300 000.
- Deep recursion: a chain of 100 000 nested tasks, each awaiting the next, finishes and unwinds correctly.
- The order of events is the same as with stage 5's design: symmetric transfer changes the stack, not the semantics.

## Hints

- Both changes are one line each: `return h_;` instead of `h_.resume();`, and `return self.promise().continuation_;` instead of `...continuation_.resume();`. Change the return types of both `await_suspend`s to `std::coroutine_handle<>`.
- `continuation_ = std::noop_coroutine();` as the member initializer makes the final awaiter unconditional.
- If the deep-recursion test fails but the loop passes, look at destruction: 100 000 nested frames are destroyed from the outside in, which is a plain recursive call chain of destructors. That one is fine; what is not fine is any `resume()` left in a destructor or a final awaiter.

## Gotchas

- **Returning `bool` is not enough.** `await_suspend` returning `false` resumes the awaiting coroutine without growing the stack, but only if the task finished synchronously *inside* `await_suspend`, which needs a `resume()` call there. It also forces an atomic handshake when the task can finish on another thread. Returning the handle covers every case.
- **The "after" of `await_suspend` is not yours.** Once `await_suspend` returns a handle, that coroutine may run to completion, and the task frame may be resumed or even destroyed, before control would have come back. Do not touch the awaiter or the promise after deciding what to return.
- **It is a real tail call only if the compiler makes it one.** The standard says the transfer happens "as if" by a tail call, and Clang always emits one. GCC emits one when sibling-call optimization is on, which `-O0` disables; the challenge's build adds `-foptimize-sibling-calls` for GCC (and `-fno-sanitize-address-use-after-scope` under ASan, which would also block it). If you build the tests yourself with other flags, a correct implementation can still overflow on GCC at `-O0`.
- `std::noop_coroutine()` returns a handle that is never `done()` and never needs `destroy()`.

## Now read the real one

- Lewis Baker, [C++ Coroutines: Understanding Symmetric Transfer](https://lewissbaker.github.io/2020/05/11/understanding_symmetric_transfer): the problem of this stage, the stack traces, and the fix, by the author of the proposal.
- cppcoro: [`include/cppcoro/task.hpp`](https://github.com/lewissbaker/cppcoro/blob/master/include/cppcoro/task.hpp). The `CPPCORO_COMPILER_SUPPORTS_SYMMETRIC_TRANSFER` branches: `final_awaitable::await_suspend` returns `coro.promise().m_continuation`.
- Proposal: [P0913R1, Add symmetric coroutine control transfer](https://wg21.link/p0913r1).

Standard: [expr.await]/5 (`await_suspend` returning a `coroutine_handle`), [coroutine.handle.noop]. cppreference: [`std::noop_coroutine`](https://en.cppreference.com/w/cpp/coroutine/noop_coroutine).
