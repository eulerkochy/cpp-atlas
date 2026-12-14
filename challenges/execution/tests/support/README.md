# Writing stage tests (senders and receivers harness)

One file per stage: `tests/stage_NN.cpp` -> executable `stage_NN`, ctest test
`stage-NN`, label `stage-NN`. CMake picks up any `tests/stage_01.cpp` ..
`tests/stage_09.cpp` that exists. Use `stage_02.cpp` (single-threaded) and
`stage_07.cpp` (threads, races) as the templates.

The harness is the coroutines challenge's, extended: `coro_fixtures.hpp`,
`alloc_check.hpp`, `tracked.hpp`, `diagnose.hpp` and `watchdog.hpp` are shared
in spirit and never include the learner's headers. Only `subject.hpp` (the
`cppatlas::api` facade), `exec_preflight.hpp`, `exec_fixtures.hpp` (which uses
only the vocabulary the starter gives) and `sender_task.hpp` name
`my::execution`.

## The skeleton (copy it)

```cpp
// Stage 2 - then, upon_error, upon_stopped.
#include "support/harness.hpp"

#define CPPATLAS_STAGE_NUM 2
#define CPPATLAS_STAGE "stage 2 (then)"
#include "support/exec_preflight.hpp"      // every check of stages 1..CPPATLAS_STAGE_NUM
CPPATLAS_STAGE_GATE(exec_preflight::all);

using namespace cppatlas;
using test::channel;
using test::recorder;

CPPATLAS_TEST("then: transforms the value") {
    recorder<int> rec;
    auto op = ex::connect(ex::then(ex::just(20), [](int x) { return x * 2 + 2; }), rec.receiver());
    ex::start(op);
    REQUIRE_VERIFY(expect::completed(rec, channel::value, "then(just(20), f)",
                                     "your receiver's set_value(vs...) must call set_value(rcvr, f(vs...))"));
    CHECK(rec.template value<0>() == 42);
}
```

## How the gating works

`exec_preflight.hpp` holds every compile-time check of every stage, each
labelled with the stage that introduces it (`stage 1 (just-and-receivers): ...`).
It enables the checks of stages `1..CPPATLAS_STAGE_NUM` and `static_assert`s
each one, so a missing piece produces one line naming the stage where it
belongs. `CPPATLAS_STAGE_GATE(exec_preflight::all)` records the result.

`CPPATLAS_TEST(name) { body }` makes `body` a function template

```cpp
template <class ex> static void run();
```

called as `run<cppatlas::api>()` only when every check passed (`if
constexpr`). `cppatlas::api` re-exports the learner's objects and types, so
inside a body `ex::then(...)` and `typename ex::run_loop` are dependent and
are not compiled until the stage's checks pass. The starter declares every
name the facade uses (most as empty placeholders), so the facade always
compiles. Stage 6 has no checks of its own: it compiles once stages 1-5 do.

## Rules

1. Inside `CPPATLAS_TEST` bodies always go through `ex::`, never
   `my::execution::`. Helpers are templates over `class ex`. Type names need
   `typename ex::...`, member templates `rec.template value<0>()`.
2. Wrap macro arguments that contain a template comma, and doctest
   expressions with `&&`, in an extra pair of parentheses.
3. Preflight every name the file uses (also those of earlier stages), with a
   message that names the stage, its slug and what to add.
4. A wrong implementation must fail, not crash or hang:
   `REQUIRE_VERIFY(expect::completed(...))` before reading values; never
   destroy an operation state while a worker may still be inside its receiver
   (wait for `rec.done()`, which turns true only after the completion has
   returned); measure stack growth with `test::stack_marker()` and stop the
   loop before it would overflow; rely on the watchdog for hangs.
5. Threads: pools are capped at 4 threads (the tests use 2). Synchronize with
   `std::latch`, `test::spin_until` or atomics, never with sleeps; never
   assert timing or how much ran in parallel. Join every thread before the
   body returns, and assert only on the test thread.
6. Race tests run their scenario about 2000 times, so ordinary runs catch most
   ordering bugs.
<!-- maintainer:begin -->
   The `race_*` mutants in `solution/mutants.txt` are the ones only
   ThreadSanitizer catches (`./ci.sh --only tsan`).
<!-- maintainer:end -->
7. Every failure explains itself (`INFO`, `VERIFY(expect::...)`); hints end
   with `-> likely cause / fix`.

## Support API

| header | contents |
|---|---|
| `subject.hpp` | `<my/execution.hpp>` and the `cppatlas::api` facade |
| `preflight.hpp` | `CPPATLAS_PREFLIGHT`, `CPPATLAS_STAGE_GATE`, `CPPATLAS_TEST` (+ automatic end-of-test checks, watchdog arming) |
| `exec_preflight.hpp` | the compile-time checks of stages 1-9 (`exec_preflight::all`); needs `CPPATLAS_STAGE_NUM` and `CPPATLAS_STAGE` |
| `exec_fixtures.hpp` | `test::recorder`, `test::manual`, `test::read_token`, `test::traced_just`, `test::completes_elsewhere`, `test::sends`, `test::spin_until`, `test::thrower` (see the comment at its top) |
| `sender_task.hpp` | `sender_task<Api, T>`: a lazy coroutine whose `await_transform` calls `Api::as_awaitable` (stage 9); `test::stack_marker()` |
| `coro_fixtures.hpp` | `test::order_trace`, `test::Boom`, `test::thread_tag()`, `coro::await_result_t`, `coro::rvalue_awaitable` |
| `tracked.hpp` | `Tracked`, `MoveOnly`, `NoDefault`; atomic counters `counts()`, `CounterScope`, `reset()` |
| `harness.hpp` | includes everything below; adds `expect::completed`, `expect::not_completed`, `expect::no_allocations` for recorders |
| `diagnose.hpp` | `Verdict`, `Message`, `expect::{all_destroyed, live, lifetime_clean, no_copies, allocations_freed, at_most, order, first_failure}`, `VERIFY`, `REQUIRE_VERIFY` |
| `alloc_check.hpp` | allocation counting from any thread: `alloc_check::Scope`, `AllocWindow`, `allocations()`, `enabled()` |
| `watchdog.hpp` | names a test case that runs longer than `CPPATLAS_WATCHDOG_SECONDS` (default 8) and exits 1 |
| `trace.hpp` | optional JSON Lines trace of instrumented objects (`CPPATLAS_TRACE=path`) |
| `selftest.cpp` | the fixtures tested on their own (ctest `harness-selftest`) |

### Protocol errors

The fixtures record contract violations and fail the test at its end: a
receiver completed twice or after it was destroyed, a `test::manual`
operation destroyed while still waiting, or started twice.

### Automatic checks after every test body

`lifetime_clean()` (no double destroy, use after destroy or protocol error), `all_destroyed()`
(no instrumented object alive) and, if the test otherwise
passed, `allocations_freed()`: every `operator new` made during the body, on
any thread, was freed by its end. Escape hatch: `CPPATLAS_NO_ALLOC_CHECK=1`.

### Watchdog

`doctest_main.cpp` starts it; `CPPATLAS_TEST` arms it around each body. A body
that runs longer than the limit prints
`stage_07.cpp: ERROR: watchdog: the test case "..." did not finish within 8 s.`
with a deadlock hint and exits with status 1 (a failure, not a crash).
`CPPATLAS_WATCHDOG_SECONDS=0` turns it off.

### Compiler notes

Stage 9's `sender_task` uses symmetric transfer, which must be a real tail
call. Clang guarantees it; GCC needs `-foptimize-sibling-calls` at `-O0` and,
under ASan, `-fno-sanitize-address-use-after-scope` (measured with GCC 16.2).
CMakeLists.txt adds both for GCC, plus `-fno-sanitize=vptr` for GCC on macOS.
The stage 9 stack test measures frame addresses (`__builtin_frame_address`),
because Clang's ASan moves locals to a fake stack.
