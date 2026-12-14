# Build your own allocator and memory resources

Eight test-driven stages that take you from a ten-line allocator to
`allocator_traits`, an allocator-aware list with correct propagation on copy,
move and swap, and your own `std::pmr`: `polymorphic_allocator`, a monotonic
arena and a pool resource. A doctest suite tells you what to fix next, and it
counts every allocation, construction and deallocation to do it.

Guide and stage pages: <https://cppatlas.com/build/allocators>. Grading is remote by
default (`./cppatlas submit`); running the tests locally is optional.

You edit four headers in **`include/my/`**:

| Header | Stages | What goes in it |
|--------|--------|-----------------|
| `allocator.hpp` | 1-2 | `my::allocator<T>` |
| `allocator_traits.hpp` | 3 | `my::allocator_traits<A>` |
| `forward_list.hpp` | 4-5 | `my::forward_list<T, A>`, an allocator-aware singly linked list |
| `memory_resource.hpp` | 6-8 | `new_delete_resource()`, `null_memory_resource()`, `polymorphic_allocator<T>`, `monotonic_buffer_resource`, `pool_options`, `unsynchronized_pool_resource` |

Everything else is the harness. If you get stuck, the reference solution is public at
<https://github.com/eulerkochy/cpp-atlas/tree/main/challenges/allocators/solution>.
Try each stage on your own first: the stage page's hints and the failure
messages are meant to get you there.

## Stages

| # | Stage | Spec |
|---|-------|------|
| 1 | A minimal allocator | <https://cppatlas.com/build/allocators/minimal-allocator> |
| 2 | Over-aligned types and size overflow | <https://cppatlas.com/build/allocators/alignment-and-limits> |
| 3 | allocator_traits | <https://cppatlas.com/build/allocators/allocator-traits> |
| 4 | An allocator-aware list | <https://cppatlas.com/build/allocators/node-container> |
| 5 | Copy, move, swap and propagation | <https://cppatlas.com/build/allocators/propagation> |
| 6 | memory_resource and polymorphic_allocator | <https://cppatlas.com/build/allocators/polymorphic-allocator> |
| 7 | A monotonic arena | <https://cppatlas.com/build/allocators/monotonic-arena> |
| 8 | A pool resource | <https://cppatlas.com/build/allocators/pool-resource> |

`./cppatlas stages` prints the same list with links.

## Quick start

1. **Use this template.** Click **Use this template** on
   <https://github.com/eulerkochy/cpp-allocators-challenge>
   (or go to
   <https://github.com/new?template_name=cpp-allocators-challenge&template_owner=eulerkochy>)
   to create your own copy.
2. **Clone it** (or open it in a Codespace).
3. **Run `./cppatlas submit`.** For stage 1, first uncomment the marked lines in
   `include/my/allocator.hpp` (see
   <https://cppatlas.com/build/allocators/minimal-allocator>). The command sends your
   four headers to the grader at <https://run.cppatlas.com>, prints a live
   `[tester::#N]` log, and when the stage passes advances `.cppatlas.json` to
   the next stage. Commit that file.
4. **Install the GitHub App.** Go to
   <https://github.com/apps/c-atlas-grader/installations/new>. Choosing "All
   repositories" is safe: repositories without a `.cppatlas.json` are ignored.
   Or pick just this repository.
5. **Push.** From then on, `git push` also grades your commit and posts a check
   named `cppatlas / allocators` on it.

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
2. Edit the header the stage page names (stages 1-2: `allocator.hpp`, 3: `allocator_traits.hpp`, 4-5: `forward_list.hpp`, 6-8: `memory_resource.hpp`).
3. Run `./cppatlas submit`.

`./cppatlas submit` grades stages 1 through your **current stage** and **stops
at the first failing stage**, so earlier stages act as regression tests while
you work on later ones. The starter headers compile but are deliberately
incomplete; stage 1 fails until you uncomment its lines.

### Your progress: `.cppatlas.json`

The file `.cppatlas.json` at the repository root records which stage you are on:

```json
{"challenge":"allocators","stage":1}
```

When stages 1..*stage* all pass, `./cppatlas submit` advances the file and tells you
which stage is next and where its page is.

**Commit the file after it advances** (`git add .cppatlas.json`). The GitHub App
reads the stage from that file at the pushed commit and grades stages
1..*stage*, so a push is green when your current stage passes. Explicit forms
(`--stage 3`, `./cppatlas test 3`, `--only 3`) never change the file. The file
must exist and `stage` must be 1 to 8, otherwise `./cppatlas` reports a clear
error. Once stage 8 passes you are done.

### Reading a failure

There are two kinds, and the log tells you which.

**A compile failure with a bullet list.** Each stage's tests check, before
compiling the test bodies, that your class has the members the stage needs. A
missing member is reported as one bullet instead of a wall of template errors:

```
stage 3 ✗ allocator-traits (does not compile)

  Your allocator code is missing something this stage needs:
    - stage 3 (allocator-traits): my::allocator_traits<A> needs `using pointer = ...;`.
```

Add exactly that member. If real compiler errors from your own code appear,
they are listed first ("fix these first"); they can be the reason a member
looks missing.

**A runtime diagnostic.** Your code compiled but a check failed. The message
names the test case, the line, the values, and a hint about what the check
means:

```
stage_04.cpp:121: ERROR: CHECK( wrong_type == 0 ) is NOT correct!
  values: CHECK( 10 == 0 )
  logged: the list allocated through CountingAlloc<Tracked> itself (objects of 16 bytes; sizeof(Tracked) is 16).
-> a node holds the element AND the next pointer. Rebind: ...
```

The harness replaces the global `operator new`/`operator delete` and
records every allocation; the test allocators keep a ledger of every block
(which allocator made it, for how many objects of which type); the test memory
resources check every `deallocate(p, bytes, alignment)` against the matching
`allocate`. So a leak, a block freed through the wrong allocator, a sized or
aligned `delete` that does not match its `new`, a double destroy or an
unnecessary copy is reported as a failure with the details. A crash prints the stage and test
case and suggests the sanitizer run. The last line links to the spec page for
the failing stage.

### Sanitizers

```
./cppatlas submit --sanitize
```

`--sanitize` grades with AddressSanitizer and UndefinedBehaviorSanitizer. Use
it from stage 4 onward and whenever a stage crashes: a double free, an
out-of-bounds write past a block, a read of a destroyed element or a
misaligned object becomes an immediate, precisely located report instead of a mystery crash three
tests later. It is slower, so use the plain run for the quick loop.

## Optional: run the tests locally

Remote grading is the default. Running the suite on your own machine is a
faster loop and lets you use a debugger, but it needs a toolchain
(see [Requirements](#requirements)). The commands below are only for local
testing.

```
./cppatlas doctor            # checks cmake, ninja, compilers, C++23 and sanitizer probes
./cppatlas test              # stages 1..current stage; advances when they pass
./cppatlas test --no-advance # same, but leave .cppatlas.json alone
./cppatlas test 3            # stages 1..3 (never advances)
./cppatlas test --only 3     # just stage 3 (never advances)
./cppatlas test -v           # full compiler / test output
./cppatlas test --preset asan-ubsan
./cppatlas stages            # list stages and spec links
./cppatlas clean             # delete build/
```

`./cppatlas doctor` compares your tools with the grader's versions and prints
warnings. It never fails hard, and you do not need it for `submit`. A stage
that runs longer than 30 s locally is killed and the test case it was in is
named (usually an infinite loop; change the limit with `CPPATLAS_TIMEOUT=60`).

### Option A: dev container / GitHub Codespaces (recommended)

Open the repository in a Codespace, or in VS Code run "Dev Containers: Reopen
in Container". You get GCC 16.2, Clang 21, CMake, Ninja, ccache, gdb and lldb,
with the sanitizers working. The first build is done for you.

```
./cppatlas test
```

Default compiler in the container is GCC 16.2 (`CXX=g++`). To use Clang for a
run: `CXX=clang++-21 ./cppatlas test`. Each compiler keeps its own build
directory, so switching is cheap. Both compilers use GCC 16.2's libstdc++, so
they see the same C++23 standard library.

### Option B: your own machine

You need bash, CMake, Ninja and a C++23 compiler (see [Requirements](#requirements)).

```
./cppatlas doctor
./cppatlas test
```

## Plain CMake and CTest (local)

`./cppatlas test` is a thin wrapper. The same thing by hand:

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

Plain CMake builds into `build/<preset>`; `./cppatlas test` uses one directory per compiler, such as `build/debug-g++-16`. Pick a compiler with
`CXX=clang++-21 cmake --preset debug` (on macOS with Homebrew: `CXX=$(brew --prefix llvm)/bin/clang++`) (use a fresh build directory when you
change it). Targets are `stage_01` ... `stage_08`; the `harness-selftest` test
checks the harness itself and does not depend on your code.

## Are the tests fair?

The same suite compiles and passes against `std::allocator`,
`std::allocator_traits`, `std::forward_list` and `std::pmr`, with both
libstdc++ (GCC 16.2) and libc++ (Clang 21):

```
CPPATLAS_CMAKE_ARGS="-DUSE_STD=ON" ./cppatlas test
```

(`--preset asan-ubsan` works too. This runs locally.) So every assertion checks behavior the
standard guarantees. If a test fails on your code, your code is wrong, not
merely different from libstdc++. Implementation choices such as an arena's
block sizes and growth factor, a pool's size classes and chunk sizes, or the
exact numbers `pool_options` are rounded to are deliberately not asserted:
the tests check counts and bounds ("O(log N) upstream calls", "far fewer than
10000") instead.
`CPPATLAS_CMAKE_ARGS` is meant for this kind of check; leave it unset normally.

## Requirements

Only for local testing (`./cppatlas test`). `./cppatlas submit` needs just `curl` and `python3` or `jq`.

- bash (the `./cppatlas` script is bash 3.2 compatible)
- CMake 3.25 or newer (`CMakeLists.txt` requires 3.23; `CMakePresets.json` uses preset schema version 6, which needs 3.25)
- Ninja
- A C++23 compiler and standard library. The verified ones are **GCC 16.2** and **Clang 21**; older compilers are unsupported.
- Optional: ccache (used automatically if found)

What has actually been run: GCC 16.2 and Clang 21 (with GCC 16.2's libstdc++) in
the dev container (Debian 13), and Homebrew GCC 16.2 and LLVM 21 on macOS.

## Supported environments

| Tier | Environment | Status |
|------|-------------|--------|
| 1 | Dev container / Codespaces (Debian 13, GCC 16.2 default + Clang 21, ASan, UBSan, LSan) | Fully supported. Matches the grader's toolchain. |
| 2 | macOS with Homebrew GCC 16.2 or LLVM 21 | Supported. No LeakSanitizer on macOS (the harness's live-object counter still catches leaked elements). |
| 3 | Windows with MSVC | Best effort. Needs a Visual Studio release whose MSVC accepts `/std:c++latest` (C++23 preview) for this code; no UBSan; use the `debug` preset only. The dev container or WSL is recommended. |

macOS notes: Apple's bundled clang can lag in C++23 library support, so use
Homebrew LLVM (`CXX=/opt/homebrew/opt/llvm/bin/clang++ ./cppatlas test`) or
Homebrew GCC (`CXX=g++-16`). Some Homebrew LLVM releases (seen with 21.1.2 on
macOS 26/27) ship an AddressSanitizer runtime that hangs during start-up. The
build detects this at configure time and, if so, links Apple's sanitizer
runtime instead and prints a `WORKAROUND` line (see `cmake/Sanitizers.cmake`).
Nothing for you to do.

On Windows, `./cppatlas` needs a bash (Git Bash or WSL) and the
`debug` preset uses Ninja, so run it from a "Developer Command Prompt" shell
where `cl` is on `PATH`. This path is not routinely tested.

## Trace output (optional)

Set `CPPATLAS_TRACE` to a file path (or `-` for stderr) and run a stage
executable directly to get a JSON Lines log of every construct, copy, move and
destroy of the instrumented element types, with object ids and addresses:

```
CPPATLAS_TRACE=trace.jsonl ./build/debug/stage_03
```

Handy for seeing exactly which element was destroyed twice. Off by default;
`*.jsonl` is git-ignored.

## Grading on push, and the manual workflow

Installing the GitHub App (step 4 of the quick start) grades every `git push`
on repositories that have a `.cppatlas.json`. The app reads `.cppatlas.json` and
the four `include/my/*.hpp` headers at the pushed commit, grades stages 1..*stage*, and
posts a check run named `cppatlas / allocators` on the commit. Remember to commit
`.cppatlas.json` after it advances, otherwise the push is graded on the old
stage.

`.github/workflows/test.yml` is a manual fallback for people who do not install
the App. It runs only when you start it (Actions tab, then "tests", then "Run
workflow"), reads your stage from `.cppatlas.json`, and runs stages 1..*stage*
with `./cppatlas test <stage>` inside the dev container image, for GCC 16.2 and
Clang 21, with the `debug` and `asan-ubsan` presets. It writes a progress
summary on the run page.

## Troubleshooting

- **`cmake not found` / `ninja not found`**: install them (`brew install cmake ninja`, `apt install cmake ninja-build`), or use the dev container.
- **CMake configure fails with a preset or version error**: your CMake is older than 3.25. Upgrade it (`pip install cmake`, Homebrew, or the Kitware apt repo).
- **Errors that mention concepts, `<ranges>` or `std::construct_at` in code you did not write**: your compiler or standard library may be too old for C++23. Check `$CXX --version` against [Requirements](#requirements) and pick another with `CXX=...`.
- **A stage "did not finish within 30s"**: an infinite loop. The message names the test case. Typical cause: a free list whose last block points back at an earlier one, or a block list that is never advanced.
- **Switched compiler or options and see odd results**: run `./cppatlas clean`. (Different `CXX` values already use separate build directories.)
- **ASan fails to start inside a container with a ptrace/permission error**: the container needs `--cap-add=SYS_PTRACE --security-opt seccomp=unconfined`; the provided devcontainer sets both.
- **Homebrew LLVM 21 on the macOS 27 SDK fails to compile `<cmath>` / `<random>` (`INFINITY` / `NAN` undefined)**: the SDK's `math.h` expects a `float.h` feature this LLVM build lacks. Use `g++-16` or the dev container for code that includes those headers.
- **Homebrew GCC on macOS, `asan-ubsan`**: GCC's UBSan `vptr` check crashes inside the system C++ ABI library whenever a standard exception is caught, so `cmake/Sanitizers.cmake` turns that one check off for GCC on macOS. ASan and the other UBSan checks stay on.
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

- `-DCPPATLAS_SOLUTION=ON` builds the tests against `solution/include/my/*.hpp`
  (the private reference solution) instead of `include/my/*.hpp`. It is
  mutually exclusive with `-DUSE_STD=ON`:
  `CPPATLAS_CMAKE_ARGS="-DCPPATLAS_SOLUTION=ON" ./cppatlas test`.
- `./ci.sh` runs every stage (and the harness selftest) against the reference
  solution and against the standard library (libstdc++ with GCC, libc++ with
  Homebrew Clang), under GCC and Clang, in the `debug` and
  `asan-ubsan` presets; checks that the starter fails cleanly (stages 1-2 at run
  time, stages 3-8 with only preflight `static_assert`s); runs the solution's
  fuzzer (`solution/tests/fuzz.cpp`: lists against `std::forward_list`, pool and
  arena under random traffic) under ASan/UBSan; and smoke-tests `./cppatlas test`.
  Run it before changing any test. `./ci.sh --quick` is debug only,
  `./ci.sh --only solution,std,starter,fuzz,smoke` picks legs,
  `CI_COMPILERS="g++-16 clang++"` picks compilers (`CI_DOCKER_COMPILERS` with `--docker`), and `./ci.sh --docker` runs it
  inside the dev container image (Linux, GCC 16.2 + Clang 21). `./ci.sh --help`
  lists everything; logs go to `build/ci/`.
- `scripts/export-template.sh <outdir>` writes the learner template tree (no
  `solution/`, `ci.sh` or maintainer blocks; `.cppatlas.json` reset to stage 1)
  for the `eulerkochy/cpp-allocators-challenge` repository. Blocks between
  `maintainer:begin` / `maintainer:end` marker lines are stripped from the copy.
- Adding a stage test: see `tests/support/README.md`.
- The dev container image is pinned to the `gcc:16.2` tag (Debian 13) plus
  LLVM 21 from apt.llvm.org (key fingerprint checked at build time); pinning by
  digest is a follow-up. The manual workflow `.github/workflows/test.yml` builds that same Dockerfile. Its Actions are pinned
  to major versions; pin to SHAs for stricter supply-chain control.
<!-- maintainer:end -->
