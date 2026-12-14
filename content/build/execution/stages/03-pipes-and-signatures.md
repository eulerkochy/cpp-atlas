## Your task

Three things, in `include/my/execution/core.hpp` (concepts, `connect`, pipes) and `then.hpp` (signatures, closures):

1. **The concepts.** Replace the `= true` placeholders with real definitions:

   | Concept | Holds when |
   |---------|------------|
   | `sender<S>` | `remove_cvref_t<S>` is move-constructible, has `sender_concept` derived from `sender_t`, and `completion_signatures` is a `completion_signatures<...>` |
   | `receiver<R>` | move-constructible, `receiver_concept` derived from `receiver_t` |
   | `receiver_of<R, Sigs>` | `receiver<R>`, and `R` accepts **every** signature in `Sigs` |
   | `operation_state<O>` | an object type with `o.start()` that is `noexcept` |
   | `sender_to<S, R>` | `sender<S>`, `receiver_of<R, completion_signatures_of_t<S>>`, and `s.connect(r)` is valid |

2. **Constrain `connect`** with `sender_to<S, std::remove_cvref_t<R>>`, so a receiver that cannot take one of the sender's completions is rejected at `connect`, with one error.

3. **Completion signatures for `then`, and pipes.** `then(just(1), f)` must declare exactly what it may send, and `then(f)` with one argument must return a **closure** that you can pipe a sender into:

   ```cpp
   auto s = ex::just(3) | ex::then([](int x) { return x * 2; }) | ex::then([](int x) { return x + 1; });
   auto twice_plus_one = ex::then([](int x) { return x * 2; }) | ex::then([](int x) { return x + 1; });
   ```

Completion signatures are this challenge's **restricted** form (see the overview): a member type listing function types such as `set_value_t(double)`, `set_error_t(std::exception_ptr)` and `set_stopped_t()`, with at most one `set_value_t` signature.

`then`'s signatures are the child's, mapped one by one:

- `set_value_t(As...)` becomes `set_value_t(R)` where `R = std::invoke_result_t<F, As...>` (or `set_value_t()` when `R` is `void`), **plus** `set_error_t(std::exception_ptr)` unless `F` is nothrow-invocable with `As...`.
- `set_error_t(E)` and `set_stopped_t()` pass through unchanged.

`upon_error` maps `set_error_t(E)` the same way (and removes it); `upon_stopped` maps `set_stopped_t()`. Duplicates in the result are harmless.

## What the tests check

- `sender<S>` holds for every sender so far, also as `const S&`, and not for `int`, a receiver, a type with `completion_signatures` but no `sender_concept`, or one with `sender_concept` but no signatures.
- `receiver<R>` and `operation_state<O>` hold only for receivers and operation states; an operation state whose `start()` may throw is not one.
- `sender_to`: a receiver without `set_error` is not enough for `just_error(1)`, nor for `then(just(1), f)` with a potentially-throwing `f`, but it is for a `noexcept` `f`.
- `connect(just(std::string), receiver of set_value(int))` and `connect(just_error(1), receiver without set_error)` do not compile.
- `then`, `upon_error` and `upon_stopped` declare exactly the signatures above.
- `s | then(f) | then(g)` applies `f` first; closures compose before meeting a sender, can be reused as lvalues, and group either way (`(a | b) | c` and `a | (b | c)`).
- Piping an rvalue closure moves its function (no copies); `5 | then(f)` does not compile; pipes allocate nothing.

## Hints

- `receiver_of` is a fold over the signatures. A variable template specialized per signature shape reads well:

  ```cpp
  template <class R, class Sig> inline constexpr bool accepts = false;
  template <class R, class... As> inline constexpr bool accepts<R, set_value_t(As...)> =
      requires(R&& r, As&&... as) { set_value(std::move(r), std::forward<As>(as)...); };
  // ... set_error_t(E), set_stopped_t()
  ```

- A **closure** is a "sender with a hole". Give closures a common CRTP base, `sender_adaptor_closure<Derived>`, and define in `namespace my::execution`:
  - `operator|(S&& s, C&& c)` for `sender<S>` and a closure `C`: returns `std::forward<C>(c)(std::forward<S>(s))`;
  - `operator|(C1&& c1, C2&& c2)` for two closures: returns a closure holding both that applies `c1`, then `c2`.
- `then(f)` returns a closure that stores `f` and, when called with a sender `s`, returns `then(s, f)`. Give it `&&` and `const&` call operators: the `&&` one moves `f` out.
- `std::conditional_t` evaluates both branches' types. `set_value_t(void)` is ill-formed, so compute the value signature through a small specialized struct instead of `conditional_t<is_void_v<R>, set_value_t(), set_value_t(R)>`.

## Gotchas

- **Argument-dependent lookup finds `operator|`.** `ex::just(1) | ex::then(f)` finds it because both operands are classes from `my::execution`; a closure type defined elsewhere would not.
- **Constrain the pipe on `sender<S>`.** Otherwise `5 | then(f)` compiles into a confusing error deep inside `then`.
- **`then(f)` with one argument and `then(s, f)` with two must not be ambiguous** when `f` itself happens to look like a sender; constrain the two-argument form on `sender<S>`.
- **Composing closures must not evaluate anything.** `c1 | c2` stores `c1` and `c2`; only piping a sender into the result calls them.

## Now read the real one

- stdexec: [`include/stdexec/__detail/__sender_adaptor_closure.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/stdexec/__detail/__sender_adaptor_closure.hpp) (closures and pipes), [`__completion_signatures.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/stdexec/__detail/__completion_signatures.hpp) (the full, environment-dependent form, and `transform_completion_signatures`), [`__concepts.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/stdexec/__detail/__concepts.hpp).

Standard (C++26): [exec.snd.concepts] (`sender`, `sender_in`, `sender_to`), [exec.recv.concepts] (`receiver_of`), [exec.adapt.obj] (`sender_adaptor_closure`). cppreference: [`std::execution::sender`](https://en.cppreference.com/w/cpp/execution/sender).
