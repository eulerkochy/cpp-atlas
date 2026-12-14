## What you will build

You will write a small, working subset of C++26's `std::execution` (senders and receivers) in `my::execution`, in eight headers under `include/my/execution/`:

| Header | Stages | What it is |
|--------|--------|------------|
| `core.hpp` | given, 3 | The vocabulary (`connect`, `start`, `set_value`, `get_env`, ...), given; you add the concepts and the pipe operator |
| `just.hpp` | 1 | `just`, `just_error`, `just_stopped`: senders that complete right away |
| `then.hpp` | 2, 3, 6 | `then`, `upon_error`, `upon_stopped`: transform one completion channel |
| `run_loop.hpp` | 4 | `run_loop`, its scheduler, and `sync_wait` |
| `let_value.hpp` | 5 | `let_value`: start a sender that depends on the previous value |
| `when_all.hpp` | 7 | `when_all`: run several senders, join them, cancel the rest on failure |
| `thread_pool.hpp` | 8 | `static_thread_pool`, `starts_on`, `continues_on` |
| `awaitable.hpp` | 9 | `as_awaitable`: `co_await` any sender from a coroutine |

By the last stage this works, with no heap allocation in the pipeline itself and every receiver completed exactly once:

```cpp
namespace ex = my::execution;

ex::static_thread_pool pool(4);
auto sch = pool.get_scheduler();

auto work = ex::when_all(
    ex::starts_on(sch, ex::just(20) | ex::then([](int x) { return x * 2; })),
    ex::schedule(sch) | ex::then([] { return 2; }));

auto [a, b] = ex::sync_wait(std::move(work) | ex::continues_on(sch)).value();   // 40, 2
```

## The scope, stated plainly

This is **not** a complete `std::execution`. It is the model at its core, cut down so that nine stages can teach it without a week of metaprogramming. What you build follows C++26, with four deliberate simplifications:

- **Member customization only.** Senders, receivers, operation states and schedulers are classes with member functions (`s.connect(r)`, `op.start()`, `r.set_value(...)`, `r.get_env()`, `sch.schedule()`), and the objects `my::execution::connect`, `start`, `set_value`, ... call those members. That is how C++26 customizes these operations too; there is no `tag_invoke`, and no domains or `transform_sender`.
- **Restricted completion signatures.** A sender declares `using completion_signatures = my::execution::completion_signatures<...>;` as a member type, with **at most one** `set_value_t(Ts...)` signature. There is no environment-dependent `get_completion_signatures`, and no sender that can complete with values of two different shapes.
- **Errors are `std::exception_ptr` in the composite algorithms.** `just_error(e)` and `then` pass any error type through; `when_all`, `sync_wait` and `co_await` turn whatever error they get into a `std::exception_ptr`.
- **`std::stop_token` for cancellation.** The environment answers `get_stop_token` with a `std::stop_token`, rather than the family of stoppable-token concepts and `inplace_stop_token`.

Scheduler queries (`get_scheduler`, `get_completion_scheduler`), `bulk`, `split`, `ensure_started`, `into_variant`, `let_error`, async scopes and a type-erased `task` are not part of the challenge. Each stage page ends with pointers into the real implementation (NVIDIA's stdexec) and the C++26 wording, so you can see what the full version adds.

## Why senders and receivers

Senders describe asynchronous work as a value: nothing runs until you `connect` a sender to a receiver and `start` the result. That split is what makes the model fast and composable:

- **Operation states.** `connect` returns an object that holds everything the work needs: the receiver, the stored values, the child operations. It never moves, so parents can nest children by value and pointers into it stay valid. A whole pipeline is one object on the stack, or in a coroutine frame, with no allocation per step.
- **Three channels.** Every operation ends in exactly one of `set_value`, `set_error` and `set_stopped`. Cancellation is a completion like any other, not an exception.
- **Context is explicit.** Where work runs is a scheduler, and moving between execution contexts is an algorithm (`starts_on`, `continues_on`), not a hidden side effect.

## How it works

Each stage has a page on this site describing the task, what the tests check, hints, common traps and pointers to how stdexec solves the same problem.

1. Read the stage page and edit the header it names.
2. Run `./cppatlas submit`. It sends your nine files under `include/my/` to the grader at run.cppatlas.com, prints a live `[tester::#N]` log, and stops at the first failing stage.
3. When the stage passes, `.cppatlas.json` advances to the next one. Commit it and move on. Earlier stages are graded again each time.

Grading needs only `curl` and `python3` or `jq` on your machine. The grader builds with GCC 16.2 or Clang 21 in C++23 mode, optionally under AddressSanitizer and UndefinedBehaviorSanitizer.

The starter declares every name the tests use, so the test files compile against it except for one thing: each stage first checks, at compile time, that what it needs exists, and prints one plain-English line per missing piece, labelled with the stage that introduces it, instead of a wall of template errors.

The tester is built for asynchronous bugs:

- **Exactly once.** The test receivers count their completions. A receiver completed twice, completed after its operation state was destroyed, or never completed is a failure with a message saying which.
- **Allocations.** The tester replaces `operator new` and checks that `connect` + `start` of whole pipelines allocate nothing (the one exception is `when_all`'s `std::stop_source`, whose shared state the standard library allocates).
- **Copies.** Instrumented value types count copies and moves, so a value copied where it should have been moved fails.
- **Threads.** Stages 4, 6, 7, 8 and 9 make completions race on several threads, thousands of times per test. Tests synchronize with latches, never with sleeps, and never assert how long anything took or how much ran in parallel. The reference CI runs the threaded stages twenty times in a row under the sanitizers, and under ThreadSanitizer.
- **Hangs.** A watchdog stops any test case that runs longer than 8 seconds and names it: an operation that never completes its receiver fails like any other check.

## Setup

Start with the [setup page](/build/execution/setup): it gets the template repository, the `./cppatlas submit` loop and the GitHub App working before you write any C++, and covers running the tests locally.
