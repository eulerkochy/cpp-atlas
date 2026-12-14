## Your task

Write `my::execution::just(vs...)` and `my::execution::just_error(e)` in `include/my/execution/just.hpp`. `just_stopped()` is already there as a worked example; copy its shape.

```cpp
namespace ex = my::execution;

auto s  = ex::just(7, std::string("seven"));   // a sender: a description of work, nothing runs
auto op = ex::connect(std::move(s), r);          // an operation state: owns r and the values
ex::start(op);                                    // now: r.set_value(7, "seven"), exactly once
```

Every sender has three pieces:

1. **The sender**, a value you can copy or move around. It declares what it is and how it may complete:

   ```cpp
   using sender_concept = my::execution::sender_t;
   using completion_signatures = my::execution::completion_signatures<my::execution::set_value_t(int, std::string)>;
   ```

2. **`connect(r)`**, a member function that returns an **operation state**: an object holding the receiver and whatever the work needs (here, the values).
3. **`start()`**, a `noexcept` member of the operation state that begins the work. For `just` the work is "complete right away": `my::execution::set_value(std::move(rcvr), std::move(values)...)`.

A **receiver** is the other side: a class with `set_value(...) &&`, `set_error(e) &&` and `set_stopped() &&` members, all `noexcept`. Exactly one of them is called, exactly once, and always on an rvalue receiver: completing it uses it up. The objects in `core.hpp` (`ex::connect`, `ex::start`, `ex::set_value`, ...) call these members for you.

| Sender | Completes with | `completion_signatures` |
|--------|----------------|-------------------------|
| `just(vs...)` | `set_value(vs...)` | `completion_signatures<set_value_t(std::decay_t<Vs>...)>` |
| `just_error(e)` | `set_error(e)` | `completion_signatures<set_error_t(std::decay_t<E>)>` |
| `just_stopped()` | `set_stopped()` | `completion_signatures<set_stopped_t()>` |

## What the tests check

- Nothing happens at `connect`; `start` completes the receiver once, with the values, through the right channel.
- `just()` with no values completes with `set_value()`.
- `just_error(Boom(3))` and `just_error(std::make_exception_ptr(...))` deliver that error.
- Connecting an **rvalue** sender moves the values (no copies); connecting an **lvalue** sender copies them, once per `connect`, so the sender can be connected again.
- A sender of a move-only value can be connected as an rvalue but not as an lvalue (that would have to copy).
- Operation states are neither copyable nor movable.
- `connect` moves the receiver **into** the operation state: the receiver passed in is usually a temporary that is gone by the time `start` runs.
- `connect` + `start` allocate nothing.
- Stored values are decayed: `just("abc")` sends a `const char*`, `just(const_int_lvalue)` an `int`.

Until `just` and `just_error` exist, the stage does not compile; instead it prints one line per missing piece, for example `stage 1 (just-and-receivers): my::execution::just(vs...) must return a sender ...`.

## Hints

- Store the values in a `std::tuple<std::decay_t<Vs>...>`. In `start`, `std::apply` unpacks it: `std::apply([this](Vs&... vs) { ex::set_value(std::move(rcvr), std::move(vs)...); }, values);`.
- Write two `connect` overloads: `connect(R r) &&` moves the tuple into the operation state; `connect(R r) const&` copies it and is constrained `requires (std::copy_constructible<Vs> && ...)`.
- `just` and `just_error` can share one sender template, parameterized on the completion tag (`set_value_t` or `set_error_t`); `Tag{}(std::move(rcvr), values...)` then calls the right channel.
- Delete the operation state's move constructor. Returning it from `connect` still works: a prvalue of an immovable type is constructed directly in its final place (guaranteed copy elision).

## Gotchas

- **Do not hold a reference to the receiver.** `ex::connect(just(1), rec.receiver())` passes a temporary; an operation state that stores `R&` completes a dead object in `start()`. The test receivers notice and report it.
- **Do not complete in `connect`.** `connect` only builds the operation; a sender that completes in `connect` breaks every algorithm that connects first and starts later (all of them).
- **`start()` must be `noexcept` and lvalue-qualified** (`void start() & noexcept`): operation states are started in place, never as temporaries.
- **`set_value` takes the receiver by rvalue.** Write `ex::set_value(std::move(rcvr), ...)`; the receiver's members are `&&`-qualified.

## Now read the real one

- stdexec: [`include/stdexec/__detail/__just.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/stdexec/__detail/__just.hpp). The same three senders, generated from one template over the completion tag.
- stdexec: [`include/stdexec/__detail/__receivers.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/stdexec/__detail/__receivers.hpp) and [`__operation_states.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/stdexec/__detail/__operation_states.hpp).

Standard (C++26): [exec.factories] (`just`, `just_error`, `just_stopped`), [exec.recv] (receivers), [exec.opstate] (operation states). cppreference: [`std::execution::just`](https://en.cppreference.com/w/cpp/execution/just).
