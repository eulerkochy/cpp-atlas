---
title: "Why C++ Atlas exists"
date: "2026-12-17"
summary: "Wiki tables tell you what a declaration looks like, not what the C++ abstract machine does with object lifetimes, alignment, or coroutines. Here is the engineering rationale and four design rules behind C++ Atlas."
tags:
  - architecture
  - design
  - cpp26
---

C++ is usually taught in one of two broken ways: either as simplified tutorials that hide object lifetimes, undefined behaviour, and value categories until something segfaults in production, or as bare wiki tables where every overload sits in alphabetical order with no model of how the parts fit together.

Reference prose is indispensable once you already know what you are looking for. When you are trying to understand *why* `std::vector` needs `std::move_if_noexcept`, why padding changes when you reorder fields, or what a coroutine frame owns across suspension points, a flat table of signatures does not show you the machine.

C++ Atlas started from a simple premise: pair an accurate, standard-cited reading room with interactive machine-model tools and staged, sanitizer-graded builds, without putting a login wall or a database in front of the learner.

## Seeing the machine, not just reading syntax

A lot of C++ confusion is spatial and temporal. You need to see byte offsets, alignment boundaries, vtable pointers, reference counts, or memory orders move as an expression executes.

On [object layout and alignment](/topics/object-layout-and-alignment?view=debugger), reading the ABI rules for padding and `[[no_unique_address]]` is one thing; watching bytes pack and shift inside the interactive layout debugger makes the difference between `[basic.align]` guarantees and Itanium ABI layout rules immediate. The same applies across the [World Atlas](/maps): 115 study topics organized across 13 tracks, each pairing standard-clause citations with a concept map, an interactive visualizer where the topic is mechanical, and tricky quiz traps compiled against real toolchains.

Reading alone still leaves a gap. You do not really own `std::vector` lifetime rules, allocator propagation, or `std::execution` operation states until a test suite fails on your own code because you leaked one element on an exception path or completed a receiver twice. That is why the [Build challenges](/build) put you in a real repository against a doctest suite that grades stage by stage under GCC 16.2 or Clang 21, with AddressSanitizer and UndefinedBehaviorSanitizer one flag away.

## Four design rules

Every structural decision on C++ Atlas comes from four constraints set early on:

1. **Keep the offline cppreference snapshot at the exact same URLs.** The `/w/cpp/...` and `/w/c/...` routes mirror the structure of `en.cppreference.com` from an offline snapshot taken on 9 February 2025, restyled for readability with site navigation stripped and interactive code windows added. Every reference page keeps its CC-BY-SA 3.0 and GFDL attribution, links directly back to the original page on cppreference.com, and sets the canonical URL to cppreference rather than pretending to replace it. If you know the URL of a standard library page, you already know its URL here.

2. **Check code snippets with a real compiler, not by eye.** Hand-written educational snippets rot quietly. In this repository, `scripts/check-snippets.mjs` runs `g++-16 -fsyntax-only` over fenced C++ blocks and quiz snippets (trying `-std=c++23` first, then `-std=c++26 -fcontracts -freflection`), and `scripts/build-snippet-facts.mjs` records actual GCC and Clang verdicts for quiz code. When a snippet fails to compile or triggers a compiler difference, that fact is measured rather than guessed.

3. **Keep progress browser-local with zero login.** There is no user table, no OAuth gate, and no tracking profile. Your topic progress, quiz review queue, and challenge stage completions live in your browser's local storage. When you submit a build challenge to the remote grader, submitted source files and results exist only in memory for 15 minutes and then disappear.

4. **Stay MIT open source.** All site code, study topics, interactive debuggers, challenge test suites, and the Go runner itself live openly in the repository under the MIT License (while the imported cppreference pages retain their CC-BY-SA 3.0 and GFDL licenses). If a quiz explanation misreads a standard clause or a test case is overly strict, every line is inspectable and fixable in public.

## Where this goes next

The goal is not to turn C++ into an easy language by sanding off its sharp edges. The sharp edges—manual object lifetime, zero-overhead abstractions, explicit concurrency, deterministic destruction—are the reason people reach for C++ in the first place. The goal is to make the underlying abstract machine visible enough that you can reason about those edges with precision, then verify your mental model against real compilers and sanitizers.
