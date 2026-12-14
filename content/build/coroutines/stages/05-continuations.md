## Your task

Make tasks that **suspend** work, in `include/my/task.hpp`. Until now every awaited task ran to its end inside `await_suspend`. Real tasks wait for something (an event, I/O, another thread) and finish later, from somewhere else. When that happens, whoever awaited the task must be resumed.

```cpp
my::task<int> inner(event& ev) { co_await ev; co_return 7; }     // suspends
my::task<int> outer(event& ev) { int x = co_await inner(ev); co_return x + 1; }

// ... later, from somewhere else:
ev.set();   // resumes inner, which finishes, which resumes outer
```

- **Remember the continuation.** In the awaiter's `await_suspend(std::coroutine_handle<> awaiting)`, store `awaiting` in the task's promise before starting the task.
- **Resume it at the end.** Replace `final_suspend`'s `suspend_always` with an awaiter whose `await_suspend` resumes the stored continuation. The task's frame stays alive (it is suspended at its final point) so the continuation can read the result; the `task` object still frees it.
- **Exceptions.** When the body throws, `unhandled_exception()` stores `std::current_exception()` in the promise; `await_resume` rethrows it, so the exception comes out of the `co_await` in the awaiting coroutine, where it can be caught.

## What the tests check

The tests suspend tasks on a `manual_event` that the test resumes by hand, so every step is deterministic.

- A task that suspends resumes its awaiting coroutine when it finishes, and the awaiter gets the result.
- A chain of tasks where the innermost one suspends: when it is resumed, everything resumes in order and the outermost awaiter finishes.
- A task can suspend several times, and so can its awaiter.
- An exception thrown by a task is rethrown by the `co_await` and can be caught there; with no exception there is no catch.
- An exception thrown after a suspension reaches the awaiter when the task is resumed; an uncaught exception travels through several tasks; `task<void>` propagates exceptions too.
- Destroying a suspended chain of tasks (the outermost `task` object is dropped while the innermost waits on the event) destroys every frame and every local, from the inside out, and the event sees its waiter abandoned.
- The awaiting coroutine is resumed exactly once.

## Hints

- The continuation lives in the promise: `std::coroutine_handle<> continuation_;`.
- The final awaiter gets the task's own handle as the argument of `await_suspend`, so it can reach the promise:

  ```cpp
  struct final_awaiter {
      bool await_ready() const noexcept { return false; }
      template <class P>
      void await_suspend(std::coroutine_handle<P> self) noexcept { self.promise().continuation_.resume(); }
      void await_resume() const noexcept {}
  };
  ```

  That version works for this stage. Stage 6 shows why it is not good enough and replaces it with a one-line change.
- In the task's awaiter, `await_suspend` now stores the continuation and starts the task: `h_.promise().continuation_ = awaiting; h_.resume();`.
- Destroying a suspended chain works without extra code if each `task` destroys the frame it owns: the outer frame is destroyed, which destroys the `task` object it holds as a temporary or local, which destroys the inner frame. Check that nothing in your code resumes anything during `destroy()`.

## Gotchas

- **`final_suspend` and its awaiter must be `noexcept`.** An exception there has nowhere to go; the compiler requires the `noexcept`.
- **Do not resume the continuation from `return_value` or from `unhandled_exception`.** The body has not finished yet; the frame's locals are still alive and the result may not be complete. The final suspend point is the first moment the task is really done.
- **Do not destroy the task's frame in the final awaiter.** The continuation still has to read the result from the promise, and the `task` object still owns the frame and will destroy it. Two owners, two destroys.
- **A continuation is resumed exactly once.** If `await_suspend` both resumes the task synchronously and something else resumes the continuation later, the awaiting coroutine runs twice. The tests count it.
- **`await_ready` returning true** (for a task that has already finished) is an optimization the tests do not need. A lazy task is never finished before it is awaited.

## Now read the real one

- cppcoro: [`include/cppcoro/task.hpp`](https://github.com/lewissbaker/cppcoro/blob/master/include/cppcoro/task.hpp). `task_promise_base::final_awaitable` and `m_continuation`. Note the `#if CPPCORO_COMPILER_SUPPORTS_SYMMETRIC_TRANSFER` branch: the `#else` branch is a racy atomic dance for compilers without it, which is exactly what stage 6 avoids.
- stdexec: [`include/exec/task.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/exec/task.hpp). A task for the senders/receivers world, with the same continuation idea.

Standard: [expr.await] (`await_suspend` returning `void`, `bool` or a handle), [dcl.fct.def.coroutine] (the final suspend point and `unhandled_exception`). cppreference: [Coroutines: execution](https://en.cppreference.com/w/cpp/language/coroutines#Execution), [`std::rethrow_exception`](https://en.cppreference.com/w/cpp/error/rethrow_exception).
