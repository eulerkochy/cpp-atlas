## Your task

Write `my::task<T>` in `include/my/task.hpp`: a lazy, move-only coroutine type that another coroutine `co_await`s to get its result.

```cpp
my::task<int> answer() { co_return 42; }
my::task<int> twice() { co_return 2 * co_await answer(); }
my::task<> log(std::string s) { std::puts(s.c_str()); co_return; }
```

The starter is an empty class. Start from the shape of your generator: a `promise_type`, a `coroutine_handle` member, move-only ownership of the frame, `initial_suspend` returning `std::suspend_always`, `final_suspend` returning `std::suspend_always` for now.

The new parts:

- **`co_return value;`** calls `promise.return_value(value)`. Store the result in the promise. `T` may be move-only and may have no default constructor, so use `std::optional<T>`, and construct it from a forwarding argument.
- **`co_await t`** needs an awaiter. Give `task` a member `operator co_await() &&` (only an rvalue task can be awaited: `co_await answer()` or `co_await std::move(t)`) that returns an object with three members:

  ```cpp
  bool await_ready() const noexcept;                      // false: the task has not run yet
  /* see below */ await_suspend(std::coroutine_handle<> awaiting);
  T await_resume();                                       // move the result out of the promise
  ```

  In this stage every awaited task finishes without suspending, so `await_suspend` can simply run the task to its end: `h_.resume(); return false;` (returning `false` means "do not suspend the awaiting coroutine after all"). Stage 5 replaces this.
- **`task<void>`** has `return_void()` instead of `return_value`. A promise may not have both, so you need a specialization or a shared base class. `my::task<>` means `my::task<void>`.
- **`task<T&>`** returns a reference to an existing object: store a `T*` in the promise, return `*ptr` from `await_resume`.

## What the tests check

- Calling a task function does not run its body, and a task that is never awaited destroys its frame, with the parameters in it.
- `co_await` on a task runs it and produces its `co_return` value; `task<void>` runs its body.
- Tasks can await tasks, three levels deep.
- The result is moved out of the task, never copied (counted with instrumented types), also through two levels of tasks.
- Move-only results, and result types without a default constructor (`co_return MoveOnly(1);`).
- `std::string` results.
- `task<int&>` produces a reference to the very object that was `co_return`ed.
- A task's locals are destroyed when it finishes.

Before any test body compiles, a preflight checks the pieces above one by one (promise members, `task<void>`, move-only, awaitable for `int`, `void`, `int&` and a move-only type) and prints one bullet per missing piece.

## Hints

- One way to share code between `task<T>`, `task<T&>` and `task<void>`: a `promise_base` with `initial_suspend`, `final_suspend`, `unhandled_exception` and the exception pointer, and three small promise classes on top that differ in how they store and hand out the result.
- `return_value` for `task<T>` can be a template taking `U&&` with a constraint `std::constructible_from<T, U>`, which then does `result_.emplace(std::forward<U>(value))`. `co_return x;` of a local `x` is an implicit move in C++23.
- `await_resume` for `task<T>` returns `T` by value: `return std::move(*promise.result_);`. Returning `T&&` would hand out a reference into a frame that may be destroyed before the caller uses it.
- `get_return_object` is the only place that can create a handle from the promise: `std::coroutine_handle<promise_type>::from_promise(*this)`.

## Gotchas

- **Lazy, not eager.** If `initial_suspend` returns `suspend_never`, the task runs as soon as it is called, before anyone awaits it. Then a task that suspends has nobody to resume when it finishes. Lazy start is what makes stages 5 and 6 possible.
- **`final_suspend` must suspend** (for now, `suspend_always`). If the frame destroyed itself at the end, the result stored in the promise would be gone before `await_resume` reads it.
- **The awaiter must not outlive the task.** `co_await answer()` creates the task as a temporary that lives until the end of the full-expression; the awaiter keeps only the handle. That is fine. Do not store the awaiter's handle anywhere that survives the `co_await`.
- `std::optional<T>` cannot hold a reference, which is one reason `task<T&>` needs its own promise.
- A task that is awaited twice, or awaited after being moved from, is a programming error; the tests do not do it, but a `null` handle check in `await_ready` costs nothing.

## Now read the real one

- cppcoro: [`include/cppcoro/task.hpp`](https://github.com/lewissbaker/cppcoro/blob/master/include/cppcoro/task.hpp). `task_promise<T>`, `task_promise<T&>` and `task_promise<void>` on top of `task_promise_base`, and `operator co_await() &&` with an `awaitable` that returns the value from `await_resume`. The canonical design this stage follows.
- folly: [`folly/coro/Task.h`](https://github.com/facebook/folly/blob/main/folly/coro/Task.h). The same structure plus executors and cancellation.
- Lewis Baker, [C++ Coroutines: Understanding operator co_await](https://lewissbaker.github.io/2017/11/17/understanding-operator-co-await): the three awaiter methods and what the compiler generates around them.

Standard: [expr.await] (how `co_await` finds the awaiter and calls its members), [stmt.return.coroutine] (`co_return`). cppreference: [`co_await`](https://en.cppreference.com/w/cpp/language/coroutines#co_await), [`co_return`](https://en.cppreference.com/w/cpp/language/coroutines#co_return).
