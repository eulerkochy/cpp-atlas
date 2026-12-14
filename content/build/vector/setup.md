Do this once, before stage 1. Every later stage assumes the loop below already works, so a broken setup shows up here instead of in the middle of a C++ bug.

You are set up when:

- you have your own copy of the template repository, cloned locally or open in a Codespace;
- `./cppatlas submit` runs and prints a `[tester::#1]` log from the grader;
- `.cppatlas.json` is committed, and (if you installed the GitHub App) a push shows a `cppatlas / vector` check on the commit.

## Get the repository

1. **Use the template.** Open [eulerkochy/cpp-vector-challenge](https://github.com/eulerkochy/cpp-vector-challenge) and click **Use this template**, or [create your copy directly](https://github.com/new?template_name=cpp-vector-challenge&template_owner=eulerkochy).
2. **Clone it** (or open it in a Codespace).
3. **Run `./cppatlas submit`.** For stage 1, first uncomment the marked lines in `include/my/vector.hpp`; the [stage 1 page](/build/vector/empty-vector) shows which. The command prints the tester log and, when the stage passes, advances `.cppatlas.json` to the next stage. Commit that file.
4. **Install the GitHub App.** [Install c-atlas-grader](https://github.com/apps/c-atlas-grader/installations/new) on your account and choose **Only select repositories**, then pick your challenge repository. The app asks for three repository permissions: Contents (read-only, to fetch the files it grades at the pushed commit), Checks (read and write, to post the result) and Metadata (read-only, required by GitHub). It has no account permissions and listens only to push events. Submitted files and results are kept in memory only, for 15 minutes after a run finishes; there is no database.
5. **Push.** From then on, `git push` also grades your commit and posts a check named `cppatlas / vector` on it.

```
git clone https://github.com/<you>/<your-copy>
cd <your-copy>
./cppatlas submit                        # grade stages 1..your current stage, advance on pass
./cppatlas submit --stage 3              # grade stages 1..3 (never advances)
./cppatlas submit --compiler clang       # gcc (default) or clang
./cppatlas submit --sanitize             # AddressSanitizer + UndefinedBehaviorSanitizer
./cppatlas help
```

Your progress lives in `.cppatlas.json` at the repository root, for example `{"challenge":"vector","stage":1}`. The App reads that file and `include/my/vector.hpp` at the pushed commit and grades stages 1..current, so commit `.cppatlas.json` after it advances.

If you would rather not install the App, `./cppatlas submit` alone is enough, and the repository also ships a manual GitHub Actions workflow (Actions tab, then "tests", then "Run workflow").

If you get stuck, the [reference solution](https://github.com/eulerkochy/cpp-atlas/tree/main/challenges/vector/solution) is public. Try the stage's hints first.

## Optional: run the tests locally

Remote grading is the default. Running the suite on your own machine is a faster loop if you have a toolchain, and it is the only way to attach a debugger. `./cppatlas test` runs the same stages locally, and `./cppatlas doctor` checks your tools against the grader's versions. It is only needed for local testing.

```
./cppatlas doctor        # checks cmake, ninja, compilers, a C++23 probe, a sanitizer probe
./cppatlas test          # runs stages 1..your current stage, stops at the first failure
./cppatlas test 3        # run stages 1..3 (explicit stage numbers never advance your progress)
./cppatlas test --preset asan-ubsan
```

When every stage up to the current one passes, `./cppatlas test` advances `.cppatlas.json` the same way `submit` does.

### Requirements

- CMake 3.25 or newer
- Ninja
- A C++23 compiler: GCC 16.2 or Clang 21

Supported environments, in order of preference:

1. **Tier 1: devcontainer.** The provided `.devcontainer` has GCC 16.2 (the default) and Clang 21 installed. This is the reference environment, and it matches the grader's toolchain.
2. **Tier 2: macOS.** Homebrew GCC 16.2 or LLVM 21. Apple's bundled Clang may lag behind in C++23 library support. macOS has no LeakSanitizer, but the tester's own allocation tracking still reports leaked buffers there.
3. **Tier 3: Windows/MSVC.** Best effort. No UBSan; use the `debug` preset (the devcontainer or WSL is recommended).

### Running tests

Tests use doctest, with one executable per stage. Besides `./cppatlas`, you can drive CTest directly:

```
cmake --preset debug
cmake --build --preset debug --target stage_03
ctest --preset debug -L stage-03
```

Build one stage at a time: later stages' tests check at compile time for members you have not written yet, so a full `cmake --build` fails until every stage compiles.

The `asan-ubsan` preset builds with AddressSanitizer and UndefinedBehaviorSanitizer. Run it from stage 2 onward: it turns double frees, leaks, out-of-bounds access and misaligned storage into immediate failures, which is exactly the feedback a hand-written container needs.

To check a test against the reference behavior, run the same tests against `std::vector`:

```
CPPATLAS_CMAKE_ARGS="-DUSE_STD=ON" ./cppatlas test
```
