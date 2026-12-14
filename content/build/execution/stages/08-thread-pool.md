## Your task

Write `static_thread_pool`, `starts_on` and `continues_on` in `include/my/execution/thread_pool.hpp`.

```cpp
ex::static_thread_pool pool(4);
auto sch = pool.get_scheduler();

auto r = ex::sync_wait(
    ex::starts_on(sch, ex::just(3) | ex::then([](int x) { return x * 2; }))   // runs on a worker
  | ex::continues_on(other_sch));                                             // result delivered on other_sch
```

| Name | What it does |
|------|--------------|
| `static_thread_pool(n)` | starts `n` worker threads |
| `pool.get_scheduler()` | a scheduler: `schedule()` completes on a worker |
| `~static_thread_pool()` | lets the workers finish (or stop) what is queued, then joins them: nothing completes after it returns |
| `starts_on(sch, s)` | `s` is started on `sch`'s context |
| `continues_on(s, sch)`, `s \| continues_on(sch)` | `s`'s values are delivered on `sch`'s context |

## What the tests check

Pools in the tests have two threads.

- `schedule(pool)` completes on a worker, not on the calling thread; schedulers compare equal.
- Two producer threads start 2000 operations each; all 4000 complete, once.
- The destructor: with both workers blocked and 198 operations still queued, `~static_thread_pool()` does not return until every one of them has completed.
- An operation whose stop token was stopped while it waited in the queue completes with `set_stopped`.
- `starts_on(pool, s)` runs `s` on a worker.
- `continues_on(pool)` moves values (including move-only ones) from a `run_loop` thread to a worker; errors still arrive.
- 2000 `sync_wait(when_all(schedule(pool) | then(...), schedule(pool) | then(...)))` in a row.

None of the tests measures time or asserts that work ran in parallel; they synchronize with latches.

## Hints

- The pool is `run_loop` with several threads: the same intrusive queue, a mutex and a condition variable, and `n` workers each running

  ```cpp
  for (;;) {
      node* n = pop();          // waits; returns nullptr once stopping and the queue is empty
      if (!n) return;
      n->execute(n);
  }
  ```

- The destructor sets a `stopping_` flag under the lock, `notify_all()`s, and `join()`s every worker.
- Check the stop token when a worker executes an operation, exactly as in `run_loop`.
- `starts_on` and `continues_on` are compositions of what you already have:

  ```cpp
  starts_on(sch, s)     ==  let_value(schedule(sch), [s] () mutable { return std::move(s); })
  continues_on(s, sch)  ==  let_value(s, [sch](auto&... vs) {
                                return let_value(schedule(sch), [&vs...] { return just(std::move(vs)...); });
                            })
  ```

  The values stay in the outer `let_value`'s operation state while the inner one hops threads.

## Gotchas

- **Detaching instead of joining.** A detached worker may still be completing operations, and reading the pool's members, after the destructor returned and the memory was reused.
- **Workers must drain.** If a worker exits as soon as it sees `stopping_`, queued operations are never completed: their receivers wait forever.
- **`notify_one` on shutdown wakes one worker.** Use `notify_all`.
- **Do not hold the lock while executing.** A completion that schedules onto the same pool would deadlock.

## Now read the real one

- stdexec: [`include/exec/static_thread_pool.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/exec/static_thread_pool.hpp). Per-thread queues with work stealing, and bulk execution.
- stdexec: [`include/stdexec/__detail/__starts_on.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/stdexec/__detail/__starts_on.hpp) and [`__continues_on.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/stdexec/__detail/__continues_on.hpp). The real `continues_on` also transfers errors and stopped, and works through `schedule_from` so schedulers can customize it.

Standard (C++26): [exec.starts.on], [exec.continues.on], [exec.schedule.from]. cppreference: [`std::execution::starts_on`](https://en.cppreference.com/w/cpp/execution/starts_on), [`std::execution::continues_on`](https://en.cppreference.com/w/cpp/execution/continues_on).
