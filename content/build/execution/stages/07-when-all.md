## Your task

Write `when_all(s1, s2, ...)` in `include/my/execution/when_all.hpp`: start every child, wait for **all** of them, and complete once.

| Children complete with | `when_all` completes with |
|------------------------|---------------------------|
| all values | `set_value(values of s1..., values of s2..., ...)`, in argument order |
| an error | stop the others, wait for them, then `set_error` with the **first** error, as `std::exception_ptr` |
| stopped | stop the others, wait for them, then `set_stopped()` |

A stop request from downstream (the receiver's stop token) is forwarded to every child. Children may complete on any thread, concurrently.

```cpp
auto [a, s, d] = ex::sync_wait(ex::when_all(ex::just(1), ex::just(), ex::just(std::string("x"), 2.5))).value();
```

Signatures: `set_value_t(all value types...)`, `set_error_t(std::exception_ptr)`, `set_stopped_t()`. Each child has at most one value signature (see the overview), so the concatenation is one signature too.

## What the tests check

- Values of all children, in order, including `just()` children with no values and move-only values; `when_all()` with no children completes with `set_value()` in `start()`.
- With three children completed in any order, `when_all` completes only after the **last** one.
- After an error: a cancellable sibling is stopped, a non-cancellable one is **waited for**, and only then does `when_all` complete, with the error.
- The first error wins when two children fail.
- A stopped child stops the others; the result is `set_stopped`.
- A downstream stop request reaches every child; if the token is already stopped at `start()`, `when_all` completes with `set_stopped`.
- Children see a stoppable token even when the downstream receiver has none.
- 2000 rounds of two children completing at the same time on two threads, and 2000 rounds of an error racing a value: exactly one completion each time, with the right values or the error.
- Allocation: at most one, the `std::stop_source`'s shared state.

## Hints

- The operation state holds: the receiver, a `std::stop_source`, an optional `std::stop_callback` on the receiver's token, an atomic count of children still running, an atomic outcome (`value`, `error`, `stopped`), the first `exception_ptr`, a `std::tuple` of `std::optional<std::tuple<values...>>` (one per child), and a `std::tuple` of child operation states.
- Construct the child operation states in place. With an index sequence and `detail::emplace_from` (from `core.hpp`), each tuple element is initialized from a prvalue returned by `connect`:

  ```cpp
  std::tuple<connect_result_t<Ss, child_receiver<Is>>...> children{
      detail::emplace_from{[&] { return ex::connect(std::move(ss), child_receiver<Is>{this}); }}...};
  ```

- Child receiver `I` stores its values into slot `I`, then "arrives". Its `get_env()` returns an environment whose stop token is your `stop_source`'s token (`stop_token_env` in `core.hpp`).
- Arriving: `if (remaining.fetch_sub(1, std::memory_order_acq_rel) == 1) complete();`. Exactly one arrival sees the count hit zero, and `acq_rel` makes every child's writes visible to it.
- Error and stopped: move the outcome from `value` to `error` or `stopped` with a compare-exchange, so only the first failure stores its error; then `stop_source.request_stop()`.
- In `complete()`, destroy the stop callback before completing the receiver.

## Gotchas

- **Completing before the last child.** Even after an error, the other children's operation states live inside yours; completing early lets the receiver's owner destroy them while they run.
- **The stop callback can run concurrently with you.** `std::stop_callback`'s destructor waits for a running callback, so resetting it in `complete()` is safe, but never complete from inside it.
- **Relaxed is not enough for the count.** A child writing its values and then decrementing with `memory_order_relaxed` publishes nothing to the thread that reads them. The tests run under ThreadSanitizer in the reference CI.
- **`when_all()` with zero children** never arrives; complete in `start()`.

## Now read the real one

- stdexec: [`include/stdexec/__detail/__when_all.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/stdexec/__detail/__when_all.hpp). The same countdown and state machine, with `inplace_stop_source` (no allocation) and `when_all_with_variant` for children with several value signatures.

Standard (C++26): [exec.when.all]. cppreference: [`std::execution::when_all`](https://en.cppreference.com/w/cpp/execution/when_all).
