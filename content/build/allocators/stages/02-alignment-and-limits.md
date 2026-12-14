## Your task

Make `my::allocator<T>` correct for every `T` and every `n`:

1. **Over-aligned types.** `::operator new(bytes)` only guarantees `__STDCPP_DEFAULT_NEW_ALIGNMENT__` (16 on the usual 64-bit targets). For a `struct alignas(64) Over64`, use the aligned form `::operator new(bytes, std::align_val_t{alignof(T)})`.
2. **Matching deallocation.** Free with the `operator delete` that matches the `operator new` you called: aligned with aligned, and, if you pass a size, the same size. Use the sized forms: `::operator delete(p, bytes)` and `::operator delete(p, bytes, std::align_val_t{alignof(T)})`.
3. **Overflow.** If `n > std::numeric_limits<std::size_t>::max() / sizeof(T)`, then `n * sizeof(T)` wraps around to a small number. Throw `std::bad_array_new_length` before allocating anything.

## What the tests check

- 100 `allocator<Over64>` allocations are all 64-byte aligned, and every element of a `std::vector<Over64, my::allocator<Over64>>` is aligned.
- Aligned storage is released with an aligned `operator delete` of the same alignment. The harness's replaced operators record the form of each allocation and report a mismatch, which AddressSanitizer cannot see in this setup.
- For ordinary types, a sized `operator delete` receives the same size that `operator new` received.
- `allocate(SIZE_MAX / 8 + 1)` for an 8-byte type throws `std::bad_array_new_length`; `allocate(SIZE_MAX / 2 + 1)` for a 2-byte type throws; and a third overflowing request can be caught as `std::bad_alloc`, because `bad_array_new_length` derives from it.

The overflow tests choose `n` so that an unchecked multiplication wraps to a few bytes, never a huge request: a wrong allocator fails the check instead of crashing the sanitizer run.

## Hints

- Branch at compile time: `if constexpr (alignof(T) > __STDCPP_DEFAULT_NEW_ALIGNMENT__)`. The aligned path costs more, so keep it for types that need it.
- Compute `bytes = n * sizeof(T)` once, after the overflow check, and use the same expression in `deallocate`.
- `deallocate` receives `n`, so you always know the size: the sized `operator delete` lets the heap skip looking it up.

## Gotchas

- Mixing forms (aligned `new`, plain `delete`, or a sized `delete` with the wrong size) is undefined behavior. It often works on one platform and corrupts the heap on another.
- `std::bad_array_new_length` and not `std::length_error`: that is what `std::allocator::allocate` throws ([allocator.members]). `std::vector` checks `max_size()` itself and throws `length_error` before it ever gets here.
- `std::numeric_limits<std::size_t>::max() / sizeof(T)` is the true limit. `std::allocator_traits::max_size` is usually smaller (libstdc++ and libc++ use `PTRDIFF_MAX / sizeof(T)`), but `allocate` itself only has to reject requests whose size cannot be represented.

## Now read the real one

- libstdc++: `__new_allocator::allocate` in [`bits/new_allocator.h`](https://github.com/gcc-mirror/gcc/blob/master/libstdc%2B%2B-v3/include/bits/new_allocator.h) checks `__n > this->_M_max_size()`, throws `bad_array_new_length` when the size is not representable, and uses `std::align_val_t` when `alignof(_Tp) > __STDCPP_DEFAULT_NEW_ALIGNMENT__`. `deallocate` uses the matching sized, aligned form.
- libc++: `std::__libcpp_allocate` and `std::__libcpp_deallocate` in [`__new/allocate.h`](https://github.com/llvm/llvm-project/blob/main/libcxx/include/__new/allocate.h) pick the aligned overloads with `__is_overaligned_for_new`; the overflow check is in `allocator::allocate` in [`__memory/allocator.h`](https://github.com/llvm/llvm-project/blob/main/libcxx/include/__memory/allocator.h).
- MSVC STL: `_Allocate` and `_Deallocate` in [`stl/inc/xmemory`](https://github.com/microsoft/STL/blob/main/stl/inc/xmemory) select `_Default_allocate_traits` or the aligned path, and `_Get_size_of_n` throws `bad_array_new_length` on overflow.

Standard: [allocator.members], [new.delete.single], [basic.align]. cppreference: [`operator new`](https://en.cppreference.com/w/cpp/memory/new/operator_new), [`operator delete`](https://en.cppreference.com/w/cpp/memory/new/operator_delete), [`std::bad_array_new_length`](https://en.cppreference.com/w/cpp/memory/new/bad_array_new_length).
