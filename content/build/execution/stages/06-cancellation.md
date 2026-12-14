## Your task

Make cancellation work end to end. Nothing new is written from scratch; you finish what earlier stages left out:

1. **Forward the environment.** Every receiver you wrote (in `then.hpp` and `let_value.hpp`) gets a member

   ```cpp
   auto get_env() const noexcept { return ex::get_env(rcvr); }   // or op->rcvr
   ```

   so a sender deep inside a pipeline sees the environment of the receiver at the end of it.
2. **Honour the stop token in `run_loop`.** When `run()` executes a scheduled operation, check `ex::get_stop_token(ex::get_env(rcvr)).stop_requested()` and complete with `set_stopped()` instead of `set_value()`. The schedule sender's signatures are `set_value_t()` and `set_stopped_t()`.

An **environment** is what a receiver tells the work about its context. `ex::get_env(r)` returns `r.get_env()` if the receiver has one, otherwise an empty environment. The query this challenge uses is `ex::get_stop_token(env)`: a `std::stop_token` the work should watch, or a token that can never be stopped when the environment does not provide one. Both are given in `core.hpp`.

Cancellation in this model is cooperative and is not an exception: a stop request asks the work to finish early, and work that does completes with `set_stopped()`, the third channel. `upon_stopped` can turn that back into a value.

## What the tests check

- A sender under `then` sees the downstream receiver's stop token (the test compares tokens).
- So do senders under `upon_error`, `upon_stopped`, a chain of three `then`s, and **both** senders of a `let_value`.
- With no environment, the token cannot be stopped; `sync_wait` provides no stop token.
- A stop request reaches a cancellable test sender under `then`, and `set_stopped` comes back out; `upon_stopped` turns it into a value.
- A `run_loop` operation whose token was stopped before `run()` executes it completes with `set_stopped`; a sibling without a stop request completes with `set_value`.
- 2000 rounds of a stop request from another thread racing a value: the receiver is completed exactly once each time.

This stage has no compile-time checks of its own: once stages 1 to 5 compile, it compiles. Its failures are run-time messages such as "the sender under then() did not see the downstream receiver's stop token".

## Hints

- `ex::get_env(rcvr)` already handles receivers with and without a `get_env()`. Return its result as is: `decltype(auto)` or `auto` both work.
- `let_value` has two receivers; both point back to the operation state, so both return `ex::get_env(op->rcvr)`.
- In `run_loop`, the check belongs where the operation is **executed**, not where it is started: the request may arrive while it waits in the queue.

## Gotchas

- **Forgetting one adaptor** breaks cancellation for everything below it, silently: the work runs to completion and nothing fails until somebody waits for a cancelled request that never lands. That is why each adaptor is tested separately.
- **Do not cache the token in `start()`** for later checks of `stop_requested()` if you can read it again cheaply; the environment is the receiver's, and the receiver lives in your operation state anyway.
- **A stop request is a request.** The tests never require that work stops, only that work which *can* see the token does, and that it then completes with `set_stopped` exactly once.

## Now read the real one

- stdexec: [`include/stdexec/__detail/__env.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/stdexec/__detail/__env.hpp) (environments and queries) and [`__stop_token.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/stdexec/__detail/__stop_token.hpp). The real model uses any type modelling `stoppable_token`, usually the cheaper `inplace_stop_token`, instead of `std::stop_token`.

Standard (C++26): [exec.get.env], [exec.get.stop.token], [thread.stoptoken] (stop tokens, including `inplace_stop_token`). cppreference: [`std::execution::get_env`](https://en.cppreference.com/w/cpp/execution/get_env), [`std::stop_token`](https://en.cppreference.com/w/cpp/thread/stop_token).
