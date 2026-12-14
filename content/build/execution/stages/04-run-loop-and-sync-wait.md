## Your task

Write `run_loop` and `sync_wait` in `include/my/execution/run_loop.hpp`.

A **scheduler** is a handle to an execution context: `schedule(sch)` returns a sender that completes (with `set_value()`) *on that context*. `run_loop` is the simplest context: a queue of work that runs on whichever thread calls `run()`.

```cpp
ex::run_loop loop;
auto sch = loop.get_scheduler();          // copyable, ==

auto op = ex::connect(ex::schedule(sch) | ex::then([] { return 42; }), r);
ex::start(op);                            // queues the operation; nothing runs yet
loop.finish();                            // (from any thread) let run() return once the queue is empty
loop.run();                               // runs queued work on THIS thread, in FIFO order
```

`sync_wait(s)` is the bridge from ordinary code into senders: it connects `s` to a receiver of its own, starts it, and drives a `run_loop` on the calling thread until `s` completes.

| `s` completes with | `sync_wait(s)` |
|--------------------|----------------|
| `set_value(vs...)` | returns `std::optional<std::tuple<std::decay_t<Vs>...>>` holding the values |
| `set_error(e)` | throws: rethrows an `exception_ptr`, throws any other error by value |
| `set_stopped()` | returns `std::nullopt` |

## What the tests check

- `schedule(sch)` completes only when `run()` runs it, on the thread calling `run()`.
- Queued work runs in FIFO order.
- Work queued from inside `run()` also runs; `run()` blocks while the queue is empty and returns only after `finish()`, which may be called from another thread.
- Two producer threads queue 2000 operations each onto one loop while it runs; all 4000 complete, once.
- Schedulers of the same loop compare equal, of different loops unequal; `schedule` + `run` allocates nothing.
- `sync_wait` returns values (also move-only ones), rethrows errors (`exception_ptr` and plain error types), returns `nullopt` for stopped.
- `sync_wait` returns the value of a sender that completes on **another** thread.
- `sync_wait(schedule(other_loop_scheduler) | then(...))` runs `then`'s function on the other loop's thread.

## Hints

- **An intrusive queue.** Each schedule operation state derives from (or contains) a node `{ node* next; void (*execute)(node*) noexcept; }`. `start()` pushes `this`; `run()` pops a node and calls `execute`, which casts back to the operation state and completes its receiver. No allocation: the operation state *is* the queue entry.
- Guard the queue with a `std::mutex` and wait for work with a `std::condition_variable`:

  ```cpp
  node* pop() {
      std::unique_lock lock(m_);
      cv_.wait(lock, [this] { return head_ != nullptr || finishing_; });
      if (head_ == nullptr) return nullptr;     // finished and drained
      ...
  }
  ```

- `finish()` sets `finishing_` under the lock and notifies.
- `sync_wait`'s state lives on its own stack: a `run_loop` and a `std::variant<std::monostate, std::tuple<Vs...>, std::exception_ptr, stopped>`. Its receiver stores the outcome and calls `loop.finish()`. Then `sync_wait` calls `loop.run()`, which returns once the outcome is in.
- Find the value types of `s` by matching `completion_signatures_of_t<S>` against `set_value_t(Vs...)`; use `std::tuple<>` if `s` has no value signature.

## Gotchas

- **Push and notify under the lock.** A worker thread pushing while `run()` pops is the race the 4000-operation test is for.
- **Execute outside the lock.** If `execute` runs while you hold the queue's mutex, a completion that schedules more work on the same loop deadlocks.
- **Unlinking the node before executing it.** Once `execute` has completed the receiver, the operation state may already be destroyed; do not touch the node afterwards.
- **`finish()` does not drop work.** Everything queued before the queue drains still runs.

## Now read the real one

- stdexec: [`include/stdexec/__detail/__run_loop.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/stdexec/__detail/__run_loop.hpp) and [`__sync_wait.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/stdexec/__detail/__sync_wait.hpp). The same intrusive queue; `sync_wait` also gives the sender an environment whose scheduler is the loop.

Standard (C++26): [exec.run.loop], [exec.sync.wait]. cppreference: [`std::execution::run_loop`](https://en.cppreference.com/w/cpp/execution/run_loop), [`std::this_thread::sync_wait`](https://en.cppreference.com/w/cpp/thread/sync_wait).
