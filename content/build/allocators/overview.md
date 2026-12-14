## What you will build

You will write four headers in `include/my/`:

- `allocator.hpp`: `my::allocator<T>`, a complete standard allocator (stages 1-2).
- `allocator_traits.hpp`: `my::allocator_traits<A>`, the adapter every container talks to (stage 3).
- `forward_list.hpp`: `my::forward_list<T, A>`, a singly linked list that is allocator-aware the way the standard containers are (stages 4-5).
- `memory_resource.hpp`: your own `std::pmr`: `new_delete_resource()`, `null_memory_resource()`, `polymorphic_allocator<T>`, `monotonic_buffer_resource` and `unsynchronized_pool_resource` (stages 6-8).

By the last stage a list of strings lives on your pool, which lives on your arena, which lives on a stack buffer, and the whole thing makes zero calls to the global `operator new`.

## Why allocators

An allocator answers one question for a container: where does memory come from, and who gets it back? The C++ answer has two layers, and this challenge builds both.

- **The template layer** (`std::allocator`, `std::allocator_traits`). The allocator is part of the container's type. `allocator_traits` supplies every member the allocator leaves out, and the `propagate_on_container_*` traits decide whether an allocator travels with the contents when a container is copied, moved or swapped. Getting those rules wrong does not fail to compile; it frees memory through an allocator that did not allocate it.
- **The polymorphic layer** (`std::pmr`). One allocator type, `polymorphic_allocator`, holds a pointer to a `memory_resource`, so containers that use different strategies still have the same type. Uses-allocator construction passes the resource down, so a string inside a list gets the list's arena too. Arenas and pools are where custom allocation actually pays off: allocation becomes a pointer bump or a free-list pop, and deallocation can be free.

Three ideas recur across the stages:

- **Storage is not objects.** `allocate` returns raw bytes. Constructing and destroying the objects in them is a separate step, done through `allocator_traits` so the allocator can take part.
- **Every block goes back where it came from,** with the same size and alignment. The harness checks this for every block, for allocators and for memory resources alike.
- **What the standard leaves open stays open.** Block sizes, growth factors and size classes are your choice. The tests check counts and bounds, never exact values.

## How it works

Each stage has a page on this site describing the task, what the tests check, hints, common traps and a pointer to how the three major standard libraries solve the same problem.

1. Read the stage page and edit the header it names.
2. Run `./cppatlas submit`. It sends your four headers to the grader at run.cppatlas.com, prints a live `[tester::#N]` log, and stops at the first failing stage.
3. When the stage passes, `.cppatlas.json` advances to the next one. Commit it and move on. Earlier stages are graded again each time, so a regression shows up immediately.

Grading needs only `curl` and `python3` or `jq` on your machine. No local compiler is required. The grader builds with GCC 16.2 or Clang 21 in C++23 mode, optionally under AddressSanitizer and UndefinedBehaviorSanitizer.

The harness is strict about memory. It replaces the global `operator new` and `operator delete`, so it sees every global allocation and checks that each `delete` matches its `new` (same size, same alignment form). The test allocators keep a ledger of which allocator made each block and for how many objects of which type. The test memory resources check every `deallocate(p, bytes, alignment)` against the matching `allocate`. A leak, a block freed through the wrong allocator, or a mismatched delete is a failure with a message, not a silent bug.

## Fairness

The same test suite compiles and passes against `std::allocator`, `std::allocator_traits`, `std::forward_list` and `std::pmr` when you configure with `-DUSE_STD=ON`, and it does so on both libstdc++ and libc++. Every assertion therefore checks behavior the standard guarantees. Where the standard leaves a choice to the implementation (an arena's growth factor, a pool's size classes, how `pool_options` are rounded), the tests assert a bound, such as "20000 allocations cost at most 40 upstream calls", and the stage page says so.

## Setup

Start with the [setup page](/build/allocators/setup): it gets the template repository, the `./cppatlas submit` loop and the GitHub App working before you write any C++, and covers running the tests locally.
