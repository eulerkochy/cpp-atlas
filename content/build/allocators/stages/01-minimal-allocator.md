## Your task

This stage is a free pass. Its purpose is to prove that the submit loop works before the interesting stages begin, so the starter already contains the stage 1 code, commented out.

1. Open `include/my/allocator.hpp` and uncomment the three lines marked `STAGE 1: uncomment`: the `return` in `allocate`, the `::operator delete(p)` in `deallocate`, and the `return true;` in `operator==`.
2. Run `./cppatlas submit`. Stage 1 passes and `.cppatlas.json` advances to stage 2.

Then read what you just enabled. This is the whole of the *Allocator* requirements that a container actually needs:

```cpp
template <class T>
struct allocator {
    using value_type = T;

    allocator() noexcept = default;
    template <class U> allocator(const allocator<U>&) noexcept {}

    T* allocate(std::size_t n);              // raw storage for n T's
    void deallocate(T* p, std::size_t n) noexcept;
};

template <class T, class U>
bool operator==(const allocator<T>&, const allocator<U>&) noexcept;
```

Everything else a container might ask an allocator for (`pointer`, `size_type`, `construct`, `rebind`, the propagation traits) has a default in `std::allocator_traits`, which you write in stage 3.

## What the tests check

- `allocate(n)` returns storage you can write `n` objects into, and `deallocate(p, n)` gives it back.
- `allocate` constructs nothing and `deallocate` destroys nothing: the instrumented element types record zero constructions and destructions. A type with no default constructor works.
- Every allocation is freed: the harness replaces the global `operator new`/`operator delete` and reports a block still live at the end of a test.
- `allocate(0)` and `deallocate(p, 0)` are safe.
- Any two `my::allocator` objects compare equal, also across element types (`allocator<int>` vs `allocator<long>`), and `!=` is the opposite.
- An `allocator<long>` can be constructed from an `allocator<int>`.
- `std::vector<T, my::allocator<T>>`, `std::list<T, my::allocator<T>>` and `std::vector<std::string, my::allocator<std::string>>` work, including growth and copies.

## Hints

- `::operator new(bytes)` is the allocation function, not a *new-expression*: it returns raw memory and runs no constructor. That is exactly what `allocate` must do.
- The converting constructor is what makes `std::list<int, my::allocator<int>>` work. The list never allocates an `int`; it rebinds your allocator to its node type and constructs that allocator from yours.
- Equality means "memory allocated by one can be deallocated by the other". A stateless allocator that always uses the global heap can say yes unconditionally.

## Gotchas

- `operator!=` comes for free in C++20: the compiler rewrites `a != b` as `!(a == b)`.
- `deallocate` must not throw. It runs in destructors and on error paths.
- `n * sizeof(T)` can overflow `std::size_t`. Stage 2 deals with that, and with types whose alignment is larger than what `::operator new(bytes)` guarantees.

## Now read the real one

- libstdc++: `std::allocator` derives from `__new_allocator` in [`bits/new_allocator.h`](https://github.com/gcc-mirror/gcc/blob/master/libstdc%2B%2B-v3/include/bits/new_allocator.h). `allocate` calls `::operator new` (via `_GLIBCXX_OPERATOR_NEW`), and the converting constructor and the always-true `operator==` are there too.
- libc++: [`__memory/allocator.h`](https://github.com/llvm/llvm-project/blob/main/libcxx/include/__memory/allocator.h), which forwards to `std::__libcpp_allocate` in [`__new/allocate.h`](https://github.com/llvm/llvm-project/blob/main/libcxx/include/__new/allocate.h).
- MSVC STL: `allocator` and the helper `_Allocate` are in [`stl/inc/xmemory`](https://github.com/microsoft/STL/blob/main/stl/inc/xmemory). MSVC additionally over-aligns big blocks for vectorization.

Standard: [allocator.requirements.general], [default.allocator]. cppreference: [*Allocator*](https://en.cppreference.com/w/cpp/named_req/Allocator), [`std::allocator`](https://en.cppreference.com/w/cpp/memory/allocator).
