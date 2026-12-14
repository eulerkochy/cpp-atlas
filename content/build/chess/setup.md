Do this once, before stage 1. Every later stage assumes the loop below already works, so a broken setup shows up here instead of in the middle of a C++ bug.

You are set up when:

- you have your own copy of the template repository, cloned locally or open in a Codespace;
- `./cppatlas submit` runs and prints a `[tester::#1]` log from the grader;
- `.cppatlas.json` is committed, and (if you installed the GitHub App) a push shows a `cppatlas / chess` check on the commit.

## Get the repository

1. **Use the template.** Open [eulerkochy/cpp-chess-challenge](https://github.com/eulerkochy/cpp-chess-challenge) and click **Use this template**, or [create your copy directly](https://github.com/new?template_name=cpp-chess-challenge&template_owner=eulerkochy).
2. **Clone it** (or open it in a Codespace).
3. **Run `./cppatlas submit`.** Implement stage 1 in `include/chess/position.hpp`, then submit. When stage 1 passes, `.cppatlas.json` advances to stage 2; commit that file.
4. **Install the GitHub App.** [Install c-atlas-grader](https://github.com/apps/c-atlas-grader/installations/new) on your account and choose **Only select repositories**, then pick your challenge repository. The app asks for three repository permissions: Contents (read-only, to fetch the files it grades at the pushed commit), Checks (read and write, to post the result) and Metadata (read-only, required by GitHub). It has no account permissions and listens only to push events. Submitted files and results are kept in memory only, for 15 minutes after a run finishes; there is no database.
5. **Push.** From then on, `git push` grades your commit automatically and posts a `cppatlas / chess` check on it.

```
git clone https://github.com/<you>/<your-copy>
cd <your-copy>
./cppatlas submit                        # grade stages 1..your current stage, advance on pass
./cppatlas submit --stage 5              # grade stages 1..5 (never advances)
./cppatlas submit --compiler clang       # gcc (default) or clang
./cppatlas submit --sanitize             # AddressSanitizer + UndefinedBehaviorSanitizer
./cppatlas help
```

Your progress lives in `.cppatlas.json` at the repository root, for example `{"challenge":"chess","stage":1}`. If you prefer not to install the GitHub App, `./cppatlas submit` alone is enough, and the repository also includes a manual GitHub Actions workflow under the Actions tab.

If you get stuck, the [reference solution](https://github.com/eulerkochy/cpp-atlas/tree/main/challenges/chess/solution) is public. Try each stage's hints and gotchas first.

## Optional: run the tests locally

Remote grading is the default, while running locally gives you a faster edit-test loop, debugger access, and a `release` build for sliding benchmarks, Perft, and search.

```
./cppatlas doctor                        # checks cmake, ninja, compilers, C++23 & sanitizer probes
./cppatlas test                          # runs stages 1..your current stage, stops on failure
./cppatlas test 5                        # runs stages 1..5 (does not advance progress)
./cppatlas test --preset asan-ubsan      # AddressSanitizer + UndefinedBehaviorSanitizer
./cppatlas test --preset release         # -O3 build for Perft and search
./cppatlas bench                         # builds & runs bench/sliding_bench.cpp in release mode
./cppatlas run                           # builds and launches chess_engine interactively
```

When every stage up to the current one passes, `./cppatlas test` advances `.cppatlas.json` the same way `submit` does.

### Requirements

- CMake 3.25 or newer
- Ninja
- A C++23 compiler: GCC 16.2 or Clang 21

Supported environments, in order of preference:

1. **Tier 1: devcontainer.** The `.devcontainer` ships GCC 16.2 and Clang 21 and matches the grader environment.
2. **Tier 2: macOS.** Homebrew GCC 16.2 or LLVM 21. Apple's bundled Clang may trail on C++23 headers such as `<expected>`.
3. **Tier 3: Windows/MSVC.** Best effort via the `debug` preset; WSL or the devcontainer is recommended for sanitizers.

### Running tests with CMake directly

Tests use doctest with one executable per stage (`stage_01` through `stage_09`), plus `magic_gen`, `chess_bench`, and the `chess_engine` UCI binary:

```
cmake --preset debug
cmake --build --preset debug
ctest --preset debug -L stage-05
```

Use `--preset asan-ubsan` while building stages 3–9 to catch out-of-bounds square indexing (`SQ_NONE == 64`!), uninitialized fields, and UB immediately, and `--preset release` when running `./cppatlas bench`, benchmarking Perft, or playing games with `chess_engine`.
