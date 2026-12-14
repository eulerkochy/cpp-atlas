## Your task

Write `let_value(s, f)` and its pipeable form `let_value(f)` in `include/my/execution/let_value.hpp`.

`then` maps a value to a value. `let_value` maps a value to **a sender**, and runs it: the next piece of work depends on the previous result.

```cpp
auto s = ex::just(4)
       | ex::let_value([sch](int& x) {
             return ex::schedule(sch) | ex::then([&x] { return x * x; });   // reads x LATER
         });
```

When `s` completes with `set_value(vs...)`:

1. store the values **in your operation state**;
2. call `f(stored...)`, passing **lvalue references** to them;
3. connect the sender `f` returns to a receiver of yours, start it;
4. complete with whatever that second operation completes with.

Errors and stopped from `s` skip `f` and pass through. If `f`, or connecting its sender, throws: `set_error(std::current_exception())`.

The completion signatures are the non-value signatures of `s`, plus the signatures of the sender `f` returns, plus `set_error_t(std::exception_ptr)`.

## What the tests check

- The function's sender decides the result: values, an error, or stopped.
- Errors and stopped from the first sender skip `f`; a throwing `f` becomes `set_error`.
- The values `f` received are stored **inside** `let_value`'s operation state (the test checks the address), and are still alive when the second sender completes much later.
- The second sender is connected only after the first one completed.
- Move-only values (`f` can move out of its reference), and nested `let_value`s.
- `let_value` through `sync_wait` with the second sender running on a `run_loop` thread.
- `connect` + `start` of `just(1, 2) | let_value(f) | let_value(g)` allocates nothing.

## Hints

- The operation state holds, in this order:

  ```cpp
  R rcvr;
  F fn;
  std::optional<std::tuple<Vs...>> values;                  // the first sender's values
  connect_result_t<S, first_receiver> first;               // connected in the constructor
  std::optional<connect_result_t<Second, second_receiver>> second;   // built when values arrive
  ```

  The receivers hold just a pointer back to the operation state.
- **Building an immovable object in an `optional`.** `second` cannot be assigned or moved into place, and `optional::emplace` would need arguments to forward to the operation state's constructor, which you do not have: you have a function call that *returns* one. `detail::emplace_from` in `core.hpp` bridges the two:

  ```cpp
  second.emplace(detail::emplace_from{[this] {
      return ex::connect(std::apply(std::ref(fn), *values), second_receiver{this});
  }});
  ```

  `emplace` constructs `T` from an `emplace_from`; its conversion operator returns a prvalue `T`, which initializes the storage directly (guaranteed copy elision): no move.
- The first operation state can be a plain member initialized in the constructor's member-initializer list from `ex::connect(...)`, for the same reason.
- To compute `Second`, the type of `f(values...)`: `std::invoke_result_t<F&, Vs&...>`.

## Gotchas

- **Values on the stack.** Calling `f` with references to your receiver's `set_value` *parameters* compiles and passes trivial tests, then fails the moment the second sender completes later: the parameters are long gone. The test checks that the references point into the operation state.
- **Member order is destruction order.** `second` refers to `values` (through `f`'s captures), and `first` must be destroyed before the things it points at. Declare `values` before `second`.
- **Copies of values.** Store them once, with `emplace(std::forward<Vs>(vs)...)`, and pass references; `f` decides whether to copy or move.
- **Exceptions from `connect`.** Connecting the second sender may throw (it may copy values). Catch it, and complete with `set_error` instead of starting `second`.

## Now read the real one

- stdexec: [`include/stdexec/__detail/__let.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/stdexec/__detail/__let.hpp). One implementation for `let_value`, `let_error` and `let_stopped`, with a `variant` of the possible second operation states, since the real version allows several value signatures.

Standard (C++26): [exec.let]. cppreference: [`std::execution::let_value`](https://en.cppreference.com/w/cpp/execution/let_value).
