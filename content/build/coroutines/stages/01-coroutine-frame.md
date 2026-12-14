## Your task

This stage is a free pass. Its purpose is to prove that the submit loop works before the interesting stages begin, and to show you what calling a coroutine actually does.

1. Open `include/my/generator.hpp` and uncomment the two lines marked `STAGE 1: uncomment this line`: one in the move constructor, one in the destructor.
2. Run `./cppatlas submit`.
3. Watch the `[tester::#1]` log pass. You are advanced to stage 2.

`./cppatlas submit` sends your four headers to the cppatlas grader, so you need no local compiler. If you have a C++23 compiler and CMake installed, `./cppatlas test` runs the same tests locally and is faster.

The two lines are the whole idea of the stage:

```cpp
generator(generator&& other) noexcept {
    h_ = std::exchange(other.h_, {});   // take the frame; other no longer owns it
}
~generator() {
    if (h_) h_.destroy();               // the owner frees the frame, exactly once
}
```

Read the rest of the starter's `promise_type` while you are there. Everything stage 1 needs is already written and commented:

- `get_return_object()` builds the `generator` the caller receives, holding a `std::coroutine_handle<promise_type>` to the new frame.
- `initial_suspend()` returns `std::suspend_always`, so the body does not start until somebody resumes it.
- `final_suspend() noexcept` returns `std::suspend_always`, so the frame survives the end of the body and the generator frees it.

## What the tests check

- Calling a generator function runs nothing: no line of the body executes until the generator is iterated.
- The call allocates one frame (`operator new` is called), and destroying the generator frees it. Every test also checks automatically, at its end, that every allocation made during the test was freed: a leaked frame is reported with its size.
- The function's parameters are copied or moved into the frame and live as long as the generator: a `Tracked` passed by value is alive while the generator exists and destroyed with it.
- A moved-from generator no longer owns the frame: destroying it does nothing, and the frame dies with the generator it was moved into.
- Each call creates its own frame, with its own copy of the parameters.
- `my::generator<T>` is move-constructible and not copy-constructible.

## Hints

- If the stage fails after you uncommented the lines, read the first `ERROR:` line of the log; it names the test case and the check.
- `std::exchange(other.h_, {})` reads the old value and leaves a null handle behind in one expression. A null `coroutine_handle` is falsy, which is what the destructor tests.

## Gotchas

- **The frame is an ordinary heap allocation without an owner.** The compiler allocates it with `operator new` when the function is called and never frees it on its own while the coroutine is suspended. If your type does not destroy it, nothing does. If two objects think they own it, it is destroyed twice. That is why the generator is move-only.
- **Parameters are copied into the frame, references are not.** A coroutine that takes `const std::string&` keeps a reference to the caller's string; if the caller passed a temporary, the reference dangles at the first suspension. Take parameters of a lazy coroutine by value.
- **`final_suspend` decides who frees the frame.** If it returned `std::suspend_never`, the frame would destroy itself when the body ends, and the generator's destructor would destroy it a second time. With `suspend_always` the rule is simple: the handle's owner calls `destroy()` once, whatever state the coroutine is in.
- `final_suspend` must be `noexcept`; the compiler rejects the coroutine otherwise.

## Now read the real one

- libstdc++: [`include/std/generator`](https://github.com/gcc-mirror/gcc/blob/master/libstdc%2B%2B-v3/include/std/generator). Find `_Coro_handle`, the move constructor and the destructor of `generator`: the same two lines, plus allocator support.
- MSVC STL: [`stl/inc/generator`](https://github.com/microsoft/STL/blob/main/stl/inc/generator). `_Coro` is the handle; the destructor destroys it if it is non-null.
- Lewis Baker, [C++ Coroutines: Understanding the promise type](https://lewissbaker.github.io/2018/09/05/understanding-the-promise-type): what the compiler generates around your function body, step by step.

Standard: [dcl.fct.def.coroutine] (the transformation, the frame, parameter copies), [coroutine.handle]. cppreference: [Coroutines](https://en.cppreference.com/w/cpp/language/coroutines), [`std::coroutine_handle`](https://en.cppreference.com/w/cpp/coroutine/coroutine_handle).
