## Your task

Write `my::sync_wait` in `include/my/sync_wait.hpp`: the bridge from ordinary code into coroutines. It blocks the calling thread until a task finishes, wherever and whenever it finishes, and returns its result.

```cpp
template <class T>
T sync_wait(my::task<T> t);

int main() {
    int x = my::sync_wait(compute());   // compute() may resume itself on a thread pool
}
```

A plain function cannot `co_await`. So `sync_wait` creates a small **driver coroutine** that `co_await`s the task and, when the task (and so the driver) finishes, wakes the blocked thread:

1. Create the driver and start it (`resume()`). It awaits the task, which runs on this thread until its first real suspension, if any.
2. Wait on a `std::condition_variable` until a `done` flag is set.
3. The driver's final awaiter sets `done` and notifies, on whatever thread the task finished on.
4. Destroy the driver (and with it the task), then return the result or rethrow the exception.

`sync_wait(task<void>)` returns `void`; `sync_wait(task<T&>)` returns a `T&`; a move-only result is moved out.

## What the tests check

The tests make tasks finish on other threads with a fixture that resumes a coroutine on a brand-new `std::thread`.

- A task that finishes right away (the driver is done before the wait starts) returns its result: no deadlock.
- `sync_wait(task<void>)` runs the task to its end, also when it hops to another thread.
- A task that finishes on another thread, one that hops twice, and a parent task awaiting a hopping child.
- The task's exception is rethrown by `sync_wait`.
- `sync_wait(task<int&>)` returns a reference to the very object.
- Results are moved, not copied, also across threads.
- The task's frame has been destroyed when `sync_wait` returns.
- 200 `sync_wait`s in a row, each on a task that finishes on another thread, and `sync_wait` from four threads at once. These run under the sanitizers and repeatedly in the reference CI.
- A watchdog stops any test case that hangs for more than 8 seconds and names it.

## Hints

- Keep the shared state on `sync_wait`'s stack, not in the driver's frame: `std::mutex m; std::condition_variable cv; bool done = false;` plus the result (`std::optional<T>`, or a `T*` for references) and a `std::exception_ptr`. Give the driver a pointer to it as a parameter.
- The driver can be a tiny coroutine type of your own, written in this header; it needs only `initial_suspend` (`suspend_always`), a final awaiter that signals, `return_void`, and `unhandled_exception`. Or reuse `task<void>` and wrap it.
- The waiting side:

  ```cpp
  std::unique_lock lock(state.m);
  state.cv.wait(lock, [&] { return state.done; });
  ```

- The signalling side, in the driver's final awaiter:

  ```cpp
  { std::lock_guard lock(state->m); state->done = true; state->cv.notify_one(); }
  ```

## Gotchas

- **The lost wakeup.** If the task finishes before the waiting thread calls `wait`, a `notify_one` without a flag is lost forever, and `wait` without a predicate blocks forever. The predicate and the flag are the fix; the test with a task that finishes at once catches the deadlock.
- **Notify under the mutex.** If the notifier sets `done`, unlocks, and then calls `notify_one`, the waiter can wake up in between (spuriously, or from the flag), return from `sync_wait`, and destroy the condition variable that the notifier is about to use. Holding the lock across `notify_one` closes that window, and it is why the state's address must stay valid until the notifier has released the lock.
- **Destroy the frame on the waiting thread, after the wait.** The final awaiter runs on the task's thread while the driver is still suspending; destroying the driver from there (with `suspend_never` at the final point) races with the waiting thread reading the result.
- **Do not busy-wait** (`while (!done) {}` on a plain `bool` is a data race and undefined behavior; on an atomic it burns a core). `std::atomic<bool>::wait` is a valid alternative to the condition variable if you prefer it.
- `T` may be a reference or `void`: an `if constexpr` or three small overloads keep the result handling readable.

## Now read the real one

- cppcoro: [`include/cppcoro/sync_wait.hpp`](https://github.com/lewissbaker/cppcoro/blob/master/include/cppcoro/sync_wait.hpp) and [`detail/sync_wait_task.hpp`](https://github.com/lewissbaker/cppcoro/blob/master/include/cppcoro/detail/sync_wait_task.hpp). The driver task, and a `lightweight_manual_reset_event` instead of a condition variable.
- stdexec: [`include/stdexec/__detail/__sync_wait.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/stdexec/__detail/__sync_wait.hpp). The C++26 `std::this_thread::sync_wait` for senders: a `run_loop` the waiting thread drives, instead of a plain wait.
- folly: [`folly/coro/BlockingWait.h`](https://github.com/facebook/folly/blob/main/folly/coro/BlockingWait.h).

Standard: [thread.condition.condvar] (waiting with a predicate), [intro.races] (why a plain flag is a data race). cppreference: [`std::condition_variable::wait`](https://en.cppreference.com/w/cpp/thread/condition_variable/wait), [`std::this_thread::sync_wait`](https://en.cppreference.com/w/cpp/thread/sync_wait) (C++26).
