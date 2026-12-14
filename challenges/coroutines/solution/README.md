# Reference solution

`include/my/*.hpp` is the canonical answer to all 8 stages: the learner's
starter headers, completed. CI builds the stage tests against it with
`-DCPPATLAS_SOLUTION=ON` to prove every stage is passable, and builds the
broken variants in `mutants.txt` to prove every stage's tests catch the bug
they are about. It is not shipped in the learner template (it is public in the
site repository).

## generator.hpp (stages 1-3)

- `generator<T>` has the shape of C++23's `std::generator<T>` for a
  non-reference `T`: `reference` is `T&&`, the iterator is a move-only input
  iterator, the sentinel is `std::default_sentinel_t`.
- Lazy (`initial_suspend` = `suspend_always`) and suspends at the end
  (`final_suspend` = `suspend_always`), so the generator, not the coroutine,
  frees the frame: exactly one `destroy()`, in the destructor or in move
  assignment.
- `yield_value(T&&)` stores a pointer to the argument: a `co_yield` operand
  lives in the frame until the body resumes. `yield_value(const T&)` returns an
  awaiter that holds a copy (as `std::generator` does), because the consumer
  may move from `*it`.
- `unhandled_exception` stores the exception; `begin()` and `operator++`
  rethrow it after the resume. The coroutine is then at its final suspend
  point, so the iterator equals `end()`.
- `await_transform` is deleted: a generator cannot `co_await`.

## task.hpp (stages 4-6)

- Lazy; the awaiter's `await_suspend` stores the awaiting coroutine as the
  continuation and returns the task's handle; `final_suspend`'s awaiter returns
  the continuation. Both are symmetric transfers, so a loop of a million
  synchronously completing `co_await`s runs in constant stack space.
- `continuation_` defaults to `std::noop_coroutine()`, so a task that is
  resumed without an awaiter simply returns to its resumer.
- The result lives in a `std::optional<T>` (no default construction of `T`),
  `T*` for `task<T&>`, nothing for `task<void>`. `await_resume` moves it out.
- The exception is captured in the promise and rethrown by `await_resume`.

## sync_wait.hpp (stage 7)

- A driver coroutine awaits the task. Its state (mutex, condition variable,
  `done` flag, result, exception) lives on `sync_wait`'s stack, not in a frame.
- The driver's final awaiter sets `done` and notifies **under the mutex**; the
  waiter waits **with a predicate**. So a task that finishes before the wait
  starts (synchronously, or quickly on another thread) is not a lost wakeup,
  and the waiter cannot see `done` and destroy the state before the notifier
  has released the mutex.
- The waiting thread destroys the driver (and with it the task frame) after the
  wait, so `sync_wait` never returns while the task's frame still exists.

## when_all.hpp (stage 8)

- Each child task is wrapped in a `when_all_child` coroutine that awaits it and
  stores the result in a `std::optional` slot (argument order).
- A shared atomic counter starts at `N + 1`: one per child plus one for the
  parent. The parent's `await_suspend` starts every child, then does its own
  arrival; it suspends only if that was not the last one. The child whose
  arrival is the last resumes the parent (symmetric transfer from its final
  awaiter). So the parent is resumed exactly once, after every child finished,
  on the thread of the last child, and children that finish synchronously
  cannot resume a parent that is still starting the others.
- The first exception is recorded under a mutex; every child still runs to
  completion, then the exception is rethrown.

## mutants.txt

One broken variant per line: a name, the stage whose tests must catch it, the
file it changes and a perl substitution. `./ci.sh --only mutants` applies each
to a copy of `include/`, requires the stages before the target to pass and the
target stage to fail. Add a line whenever a stage gains a test for a new kind
of bug, and run the leg after changing tests.
