## Your task

In `include/my/memory_resource.hpp`, write the polymorphic layer. Your resources derive from the *standard* base class `std::pmr::memory_resource`, which has three private virtual functions to override:

```cpp
void* do_allocate(std::size_t bytes, std::size_t alignment);
void  do_deallocate(void* p, std::size_t bytes, std::size_t alignment);
bool  do_is_equal(const std::pmr::memory_resource& other) const noexcept;
```

1. `my::new_delete_resource()`: a pointer to a function-local static resource that uses `::operator new` / `::operator delete`, honouring the alignment.
2. `my::null_memory_resource()`: a pointer to a static resource whose `allocate` always throws `std::bad_alloc`. It is the upstream you put under a fixed buffer to make "out of space" an error instead of a silent heap allocation.
3. `my::polymorphic_allocator<T>`:

```cpp
using value_type = T;
polymorphic_allocator() noexcept;                       // std::pmr::get_default_resource()
polymorphic_allocator(std::pmr::memory_resource* r) noexcept;   // implicit
polymorphic_allocator(const polymorphic_allocator&) = default;
template <class U> polymorphic_allocator(const polymorphic_allocator<U>&) noexcept;
polymorphic_allocator& operator=(const polymorphic_allocator&) = delete;

T* allocate(std::size_t n);            // resource()->allocate(n * sizeof(T), alignof(T))
void deallocate(T* p, std::size_t n);
template <class U, class... Args> void construct(U* p, Args&&... args);
polymorphic_allocator select_on_container_copy_construction() const;   // the default resource
std::pmr::memory_resource* resource() const noexcept;
// ==, comparing *resource()
```

## What the tests check

- `new_delete_resource()` returns the same object every time, allocates 64-aligned memory when asked, frees with the matching `operator delete` form, and is equal to itself.
- `null_memory_resource()` throws `std::bad_alloc` for every request and is not equal to `new_delete_resource()`.
- `allocate(3)` for a 64-byte, 64-aligned type asks the resource for exactly `(192, 64)`; `deallocate` passes the same pair back. An overflowing `n` throws `bad_array_new_length` without calling the resource.
- The default constructor uses `std::pmr::get_default_resource()`; a resource pointer converts implicitly; rebinding keeps the resource; `==` compares resources.
- `select_on_container_copy_construction()` returns an allocator on the *default* resource, not this one, so a copied `forward_list` uses the default resource for its nodes and its strings.
- Uses-allocator construction: a `std::basic_string<char, std::char_traits<char>, polymorphic_allocator<char>>` constructed through the allocator gets the same resource, and so do both halves of a `std::pair` of them, with zero global allocations. A type that does not use allocators is just constructed.
- A `forward_list` of such strings on one resource makes exactly 20 resource allocations for 10 long strings (10 nodes, 10 buffers) and zero global ones.

## Hints

- `std::uninitialized_construct_using_allocator(p, *this, std::forward<Args>(args)...)` implements uses-allocator construction, including the special cases for `std::pair`. Your `construct` is one line.
- Your `forward_list` already calls `allocator_traits::construct`, which calls the allocator's `construct` when it has one. That is how the resource reaches the strings without the list knowing anything about pmr.
- `memory_resource::operator==` is `&a == &b || a.is_equal(b)`. Use it.

## Gotchas

- `polymorphic_allocator` is not assignable, and does not propagate: POCCA, POCMA and POCS are all false (the defaults). A container keeps its resource for life.
- Copying a container does *not* copy the resource; that is what `select_on_container_copy_construction` is for. It surprises people, and it is the standard behavior.
- `null_memory_resource()` and `new_delete_resource()` must be the same object on every call: resources compare by identity.

## Now read the real one

- libstdc++: [`memory_resource`](https://github.com/gcc-mirror/gcc/blob/master/libstdc%2B%2B-v3/include/std/memory_resource) and [`bits/memory_resource.h`](https://github.com/gcc-mirror/gcc/blob/master/libstdc%2B%2B-v3/include/bits/memory_resource.h) for `memory_resource` and `polymorphic_allocator`; the two global resources live in [`src/c++17/memory_resource.cc`](https://github.com/gcc-mirror/gcc/blob/master/libstdc%2B%2B-v3/src/c%2B%2B17/memory_resource.cc), constructed once and never destroyed.
- libc++: [`__memory_resource/polymorphic_allocator.h`](https://github.com/llvm/llvm-project/blob/main/libcxx/include/__memory_resource/polymorphic_allocator.h) and [`src/memory_resource.cpp`](https://github.com/llvm/llvm-project/blob/main/libcxx/src/memory_resource.cpp).
- MSVC STL: [`stl/inc/xpolymorphic_allocator.h`](https://github.com/microsoft/STL/blob/main/stl/inc/xpolymorphic_allocator.h) and [`stl/inc/memory_resource`](https://github.com/microsoft/STL/blob/main/stl/inc/memory_resource).

Standard: [mem.res.class], [mem.poly.allocator.class], [mem.res.global], [allocator.uses.construction]. cppreference: [`std::pmr::polymorphic_allocator`](https://en.cppreference.com/w/cpp/memory/polymorphic_allocator), [`std::uninitialized_construct_using_allocator`](https://en.cppreference.com/w/cpp/memory/uninitialized_construct_using_allocator).
