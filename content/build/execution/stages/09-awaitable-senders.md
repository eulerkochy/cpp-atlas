## Your task

Write `as_awaitable(s)` in `include/my/execution/awaitable.hpp`, so a coroutine can wait for any sender:

```cpp
my_task<int> total(ex::static_thread_pool::scheduler sch) {
    co_await ex::schedule(sch);                                   // continue on a worker
    auto [a, b] = co_await ex::when_all(ex::just(20), ex::just(22));
    co_return a + b;
}
```

The tests' coroutine type sends every `co_await s` through `my::execution::as_awaitable(s)` (in `await_transform`). Your awaiter:

| The sender completes with | `co_await` |
|---------------------------|------------|
| one value | that value |
| several values | a `std::tuple` of them |
| no value | `void` |
| an error | rethrows it in the coroutine (an `exception_ptr` as is, any other error by value) |
| stopped | throws `my::execution::operation_stopped` (given) |

## What the tests check

- One value, several values (structured bindings), no value, a `then` chain; move-only values.
- Errors are thrown inside the coroutine and can be caught there; `just_error(Boom(5))` throws a `Boom`.
- `co_await just_stopped()` throws `operation_stopped`.
- After `co_await schedule(pool)`, the coroutine continues on a worker thread.
- 100000 `co_await`s of senders that complete **inside `start()`** do not grow the stack (the test measures it).
- 2000 rounds of a completion on another thread racing `await_suspend`: the code after `co_await` runs exactly once.
- A sender that completes on another thread while `start()` is still running: the coroutine continues without suspending, and sees the value.
- 100 `co_await`s allocate nothing beyond the coroutine frame.
- `co_await when_all(...)` with children on a pool, `continues_on` and `let_value`.

## Hints

- The awaiter holds the sender, the coroutine handle, the result (a `std::variant<std::monostate, value, std::exception_ptr, stopped>`) and an `std::optional` of the operation state, which therefore lives in the coroutine frame: no allocation.
- `await_ready()` returns `false`. `await_suspend(h)` stores `h`, builds the operation state in place with `detail::emplace_from`, and starts it.
- The receiver stores the result and resumes the coroutine with `h.resume()`. But the sender may complete **inside `start()`**, while `await_suspend` is still on the stack: resuming there nests the rest of the coroutine inside `start()`, and 100000 `co_await`s later the stack is gone.
- The fix is an **arrival flag**: whoever arrives second continues the coroutine.

  ```cpp
  std::atomic<bool> arrived{false};

  bool await_suspend(std::coroutine_handle<> h) {      // returning false = do not suspend
      handle = h;
      op.emplace(...); ex::start(*op);
      return !arrived.exchange(true, std::memory_order_acq_rel);
  }
  // in the receiver, after storing the result:
  if (arrived.exchange(true, std::memory_order_acq_rel)) handle.resume();
  ```

  If the completion came first, `await_suspend` sees `true` and returns `false`: the coroutine continues right there, no nesting. If `await_suspend` came first, the completion resumes the coroutine, on whatever thread it runs.
- `await_resume()` returns the value, or rethrows, or throws `operation_stopped`.

## Gotchas

- **Do not touch the awaiter after it may have been resumed.** Once the completion has resumed the coroutine on another thread, the coroutine may already have finished and freed its frame, and the awaiter with it. In `await_suspend`, the `exchange` is the last access.
- **`acq_rel` on both sides.** The result is written on the completing thread and read on the resuming one; the flag is what publishes it. The reference CI runs this stage under ThreadSanitizer with a sender that completes on another thread during `start()`.
- **The receiver's environment.** The receiver has no stop token of its own here; `co_await` of a cancellable sender simply never sees a stop request.

## Now read the real one

- stdexec: [`include/stdexec/__detail/__as_awaitable.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/stdexec/__detail/__as_awaitable.hpp). The standard version asks the coroutine's promise for an environment and for `unhandled_stopped()`, so a stopped sender can cancel the whole coroutine instead of throwing.
- stdexec: [`include/exec/task.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/exec/task.hpp), a coroutine task that is itself a sender. C++26 has one too, `std::execution::task`.

Standard (C++26): [exec.as.awaitable], [exec.with.awaitable.senders], [exec.task]. cppreference: [`std::execution::as_awaitable`](https://en.cppreference.com/w/cpp/execution/as_awaitable).
