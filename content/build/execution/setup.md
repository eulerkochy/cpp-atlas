Do this once, before stage 1. Every later stage assumes the loop below already works, so a broken setup shows up here instead of in the middle of a C++ bug.

You are set up when:

- you have your own copy of the template repository, cloned locally or open in a Codespace;
- `./cppatlas submit` runs and prints a `[tester::#1]` log from the grader;
- `.cppatlas.json` is committed, and (if you installed the GitHub App) a push shows a `cppatlas / execution` check on the commit.

## Get the repository

1. **Use the template.** Open [eulerkochy/cpp-execution-challenge](https://github.com/eulerkochy/cpp-execution-challenge) and click **Use this template**.
2. **Clone it** (or open it in a Codespace).
3. **Run `./cppatlas submit`.** It prints the tester log and, when the stage passes, advances `.cppatlas.json` to the next stage. Commit that file.
4. **Install the GitHub App.** [Install c-atlas-grader](https://github.com/apps/c-atlas-grader/installations/new) on your account and choose **Only select repositories**, then pick your challenge repository. The app asks for three repository permissions: Contents (read-only, to fetch the files it grades at the pushed commit), Checks (read and write, to post the result) and Metadata (read-only, required by GitHub). It has no account permissions and listens only to push events. Submitted files and results are kept in memory only, for 15 minutes after a run finishes; there is no database.
5. **Push.** From then on, `git push` also grades your commit and posts a check named `cppatlas / execution` on it.

```
./cppatlas submit                        # grade stages 1..your current stage, advance on pass
./cppatlas submit --stage 3              # grade stages 1..3 (never advances)
./cppatlas submit --compiler clang       # gcc (default) or clang
./cppatlas submit --sanitize             # AddressSanitizer + UndefinedBehaviorSanitizer
./cppatlas help
```

Your progress lives in `.cppatlas.json` at the repository root, for example `{"challenge":"execution","stage":1}`.

If you get stuck, the [reference solution](https://github.com/eulerkochy/cpp-atlas/tree/main/challenges/execution/solution) is public. Try the stage's hints first.

## Optional: run the tests locally

```
./cppatlas doctor        # checks cmake, ninja, compilers, a C++23 probe, a sanitizer probe
./cppatlas test          # runs stages 1..your current stage, stops at the first failure
./cppatlas test 3        # run stages 1..3 (explicit stage numbers never advance your progress)
./cppatlas test --preset asan-ubsan
```

You need CMake 3.25 or newer, Ninja, and GCC 16.2 or Clang 21. The provided `.devcontainer` has both compilers and matches the grader. On macOS, Homebrew GCC 16.2 or LLVM 21 work. Windows/MSVC is not supported; use the devcontainer or WSL.
