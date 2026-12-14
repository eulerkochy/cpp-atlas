## Your task

Write `my::when_all` in `include/my/when_all.hpp`: start several tasks, let them run concurrently, and resume the awaiting coroutine once, after the last one finished, with all their results.

```cpp
template <class... Ts>
my::task<std::tuple<Ts...>> when_all(my::task<Ts>... tasks);

my::task<void> when_all(std::vector<my::task<void>> tasks);

auto [a, s] = co_await my::when_all(fetch_int(), fetch_string());
co_await my::when_all(std::move(jobs));                 // a vector of task<void>
```

- `when_all` itself is lazy: nothing starts until its result is awaited.
- When it is awaited, **every** child starts, in argument order, before the awaiting coroutine waits for any of them. Children may suspend and finish later, on any thread, in any order, possibly at the same moment.
- The awaiting coroutine resumes **exactly once**, after the last child finished, and gets the results in **argument order** (moved, not copied).
- If a child throws, the remaining children still run to completion; then the `co_await` rethrows the first exception.
- `when_all` of no tasks (an empty vector) and of one task work.

## What the tests check

- Tasks that finish at once: results in argument order; different result types in one tuple; `co_await my::when_all(...)` inside a task and through `sync_wait`.
- Every child starts before the awaiting coroutine waits for any of them (an event trace).
- Children that suspend on events the test resumes one by one, out of order (3, 1, 2): the parent stays suspended until the last one, then resumes once, with the results in argument order.
- Results are moved, not copied.
- Children that finish on different threads at the same moment, released together by a `std::latch`, 50 rounds.
- The vector form with 64 children on 64 threads; the vector form with tasks that finish at once, and with no tasks.
- A child's exception is rethrown after every child has finished (the vector form); an exception in the tuple form thrown on another thread.
- A watchdog stops any test case that hangs for more than 8 seconds and names it. The reference CI runs this stage twenty times in a row under the sanitizers.

## Hints

- Wrap each child in a small coroutine of your own, a `when_all_child`, that `co_await`s the child task, stores the result in its slot (a `std::optional<T>` per child), and then **arrives** at a shared counter. The last arrival resumes the parent.
- The race to avoid: a child that finishes synchronously while the parent is still starting the others must not resume the parent. Start the counter at **N + 1**: one arrival per child plus one for the parent. The parent's `await_suspend` starts every child, then makes its own arrival; if that was the last one, every child already finished and the parent does not suspend at all (return `false`, or its own handle). Otherwise the child that arrives last resumes it (return the parent's handle from that child's final awaiter: symmetric transfer, as in stage 6).
- `std::atomic<std::size_t>::fetch_sub(1, std::memory_order_acq_rel) == 1` is "I was the last". `acq_rel` makes every child's result writes visible to whoever resumes the parent.
- For the variadic form, keep the children and the slots in tuples and start them with a fold expression over an index sequence: `(std::get<I>(children).start(...), ...);`. Build the result with `std::tuple<Ts...>(std::move(*std::get<I>(slots))...)`.
- Record the first exception under a `std::mutex` (or with a `compare_exchange` on an atomic flag), and rethrow it in `await_resume`.

## Gotchas

- **Resuming the parent early.** A counter that starts at N, decremented by children only, reaches zero while the parent may still be inside `await_suspend` starting the remaining children, or before it has suspended at all. Resuming a coroutine that has not finished suspending is undefined behavior; the tests catch it as a double resume, a lost result or a sanitizer report.
- **Resuming the parent twice.** Two children that both think they were last (for example a load followed by a separate store instead of one `fetch_sub`) both resume it.
- **Stopping at the first exception.** The other children are still running and own frames and slots that the parent's state holds; returning before they finished leaves them writing into destroyed memory. Wait for all of them, then rethrow.
- **Where the parent resumes.** It continues on the thread of the last child to finish. The tests do not depend on which thread that is; your code after the `co_await` should not either.
- `std::tuple<Ts...>` with `Ts = void` is ill-formed. The tuple form only takes non-`void` tasks; `task<void>` children go through the vector form.

## Now read the real one

- cppcoro: [`include/cppcoro/when_all.hpp`](https://github.com/lewissbaker/cppcoro/blob/master/include/cppcoro/when_all.hpp), [`detail/when_all_counter.hpp`](https://github.com/lewissbaker/cppcoro/blob/master/include/cppcoro/detail/when_all_counter.hpp) and [`detail/when_all_task.hpp`](https://github.com/lewissbaker/cppcoro/blob/master/include/cppcoro/detail/when_all_task.hpp). The counter starts at `count + 1`, exactly the N + 1 trick of this stage.
- stdexec: [`include/stdexec/__detail/__when_all.hpp`](https://github.com/NVIDIA/stdexec/blob/main/include/stdexec/__detail/__when_all.hpp). The C++26 `std::execution::when_all`, which also requests cancellation of the other children when one fails.
- folly: [`folly/coro/Collect.h`](https://github.com/facebook/folly/blob/main/folly/coro/Collect.h) (`collectAll`).

Standard: [atomics.order] (acquire/release), [exec.when.all] in the C++26 draft. cppreference: [`std::atomic::fetch_sub`](https://en.cppreference.com/w/cpp/atomic/atomic/fetch_sub), [`std::execution::when_all`](https://en.cppreference.com/w/cpp/execution/when_all).
