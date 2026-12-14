## Your task

Give `my::forward_list` copy, move and swap, with a *stateful* allocator. A node may only be freed through an allocator that compares equal to the one that allocated it, and the `propagate_on_container_*` traits decide whether the allocator travels with the contents.

```cpp
forward_list(const forward_list& other);
forward_list(const forward_list& other, const A& a);
forward_list(forward_list&& other) noexcept;
forward_list(forward_list&& other, const A& a);
forward_list& operator=(const forward_list& other);
forward_list& operator=(forward_list&& other) noexcept(/* see below */);
void swap(forward_list& other);
```

The rules, with `traits = allocator_traits<node_alloc>`:

| operation | allocator of the result | nodes |
|---|---|---|
| copy constructor | `traits::select_on_container_copy_construction(other.alloc)` | new nodes, element copies |
| `(other, a)` copy | `a` | new nodes, element copies |
| move constructor | moved from `other` | stolen, no element operations |
| `(other, a)` move | `a` | stolen if `a == other.alloc`, otherwise new nodes and element moves |
| copy assignment | `other.alloc` if POCCA, else unchanged | old nodes freed through the *old* allocator, then copies |
| move assignment | `other.alloc` if POCMA, else unchanged | stolen if POCMA or the allocators are equal, otherwise element moves into nodes from your own allocator |
| `swap` | swapped if POCS, else unchanged | head pointers swapped |

Move assignment is `noexcept(traits::propagate_on_container_move_assignment::value || traits::is_always_equal::value)`: only then can it never need new nodes.

## What the tests check

The tests use `LedgerAlloc<T, POCCA, POCMA, POCS>` (an `id`; equal iff ids match) and `SelectAlloc<T>`, whose `select_on_container_copy_construction` returns id 77. The ledger reports any node freed through an allocator with a different id.

- Copy construction copies each element once, in order, and uses the selected allocator; the allocator-extended copy uses the one given.
- A copy constructor that throws midway frees everything it built.
- Copy assignment with POCCA true and unequal allocators frees the old nodes through the old allocator and adopts the source's; with POCCA false it keeps its own allocator and allocates from it. Self-assignment changes nothing; a throwing copy assignment leaks nothing.
- Move construction steals: no element operations, no allocations, same allocator. The allocator-extended move with an unequal allocator moves element by element (no copies); with an equal one it steals.
- Move assignment with POCMA false and unequal allocators moves element by element into nodes from the destination's allocator (also into a non-empty destination); with POCMA true or equal allocators it steals with no element constructions.
- Move assignment of `forward_list<T, my::allocator<T>>` is `noexcept` and steals.
- `swap` with POCS true trades contents and allocators with no element operations; with equal allocators it trades contents.

## Hints

- Write two helpers and build everything from them: `append_copies(first, last)` and `append_moves(first, last)`, both appending at the tail through your own allocator (keep a pointer to the last `next` field). A constructor that throws must clean up itself: its destructor will not run.
- For copy assignment with POCCA, call `clear()` *before* replacing the allocator, so the old nodes go back to the allocator that made them.
- Dispatch on the traits with `if constexpr`; the branches that cannot happen for a given allocator should not even be instantiated.

## Gotchas

- Stealing nodes across unequal allocators compiles, runs, and is wrong: the destination will later free them through an allocator that never allocated them. With pmr this frees arena memory into a pool.
- Swapping two lists with unequal allocators and POCS false is undefined behavior in the standard. The tests never do it; you may assert.
- libc++'s `std::forward_list` move assignment is not `noexcept` for an allocator that is merely `is_always_equal`, so the `noexcept` test uses `my::allocator` (which, like `std::allocator`, also sets POCMA).

## Now read the real one

- libstdc++: [`bits/alloc_traits.h`](https://github.com/gcc-mirror/gcc/blob/master/libstdc%2B%2B-v3/include/bits/alloc_traits.h) has `__alloc_on_copy`, `__alloc_on_move` and `__alloc_on_swap`; [`bits/forward_list.h`](https://github.com/gcc-mirror/gcc/blob/master/libstdc%2B%2B-v3/include/bits/forward_list.h) dispatches move assignment to `_M_move_assign(..., true_type)` or `(..., false_type)`, and [`bits/forward_list.tcc`](https://github.com/gcc-mirror/gcc/blob/master/libstdc%2B%2B-v3/include/bits/forward_list.tcc) has copy assignment.
- libc++: [`forward_list`](https://github.com/llvm/llvm-project/blob/main/libcxx/include/forward_list), `__move_assign(forward_list&, true_type)` / `(…, false_type)` and `__copy_assign_alloc` / `__move_assign_alloc` in the base class.
- MSVC STL: [`stl/inc/forward_list`](https://github.com/microsoft/STL/blob/main/stl/inc/forward_list) and the `_Pocca`, `_Pocma` and `_Pocs` helpers in [`stl/inc/xmemory`](https://github.com/microsoft/STL/blob/main/stl/inc/xmemory).

Standard: [container.alloc.reqmts], [allocator.requirements.general] (the propagation members). cppreference: [*AllocatorAwareContainer*](https://en.cppreference.com/w/cpp/named_req/AllocatorAwareContainer).
