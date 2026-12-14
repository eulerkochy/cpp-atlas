## What you will build

You will write the core of a small coroutine library in four headers under `include/my/`, using nothing but `<coroutine>`:

| Header | Stages | What it is |
|--------|--------|------------|
| `generator.hpp` | 1-3 | `my::generator<T>`: a lazy sequence you fill with `co_yield` and read with range-for |
| `task.hpp` | 4-6 | `my::task<T>`: a lazy, move-only unit of async work you `co_await` |
| `sync_wait.hpp` | 7 | `my::sync_wait(task)`: block an ordinary thread until a task finishes, wherever it finishes |
| `when_all.hpp` | 8 | `my::when_all(tasks...)`: start several tasks, wait for all of them, collect their results |

By the last stage this works, in constant stack space and with every coroutine frame freed exactly once:

```cpp
my::task<int> fetch(int id);              // may finish on another thread

my::task<int> total() {
    auto [a, b, c] = co_await my::when_all(fetch(1), fetch(2), fetch(3));
    co_return a + b + c;
}

int main() { return my::sync_wait(total()); }
```

## Why coroutines

C++20 coroutines are a language feature with almost no library. The compiler rewrites a function that uses `co_await`, `co_yield` or `co_return` into a state machine with a heap-allocated frame, and then asks *your* types what to do at every step: what the caller gets back, whether to start running, where a value goes, who runs next, who frees the frame. Writing those types is the only way to really see the machinery, and it is what library authors do.

Three ideas recur across the stages:

- **Ownership of the frame.** A coroutine frame is a heap object with no owner until you give it one. Somebody must call `destroy()` exactly once, also when the coroutine is abandoned half-way, and never while it is running. Every test checks that every frame it created was freed.
- **Who runs next.** Suspending is cheap; deciding what resumes, when, and on which thread is the whole design. A continuation, a symmetric transfer, a condition variable and an atomic countdown are four answers to the same question.
- **Values and exceptions crossing a suspension.** A `co_yield` operand, a `co_return` value and an exception all have to outlive the point where the coroutine produced them and reach whoever is waiting, moved and not copied.

## How it works

Each stage has a page on this site describing the task, what the tests check, hints, common traps and pointers to how real libraries (libstdc++ `std::generator`, cppcoro, stdexec) solve the same problem.

1. Read the stage page and edit the header it names.
2. Run `./cppatlas submit`. It sends your four headers to the grader at run.cppatlas.com, prints a live `[tester::#N]` log, and stops at the first failing stage.
3. When the stage passes, `.cppatlas.json` advances to the next one. Commit it and move on. Earlier stages are graded again each time, so a regression shows up immediately.

Grading needs only `curl` and `python3` or `jq` on your machine. No local compiler is required. The grader builds with GCC 16.2 or Clang 21 in C++23 mode, optionally under AddressSanitizer and UndefinedBehaviorSanitizer.

The tester is built for coroutine bugs:

- **Frame leaks.** It replaces `operator new` and reports every allocation made during a test, on any thread, that was not freed by its end. A leaked frame is reported with its size.
- **Copies and lifetimes.** Instrumented value types count constructions, copies, moves and destructions, so an extra copy of a result, a double destroy or a local that never died is a failure, not a silent inefficiency.
- **Hangs.** A watchdog stops any test case that runs longer than 8 seconds and names it. A continuation that is never resumed, or a lost wakeup in `sync_wait`, fails like any other check.
- **Stack depth.** Stage 6 measures how far the stack grows over 2000 `co_await`s before it runs a million, so a missing symmetric transfer is reported with numbers, not a segfault.
- **Threads.** Stages 7 and 8 resume coroutines on other threads, many times per test; the reference CI runs them twenty times in a row under the sanitizers.

## Fairness

Stages 1-3 compile and pass against C++23's `std::generator` when you configure with `-DUSE_STD=ON` (with a standard library that has `<generator>`, such as libstdc++ 14 or newer). Those assertions therefore check behavior the standard guarantees. There is no standard `task`, `sync_wait` or `when_all` yet (`std::execution` arrives in C++26 and works differently), so stages 4-8 test the behavior their pages specify, which follows the established designs (cppcoro, folly, libunifex) rather than one library's details. Where an implementation choice is free, such as the thread a `when_all` parent resumes on, the tests do not depend on it.

## Setup

Start with the [setup page](/build/coroutines/setup): it gets the template repository, the `./cppatlas submit` loop and the GitHub App working before you write any C++, and covers running the tests locally.
