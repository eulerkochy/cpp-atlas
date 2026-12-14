# Reference solution

`include/my/execution/*.hpp` is the canonical answer to all 9 stages: the
learner's starter headers, completed. CI builds the stage tests against it with
`-DCPPATLAS_SOLUTION=ON` to prove every stage is passable, and builds the
broken variants in `mutants.txt` to prove every stage's tests catch the bug
they are about. It is not shipped in the learner template (it is public in the
site repository).

The model is C++26 `std::execution` with member customization only, at most
one `set_value_t` signature per sender, and `std::stop_token` (see the
challenge overview for the full scope statement).

## core.hpp (given; stage 3)

- The vocabulary is given in the starter: the tags (`sender_t`,
  `receiver_t`, `operation_state_t`, `scheduler_t`), the completion tags and
  objects (`set_value`, `set_error`, `set_stopped`), `connect`, `start`,
  `get_env`, `get_stop_token`, `schedule`, `completion_signatures`,
  `empty_env`, `stop_token_env`, `detail::emplace_from`,
  `detail::as_exception_ptr`.
- Stage 3 fills in the concepts (`sender`, `receiver`, `receiver_of`,
  `operation_state`, `sender_to`, `scheduler`), constrains `connect` on
  `sender_to`, and adds `sender_adaptor_closure<D>` with the two `operator|`
  overloads (sender | closure, closure | closure).
- `emplace_from{fn}` converts to `fn()`'s result: `optional::emplace` and
  tuple element initialization build an immovable operation state from the
  prvalue `connect` returns, with no move.

## just.hpp (stage 1)

- One `basic_just<Tag, Vs...>` for `just` and `just_error`; `just_stopped` is
  the worked example in the starter. `connect &&` moves the tuple, `connect
  const&` copies it and requires copyable values. The operation state is
  immovable and completes in `start()`.

## then.hpp (stages 2, 3, 6)

- `then_sender<Tag, S, F>` serves `then`, `upon_error`, `upon_stopped`. Its
  `connect` is the child's `connect` with a `then_receiver` that owns `F` and
  the downstream receiver: no operation state of its own.
- A throwing `F` becomes `set_error(std::current_exception())`.
- Signatures go through a lazy `value_sig_for<R>` (void specialization), since
  `conditional_t` would form `set_value_t(void)`. `set_error_t(exception_ptr)`
  is added only if `F` may throw.
- `then_receiver::get_env()` forwards the downstream environment (stage 6).

## run_loop.hpp (stages 4, 6)

- Intrusive FIFO of `node { next, execute }`; the schedule operation state is
  the node. Push under the mutex, notify; `run()` pops under the mutex and
  executes outside it. `finish()` sets a flag; `run()` returns once the queue
  is empty and the flag is set.
- At execute time a stopped token completes with `set_stopped()` (stage 6).
- `sync_wait` keeps a `run_loop` and a `variant` outcome on its own stack,
  rethrows errors through `as_exception_ptr`, returns `nullopt` for stopped.

## let_value.hpp (stage 5)

- The operation state holds, in order: receiver, function, `optional<tuple>`
  of values, the first operation state, `optional` of the second. Values are
  stored in the operation state and passed to `F` as lvalues; the second
  operation state is built with `emplace_from`. Both receivers forward the
  downstream environment.

## when_all.hpp (stage 7)

- One `optional<tuple>` slot and one child operation state per child (built
  in place with `emplace_from`), an atomic `remaining` count, an atomic
  outcome (`value` / `error` / `stopped`, moved only by compare-exchange, so
  the first error wins), a `std::stop_source` whose token the children see,
  and an `optional<std::stop_callback>` forwarding the downstream token.
- Every child arrives with `fetch_sub(1, acq_rel)`; the last one completes.
  The stop callback is reset before completing. `std::stop_source` allocates
  its shared state: the only allocation, which the tests allow.

## thread_pool.hpp (stage 8)

- `static_thread_pool(n)`: the run_loop queue with `n` workers. The
  destructor sets `stopping_`, `notify_all`s and joins; workers drain the
  queue before exiting, so every queued operation completes (or is stopped)
  before the destructor returns.
- `starts_on(sch, s)` = `let_value(schedule(sch), returns s)`;
  `continues_on(s, sch)` = `let_value(s, values -> let_value(schedule(sch),
  just(moved values)))`. Only values are transferred; errors and stopped
  arrive on the thread that produced them.

## awaitable.hpp (stage 9)

- `as_awaitable(s)` returns an awaiter holding the sender, the handle, a
  `variant` result and an `optional` operation state (so it lives in the
  coroutine frame). `await_suspend` returns `bool`: an `arrived_` flag
  exchanged with `acq_rel` on both sides decides who continues, so inline
  completions do not nest and cross-thread completions resume exactly once.
- Stopped throws `operation_stopped`.

## mutants.txt

One broken variant per line: a name, the stage whose tests must catch it, the
file it changes (relative to `include/my/`) and a perl substitution.
`./ci.sh --only mutants` applies each to a copy of `include/`, requires the
stages before the target to pass and the target stage to fail.

Names starting with `race_` are data races that ordinary runs rarely catch:
the mutants leg skips them, and `./ci.sh --only tsan` requires a
ThreadSanitizer report in their target stage instead. Add a line whenever a
stage gains a test for a new kind of bug, and run both legs after changing
tests.
