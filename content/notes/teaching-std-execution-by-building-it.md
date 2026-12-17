---
title: "Teaching std::execution by building it"
date: "2026-12-10"
summary: "Why C++26 std::execution (P2300) feels abstract on paper—and how implementing it across nine stages on top of coroutines makes operation states, cancellation, and structured concurrency concrete."
tags:
  - cpp26
  - concurrency
  - coroutines
---

Most developers bounce off C++26's `std::execution` (P2300) the first time they open the specification. On paper, it reads like a wall of customization-point objects, tag types, query protocols, and nested template signatures. Even after reading the diagrams, two questions stay blurry: *where does the state actually live without heap allocation*, and *why do we need all three completion channels?*

Those questions stop being abstract the moment you write the machinery yourself. That is why the [Senders and receivers](/build/execution) challenge sits directly on top of [Build your own task and generator](/build/coroutines) rather than pretending `std::execution` exists in a vacuum.

## Why coroutines come first

When you write `my::generator<T>` and `my::task<T>` using `<coroutine>`, you see what a coroutine frame really is: a heap-allocated state machine with no owner until your `promise_type` and `coroutine_handle` manage it. You confront symmetric transfer (`await_suspend` returning a handle so a million `co_await`s run in constant stack space), cross-thread wakeups in `sync_wait`, and atomic arrival counting in `when_all`.

Once you have built those four headers, `std::execution` stops looking like magic syntax. You can see the exact problem it solves: separating *describing* asynchronous work from *allocating* and *starting* it, so an entire pipeline can live inside one immovable operation state on the stack—or inside a coroutine frame—with zero per-step heap allocation.

## Nine stages from `just` to `co_await`

The challenge implements a deliberately focused `my::execution` across eight headers under `include/my/execution/` and nine test-driven stages, matching the core model in [Senders and receivers (std::execution)](/topics/senders-and-receivers):

1. **`just` and `just_error` (`just.hpp`).** A sender does nothing when constructed. Calling `connect(sender, receiver)` returns an immovable operation state; calling `start(op)` triggers `set_value` or `set_error` on the receiver exactly once.
2. **`then`, `upon_error`, and `upon_stopped` (`then.hpp`).** An adaptor does not allocate a node; its operation state embeds the child operation state directly as a member and wraps the downstream receiver. Any exception thrown by your callback is caught and routed to `set_error`.
3. **Concepts, `completion_signatures`, and pipes (`core.hpp`).** You implement `sender`, `receiver`, and `sender_to`, compute transformed completion signatures at compile time, and wire adaptor closures so `s | then(f)` composes cleanly.
4. **`run_loop` and `sync_wait` (`run_loop.hpp`).** An intrusive FIFO queue drives work on the calling thread, proving that a scheduler and blocking bridge need no per-task allocation either.
5. **`let_value` (`let_value.hpp`).** Dependent senders force you to confront C++ object lifetime rules head-on: the operation state stores the incoming value and constructs the *second* immovable operation state in place inside a union or `std::optional`-like storage only once the first completes.
6. **Cancellation via `get_env` (`then.hpp`).** Forwarding the receiver's environment carries `std::stop_token` upstream so cancelled work completes with `set_stopped` rather than treating cancellation as an exception.
7. **`when_all` (`when_all.hpp`).** Fork-join connects every child operation state as members, coordinates completion with an atomic countdown, attaches `std::stop_callback` to cancel siblings on the first error or stop, and completes the parent receiver once regardless of thread races.
8. **`static_thread_pool`, `starts_on`, and `continues_on` (`thread_pool.hpp`).** Execution contexts become explicit values: work enters the pool through `starts_on` and moves results back onto a target scheduler through `continues_on`, with the pool joining workers on destruction.
9. **`as_awaitable` (`awaitable.hpp`).** Closing the loop back to coroutines: any sender becomes `co_await`-able, with its operation state living directly inside the coroutine frame and an atomic arrival flag in `await_suspend` returning `bool` so synchronous completions never blow the stack.

## Deliberate simplifications, real bug checks

Writing a full P2300 implementation with `tag_invoke` or domain transforms would bury the concepts under weeks of metaprogramming boilerplate. Instead, `my::execution` makes four explicit simplifications: member customization only (`s.connect(r)`, `op.start()`, `r.set_value(...)`, `r.get_env()`, `sch.schedule()`), a single `set_value_t(Ts...)` completion signature per sender, `std::exception_ptr` as the normalized error type in composite algorithms, and `std::stop_token` for cancellation.

What is *not* simplified is the runtime contract. The doctest harness replaces `operator new` to verify that `connect` plus `start` of whole pipelines allocates nothing (aside from `when_all`'s standard-library `std::stop_source` shared state), counts copies and moves on instrumented types, races multi-threaded stages thousands of times with latches instead of sleeps, and attaches an 8-second watchdog to catch lost completions.

By stage 9, `std::execution` is no longer a diagram in a standard paper. It is eight small headers whose lifetimes, ownership boundaries, and race conditions you have debugged one stage at a time.
