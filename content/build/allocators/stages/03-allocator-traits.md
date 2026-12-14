## Your task

Write `my::allocator_traits<A>` in `include/my/allocator_traits.hpp`. Containers never talk to an allocator directly; they go through the traits, which forward to `A` when `A` declares a member and supply the standard default when it does not.

| member | if `A` declares it | otherwise |
|---|---|---|
| `allocator_type`, `value_type` | — | `A`, `A::value_type` |
| `pointer` | `A::pointer` | `value_type*` |
| `const_pointer` | `A::const_pointer` | `pointer_traits<pointer>::rebind<const value_type>` |
| `void_pointer`, `const_void_pointer` | `A::...` | `pointer_traits<pointer>::rebind<void>` / `<const void>` |
| `difference_type` | `A::difference_type` | `pointer_traits<pointer>::difference_type` |
| `size_type` | `A::size_type` | `std::make_unsigned_t<difference_type>` |
| `propagate_on_container_copy_assignment`, `..._move_assignment`, `..._swap` | `A::...` | `std::false_type` |
| `is_always_equal` | `A::is_always_equal` | `std::is_empty<A>::type` |
| `rebind_alloc<U>` | `A::rebind<U>::other` | `Alloc<U, Args...>` when `A` is `Alloc<T, Args...>` |
| `rebind_traits<U>` | — | `allocator_traits<rebind_alloc<U>>` |
| `allocate(a, n)`, `deallocate(a, p, n)` | — | `a.allocate(n)`, `a.deallocate(p, n)` |
| `construct(a, p, args...)` | `a.construct(p, args...)` | `std::construct_at(p, args...)` |
| `destroy(a, p)` | `a.destroy(p)` | `std::destroy_at(p)` |
| `max_size(a)` | `a.max_size()` | `numeric_limits<size_type>::max() / sizeof(value_type)` |
| `select_on_container_copy_construction(a)` | `a.select_on_container_copy_construction()` | `a` |

## What the tests check

The tests use allocators that declare different subsets of the members:

- `MinimalAlloc<T>` declares only `value_type`, `allocate`, `deallocate` and `==`: every trait takes its default. It is an empty class, so `is_always_equal` must be `std::true_type` itself.
- `ShortDiffAlloc<T>` declares only `difference_type = short`, so `size_type` must be `unsigned short` (derived from *your* `difference_type`, not from `std::ptrdiff_t`). `PartialAlloc<T>` declares only `size_type = unsigned short`.
- `FullAlloc<T>` declares everything: the pointer types, short sizes, all three propagation traits as `true_type`, a nested `rebind` to a different template (`RebindTarget<U>`), counting `construct`/`destroy`, `max_size() == 42`, and a `select_on_container_copy_construction` that marks its result. Each must be used.
- `TaggedAlloc<int, SomeTag>` rebinds to `TaggedAlloc<long, SomeTag>`: the extra template argument is kept. `LedgerAlloc` has non-type template parameters, so only its nested `rebind` can rebind it.
- Without `construct`/`destroy` members, elements are constructed with perfect forwarding (an rvalue is moved, not copied) and destroyed exactly once.
- `max_size` is `noexcept`; for `PartialAlloc<std::uint32_t>` the default is `65535 / 4`.
- The traits of `my::allocator` itself work and report `is_always_equal`.

Type checks are `CHECK`s, not `static_assert`s, so one wrong default is a readable test failure instead of a compile error.

## Hints

- Detect a member type with a constrained partial specialization:

  ```cpp
  template <class A> struct pointer_of { using type = typename A::value_type*; };
  template <class A> requires requires { typename A::pointer; }
  struct pointer_of<A> { using type = typename A::pointer; };
  ```

  Some defaults depend on other traits (`size_type` on `difference_type`, `const_pointer` on `pointer`), so give the helper the extra parameter it needs.
- For "replace the first template argument", partially specialize on `template <class, class...> class Alloc` and produce `Alloc<U, Args...>`.
- For the static functions, `if constexpr (requires { a.construct(p, std::forward<Args>(args)...); })` picks the member when it exists and the default otherwise, in one function body.

## Gotchas

- Do not default `is_always_equal` to `true_type`. A stateful allocator that forgets to declare it would then be treated as interchangeable and lose its state. `std::is_empty` is the standard's heuristic.
- `rebind_alloc<value_type>` should give back `A` itself. libstdc++ asserts this for every allocator used with its containers.
- `construct` takes `T*` for any `T`, not just `value_type*`: containers construct node members and pairs through the traits of an allocator rebound to something else.

## Now read the real one

- libstdc++: [`bits/alloc_traits.h`](https://github.com/gcc-mirror/gcc/blob/master/libstdc%2B%2B-v3/include/bits/alloc_traits.h). `__allocator_traits_base` holds the detection helpers (`__pointer`, `__c_pointer`, `__pocca`, ...), `__alloc_rebind` and `__replace_first_arg` (in [`bits/ptr_traits.h`](https://github.com/gcc-mirror/gcc/blob/master/libstdc%2B%2B-v3/include/bits/ptr_traits.h)) implement rebinding, and `construct` uses a `requires` check in C++20 mode.
- libc++: [`__memory/allocator_traits.h`](https://github.com/llvm/llvm-project/blob/main/libcxx/include/__memory/allocator_traits.h), one small detection struct per member (`__pointer`, `__const_pointer`, `__size_type`, `__allocator_traits_rebind`, ...).
- MSVC STL: [`stl/inc/xmemory`](https://github.com/microsoft/STL/blob/main/stl/inc/xmemory) has two implementations: `_Default_allocator_traits` for allocators that declare nothing extra (fast to compile) and `_Normal_allocator_traits` for everything else, selected by `_Is_default_allocator`.

Standard: [allocator.traits], [allocator.requirements.general]. cppreference: [`std::allocator_traits`](https://en.cppreference.com/w/cpp/memory/allocator_traits).
