# Build your own senders and receivers (C++26 std::execution, restricted)

Nine test-driven stages that take you from `just` and a receiver to the core of
C++26's `std::execution`: `then`, pipes and completion signatures, a `run_loop`
and `sync_wait`, `let_value`, cancellation with `std::stop_token`, `when_all`,
a thread pool with `starts_on` and `continues_on`, and `co_await` on any
sender. No execution library: just the standard library, your headers and a
doctest suite that tells you what to fix next.

This is deliberately **not** all of `std::execution`. It is the C++26 model
with member customization only, at most one `set_value` signature per sender,
errors normalized to `std::exception_ptr` in `when_all`, `sync_wait` and
`co_await`, and `std::stop_token` for cancellation. The overview page states
the scope in full.

Guide and stage pages: <https://cppatlas.com/build/execution>. Grading is
remote by default (`./cppatlas submit`); running the tests locally is optional.

You edit eight headers under `include/my/execution/`:

| File | Stages |
|------|--------|
| `core.hpp` | vocabulary given; 3 (concepts, pipes) |
| `just.hpp` | 1 |
| `then.hpp` | 2, 3, 6 |
| `run_loop.hpp` | 4, 6 |
| `let_value.hpp` | 5, 6 |
| `when_all.hpp` | 7 |
| `thread_pool.hpp` | 8 |
| `awaitable.hpp` | 9 |

`include/my/execution.hpp` includes them all. Everything else is the harness.
If you get stuck, the reference solution is public at
<https://github.com/eulerkochy/cpp-atlas/tree/main/challenges/execution/solution>.
Try each stage on your own first: the stage page's hints and the failure
messages are meant to get you there.

## Stages

| # | Stage | Spec |
|---|-------|------|
| 1 | Senders, receivers, operation states | <https://cppatlas.com/build/execution/just-and-receivers> |
| 2 | then: transforming values | <https://cppatlas.com/build/execution/then> |
| 3 | Concepts, completion signatures and pipes | <https://cppatlas.com/build/execution/pipes-and-signatures> |
| 4 | run_loop and sync_wait | <https://cppatlas.com/build/execution/run-loop-and-sync-wait> |
| 5 | let_value | <https://cppatlas.com/build/execution/let-value> |
| 6 | Cancellation | <https://cppatlas.com/build/execution/cancellation> |
| 7 | when_all | <https://cppatlas.com/build/execution/when-all> |
| 8 | A thread pool, starts_on and continues_on | <https://cppatlas.com/build/execution/thread-pool> |
| 9 | Awaiting senders from coroutines | <https://cppatlas.com/build/execution/awaitable-senders> |

`./cppatlas stages` prints the same list with links.

## Quick start

1. **Use this template.** Click **Use this template** on
   <https://github.com/eulerkochy/cpp-execution-challenge>
   (or go to
   <https://github.com/new?template_name=cpp-execution-challenge&template_owner=eulerkochy>)
   to create your own copy.
2. **Clone it** (or open it in a Codespace).
3. **Run `./cppatlas submit`.** For stage 1, write `just` and `just_error` in
   `include/my/execution/just.hpp` (see
   <https://cppatlas.com/build/execution/just-and-receivers>). The command
   sends your headers to the grader at <https://run.cppatlas.com>, prints a
   live `[tester::#N]` log, and when the stage passes advances `.cppatlas.json`
   to the next stage. Commit that file.
4. **Install the GitHub App.** Go to
   <https://github.com/apps/c-atlas-grader/installations/new>. Choosing "All
   repositories" is safe: repositories without a `.cppatlas.json` are ignored.
   Or pick just this repository.
5. **Push.** From then on, `git push` also grades your commit and posts a check
   named `cppatlas / execution` on it.

`./cppatlas submit` needs only `curl` and `python3` or `jq`. No local compiler
is required. The grader uses GCC 16.2 (default) or Clang 21 in C++23 mode.

```
./cppatlas submit                      # stages 1..current; advances on pass
./cppatlas submit --stage 3            # stages 1..3, never advances
./cppatlas submit --compiler clang     # gcc (default) or clang
./cppatlas submit --sanitize           # AddressSanitizer + UndefinedBehaviorSanitizer
./cppatlas help                        # all commands
```

Prefer a manual run on GitHub instead? The repository also has a workflow:
Actions tab, then "tests", then "Run workflow". It does not run on push.

## The edit-submit loop

1. Read the stage page (start with stage 1).
2. Edit the header for that stage.
3. Run `./cppatlas submit`.

`./cppatlas submit` grades stages 1 through your **current stage** and **stops
at the first failing stage**, so earlier stages act as regression tests while
you work on later ones. The starter headers declare every name the tests use
but leave the algorithms empty, so every stage fails until you write it.

### Your progress: `.cppatlas.json`

The file `.cppatlas.json` at the repository root records which stage you are on:

```json
{"challenge":"execution","stage":1}
```

When stages 1..*stage* all pass, `./cppatlas submit` advances the file and tells you
which stage is next and where its page is.

**Commit the file after it advances** (`git add .cppatlas.json`). The GitHub App
reads the stage from that file at the pushed commit and grades stages
1..*stage*, so a push is green when your current stage passes. Explicit forms
(`--stage 3`, `./cppatlas test 3`, `--only 3`) never change the file. The file
must exist and `stage` must be 1 to 9, otherwise `./cppatlas` reports a clear
error. Once stage 9 passes you are done.

### Reading a failure

There are two kinds, and the log tells you which.

**A compile failure with a bullet list.** Each stage's tests check, before
compiling the test bodies, that what the stage needs exists. A missing piece
is reported as one bullet, labelled with the stage that introduces it, instead
of a wall of template errors:

```
stage 3 ✗ pipes-and-signatures (does not compile)

  Your senders and receivers are missing something this stage needs:
    - stage 3 (pipes-and-signatures): the concept my::execution::sender<S> ...
```

Add exactly that piece. If real compiler errors from your own code appear,
they are listed first ("fix these first"); they can be the reason something
looks missing.

**A runtime diagnostic.** Your code compiled but a check failed. The message
names the test case, the line, what was expected, and a hint:

```
stage_06.cpp:30: ERROR: the sender under then() did not see the downstream receiver's stop token.
-> give then's receiver `auto get_env() const noexcept { return my::execution::get_env(rcvr); }`
```

Every test also checks automatically, at its end, that every receiver was
completed exactly once and never after its operation state was destroyed, that
every allocation made during the test was freed, and that no instrumented
object was destroyed twice, used after its death, or is still alive. A test
that hangs (an operation that never completes its receiver, a lost wakeup) is
stopped after 8 seconds by a watchdog that names the test case. A crash prints
the stage and test case and suggests the sanitizer run. The last line links to
the spec page for the failing stage.

### Sanitizers

```
./cppatlas submit --sanitize
```

`--sanitize` grades with AddressSanitizer and UndefinedBehaviorSanitizer. Use
it whenever a stage crashes: an operation state destroyed while a worker is
still completing it, a receiver held by reference after `connect` returned, or
values read from a stack frame that is gone become an immediate, precisely
located report instead of a mystery crash three tests later. It is slower, so
use the plain run for the quick loop.

## Optional: run the tests locally

Remote grading is the default. Running the suite on your own machine is a
faster loop and lets you use a debugger, but it needs a toolchain
(see [Requirements](#requirements)).

```
./cppatlas doctor            # checks cmake, ninja, compilers, C++23, stop_token and sanitizer probes
./cppatlas test              # stages 1..current stage; advances when they pass
./cppatlas test --no-advance # same, but leave .cppatlas.json alone
./cppatlas test 3            # stages 1..3 (never advances)
./cppatlas test --only 3     # just stage 3 (never advances)
./cppatlas test -v           # full compiler / test output
./cppatlas test --preset asan-ubsan
./cppatlas stages            # list stages and spec links
./cppatlas clean             # delete build/
```

A stage that runs longer than 30 s locally is killed and the test case it was
in is named (change the limit with `CPPATLAS_TIMEOUT=60`); a single test case
that runs longer than 8 s is stopped by the watchdog
(`CPPATLAS_WATCHDOG_SECONDS=0` turns it off, for example while you sit in a
debugger).

### Option A: dev container / GitHub Codespaces (recommended)

Open the repository in a Codespace, or in VS Code run "Dev Containers: Reopen
in Container". You get GCC 16.2, Clang 21, CMake, Ninja, ccache, gdb and lldb,
with the sanitizers working.

```
./cppatlas test
```

Default compiler in the container is GCC 16.2 (`CXX=g++`). To use Clang for a
run: `CXX=clang++-21 ./cppatlas test`. Each compiler keeps its own build
directory, so switching is cheap.

### Option B: your own machine

You need bash, CMake, Ninja and a C++23 compiler (see [Requirements](#requirements)).

```
./cppatlas doctor
./cppatlas test
```

## Plain CMake and CTest (local)

```
cmake --preset debug                  # or: asan-ubsan
cmake --build --preset debug --target stage_03   # build one stage
ctest --preset debug -L stage-03                 # run it
cmake --build --preset debug          # all stages: only once every stage compiles
ctest --preset debug                  # all stages
```

Build one stage at a time until you reach the end: later stages' tests use
`static_assert` to require members you have not written yet, so a full
`cmake --build` stops on them.

Plain CMake builds into `build/<preset>`; `./cppatlas test` uses one directory per compiler, such as `build/debug-g++-16`. Targets are `stage_01` ... `stage_09`;
the `harness-selftest` test checks the harness itself and does not depend on
your code.

## Are the tests fair?

No shipping standard library has `std::execution` yet (it is C++26; neither
libstdc++ 16 nor libc++ 21 provides it), so the tests cannot be run against a
standard implementation. Instead they check only what the stage pages specify,
which follows the C++26 wording and NVIDIA's stdexec, within the restricted
scope above. Every stage's tests are also run against a deliberately broken
implementation of that stage, to check that they catch the bug they are about.

The threaded tests (stages 4 and 6 to 9) synchronize with latches, never with
sleeps, and never assert how long anything took or how much ran in parallel:
they pass on a single slow core as well as on many.

## Notes on the compilers

Stage 9's test coroutine needs symmetric transfer to become a real tail call.
Clang always does that; GCC only with sibling-call optimization, which `-O0`
turns off. The build therefore adds `-foptimize-sibling-calls` for GCC (and,
with sanitizers, `-fno-sanitize-address-use-after-scope`, which would
otherwise block it). You do not need to do anything; it is explained in
`CMakeLists.txt`.

## Requirements

Only for local testing (`./cppatlas test`). `./cppatlas submit` needs just `curl` and `python3` or `jq`.

- bash (the `./cppatlas` script is bash 3.2 compatible)
- CMake 3.25 or newer (`CMakePresets.json` uses preset schema version 6)
- Ninja
- A C++23 compiler and standard library with `<stop_token>` and `<latch>`. The verified ones are **GCC 16.2** and **Clang 21**; older compilers are unsupported.
- Optional: ccache (used automatically if found)

## Supported environments

| Tier | Environment | Status |
|------|-------------|--------|
| 1 | Dev container / Codespaces (Debian 13, GCC 16.2 default + Clang 21, ASan, UBSan, LSan) | Fully supported. Matches the grader's toolchain. |
| 2 | macOS with Homebrew GCC 16.2 or LLVM 21 | Supported. No LeakSanitizer on macOS (the harness's own allocation check still works). |
| 3 | Windows with MSVC | Not supported (the allocation check replaces `operator new`, which MSVC builds skip). Use the dev container or WSL. |

macOS notes: use Homebrew LLVM (`CXX=/opt/homebrew/opt/llvm/bin/clang++ ./cppatlas test`)
or Homebrew GCC (`CXX=g++-16`). Some Homebrew LLVM releases ship an
AddressSanitizer runtime that hangs during start-up; the build detects this
and links Apple's sanitizer runtime instead (see `cmake/Sanitizers.cmake`).

## Troubleshooting

- **A test "did not finish within 8 s" (watchdog)**: an operation never completed its receiver. Typical causes: `run_loop::run()` waits without a predicate or never sees `finish()` (stage 4), the second operation of `let_value` is never started (stage 5), a `when_all` counter that never reaches zero (stage 7), pool workers that exit before draining the queue (stage 8), or an awaiter where neither side resumes the coroutine (stage 9).
- **"completed twice" or "completed after it was destroyed"**: two code paths complete the same receiver (a `catch` after a completion, two `when_all` children both thinking they are last), or an operation state stored the receiver by reference.
- **A segfault in stage 9**: the stack overflowed because inline completions resume the coroutine from inside `start()`. The test measures stack growth first and fails with an explanation; if you still see a crash, run with `--sanitize`.
- **Errors that mention concepts or `<stop_token>` in code you did not write**: your compiler may be too old. Check `$CXX --version` against [Requirements](#requirements).
- **Switched compiler or options and see odd results**: run `./cppatlas clean`.
- **Homebrew GCC on macOS cannot find `<stdio.h>`**: run `xcode-select --install` or set `SDKROOT=$(xcrun --show-sdk-path)`.

## License and third-party code

Your solution is yours. The test harness uses [doctest](https://github.com/doctest/doctest)
2.5.3 (MIT, Copyright (c) 2016-2023 Viktor Kirilov), vendored unmodified as
`tests/support/doctest.h`; its license is `tests/support/doctest.LICENSE.txt`
and the provenance is in `tests/support/THIRD_PARTY.md`.

<!-- maintainer:begin -->
---

## Maintainers

This section is removed together with `solution/` and `ci.sh` when the template
repository is extracted.

- `-DCPPATLAS_SOLUTION=ON` builds the tests against
  `solution/include/my/execution/*.hpp` (the reference solution) instead of
  `include/my/execution/*.hpp`; `-DCPPATLAS_SOLUTION_DIR=<dir>` points it at
  another copy (the mutants leg uses that):
  `CPPATLAS_CMAKE_ARGS="-DCPPATLAS_SOLUTION=ON" ./cppatlas test 9`.
- `./ci.sh` runs every stage (and the harness selftest) against the reference
  solution under GCC and Clang, in the `debug` and `asan-ubsan` presets;
  checks that the starter fails every stage with only preflight
  `static_assert`s; builds every broken variant in `solution/mutants.txt` and
  requires its target stage to fail and the earlier ones to pass; runs stages
  4, 7 and 8 twenty times each under the sanitizers; runs the solution and the
  `race_*` mutants under ThreadSanitizer (`tsan` preset; skipped where the
  toolchain has no working TSan, e.g. GCC and Homebrew LLVM on macOS: use
  `CI_COMPILERS=/usr/bin/clang++` there); and smoke-tests `./cppatlas test`.
  `./ci.sh --help` lists the options; logs go to `build/ci/`.
- `scripts/export-template.sh <outdir>` writes the learner template tree (no
  `solution/`, `ci.sh` or maintainer blocks; `.cppatlas.json` reset to stage 1)
  for the `eulerkochy/cpp-execution-challenge` repository.
- Adding a stage test: see `tests/support/README.md`.
<!-- maintainer:end -->
