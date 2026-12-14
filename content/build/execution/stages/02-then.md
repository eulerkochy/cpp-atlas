## Your task

Write `then(s, f)`, `upon_error(s, f)` and `upon_stopped(s, f)` in `include/my/execution/then.hpp`. Each applies `f` to one completion channel of `s` and passes the other two through.

| Algorithm | When `s` completes with | Your sender completes with |
|-----------|-------------------------|----------------------------|
| `then(s, f)` | `set_value(vs...)` | `set_value(f(vs...))`, or `set_value()` if `f` returns `void` |
| `upon_error(s, f)` | `set_error(e)` | `set_value(f(e))` |
| `upon_stopped(s, f)` | `set_stopped()` | `set_value(f())` |

If `f` throws, the result is `set_error(std::current_exception())`.

```cpp
auto s = ex::then(ex::just(20), [](int x) { return x * 2 + 2; });   // completes with 42
```

This is the first **adaptor**: a sender built from another sender. The trick that makes adaptors free is that **`then`'s operation state is simply the child's operation state**, connected to a receiver of yours that holds `f` and the downstream receiver:

```
connect(then(s, f), r)  ==  connect(s, then_receiver{r, f})
```

When `s` completes, it calls your receiver, which calls `f` and completes `r`. Nothing is allocated; the operation state of a five-deep `then` chain is five receivers nested by value inside the innermost operation state.

Leave the one-argument forms (`then(f)`) and `completion_signatures` of these senders for stage 3. For now, give the sender `sender_concept` and any `completion_signatures`; stage 3 makes them exact.

## What the tests check

- `then` transforms the value; several values become several arguments; a different result type works; a `void` result completes with `set_value()`.
- If `f` throws, the receiver gets `set_error` with that very exception.
- Errors and stopped pass through `then` without calling `f`; values pass through `upon_error` without calling `f`.
- `upon_error` turns an error into a value; a throwing `f` becomes the new error. `upon_stopped` turns stopped into a value.
- With a sender that completes **later** (a test fixture that completes when the test says so), `f` and the receiver are still alive in the operation state when it completes.
- Connecting an rvalue `then` sender moves the child and `f` (no copies), and `f` receives rvalues; an lvalue `then` sender can be connected twice.
- `connect` + `start` of `then(then(then(then(then(just(0))))))` allocates nothing.

## Hints

- One template can do all three: `template <class Tag, class S, class F> struct then_sender`, where `Tag` is `set_value_t`, `set_error_t` or `set_stopped_t`. Your receiver's `set_value`, `set_error` and `set_stopped` members each check whether their channel is `Tag`: if so, call `f`; if not, forward with `ex::set_xxx(std::move(rcvr), ...)`.
- A helper that calls `f` and completes keeps the `void` case and the `try`/`catch` in one place:

  ```cpp
  if constexpr (std::is_void_v<std::invoke_result_t<F, As...>>) {
      std::invoke(std::move(f), std::forward<As>(as)...);
      ex::set_value(std::move(rcvr));
  } else {
      ex::set_value(std::move(rcvr), std::invoke(std::move(f), std::forward<As>(as)...));
  }
  ```

- `connect(R r) &&` returns `ex::connect(std::move(child), then_receiver<...>{std::move(r), std::move(f)})`; `connect(R r) const&` copies `child` and `f`.

## Gotchas

- **Complete exactly once, even when `f` throws.** The `catch` completes with `set_error`, so nothing in the `try` may have completed the receiver before the throw. Since completions are `noexcept`, `set_value(std::move(rcvr), f(...))` as the last statement of the `try` is safe: only `f` (or building its result) can throw, and that happens before `set_value` runs.
- **Forward values as rvalues.** The child completes your receiver with rvalues; pass them on with `std::forward`, or a `Tracked` value will be copied.
- **A receiver's members are `&&`-qualified.** Inside your receiver, `rcvr` is an lvalue member: complete it with `ex::set_value(std::move(rcvr), ...)`.

## Now read the real one

- stdexec: [`include/stdexec/__detail/__then.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/stdexec/__detail/__then.hpp), [`__upon_error.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/stdexec/__detail/__upon_error.hpp), [`__upon_stopped.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/stdexec/__detail/__upon_stopped.hpp).
- stdexec's `__basic_sender` machinery generates the receiver-adaptor boilerplate you write by hand here.

Standard (C++26): [exec.then] (`then`, `upon_error`, `upon_stopped`). cppreference: [`std::execution::then`](https://en.cppreference.com/w/cpp/execution/then).
