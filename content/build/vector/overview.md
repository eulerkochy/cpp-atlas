## What you will build

You will write `my::vector<T>`, a dynamic array with a single template parameter and no allocator parameter, in one header: `include/my/vector.hpp`. By the last stage it supports geometric growth, `reserve`, copy and move, `emplace_back`, the strong exception guarantee on reallocation, contiguous iterators and `insert`/`erase` in the middle of the buffer.

Nothing in the challenge is exotic. That is the point: `std::vector` is the smallest container that forces you to confront the whole object model at once.

## Why vector

A vector separates storage from objects. `capacity()` bytes exist long before the first element does, and elements are constructed and destroyed one at a time inside that storage. Getting this right means understanding object lifetime, not just memory management: which objects are alive, who destroys them, and what happens when a constructor throws halfway through.

Three ideas recur across the stages:

- **Lifetime.** You never default-construct elements you do not have. You construct in place, destroy exactly once, and release storage last.
- **Move semantics.** Growing the buffer relocates every element. Whether that is a copy or a move, and whether it may throw, decides which guarantees you can offer.
- **Exception safety.** `push_back` has the strong guarantee when it reallocates. Building that guarantee out of a throwing copy constructor is the hardest and most instructive part of the challenge.

## How it works

Each stage has a page on this site describing the task, what the tests check, hints, common traps and a pointer to how the three major standard libraries solve the same problem.

1. Read the stage page and add the described members to `include/my/vector.hpp`.
2. Run `./cppatlas submit`. It sends your header to the grader at run.cppatlas.com, prints a live `[tester::#N]` log, and stops at the first failing stage.
3. When the stage passes, `.cppatlas.json` advances to the next one. Commit it and move on. Earlier stages are graded again each time, so a regression shows up immediately.

Grading needs only `curl` and `python3` or `jq` on your machine. No local compiler is required. The grader builds with GCC 16.2 or Clang 21 in C++23 mode, optionally under AddressSanitizer and UndefinedBehaviorSanitizer.

The tests count constructions, copies, moves and destructions of instrumented element types, so a leak, a double destroy or an unnecessary copy is a failure, not a silent inefficiency.

## Fairness

The same test suite compiles and passes against `std::vector` when you configure with `-DUSE_STD=ON`. Every assertion therefore checks behavior that the standard guarantees for a conforming implementation. If a test fails on your vector, the standard says your vector is wrong, not merely different from libstdc++. Stage pages mark where a behavior is an implementation choice (such as the growth factor) and the tests deliberately do not depend on it.

## Setup

Start with the [setup page](/build/vector/setup): it gets the template repository, the `./cppatlas submit` loop and the GitHub App working before you write any C++, and covers running the tests locally.
