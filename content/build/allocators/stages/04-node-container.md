## Your task

Write `my::forward_list<T, A = my::allocator<T>>` in `include/my/forward_list.hpp`: a singly linked list that uses its allocator the way the standard containers do.

```cpp
using value_type = T;
using allocator_type = A;

forward_list() = default;
explicit forward_list(const A& a);
~forward_list();
A get_allocator() const;

bool empty() const;
T& front();  const T& front() const;
void push_front(const T& value);
void push_front(T&& value);
template <class... Args> T& emplace_front(Args&&... args);
void pop_front();
void clear() noexcept;

iterator begin();  iterator end();              // forward iterators
const_iterator begin() const;  const_iterator end() const;
```

The list never allocates a `T`. It allocates *nodes*, each holding a `next` pointer and the element, so it rebinds its allocator: `using node_alloc = typename my::allocator_traits<A>::template rebind_alloc<node>;`. It stores that `node_alloc`, gets one node per element from it, constructs the element with `node_traits::construct(alloc, std::addressof(n->value), args...)`, and on removal destroys it with `node_traits::destroy` and returns the node with `node_traits::deallocate(alloc, n, 1)`.

## What the tests check

The tests mostly use `CountingAlloc<T>`, a stateful allocator that records every block in a ledger (which allocator id made it, `n`, element type and size) and counts its `construct` and `destroy` calls.

- A default-constructed list is empty and allocates nothing.
- `push_front` adds at the front; iteration runs front to back.
- One allocation per element, of `n == 1`, through the allocator rebound to a type that is *not* `T` and is larger than `T`.
- Elements are constructed and destroyed through `allocator_traits` (the counting `construct`/`destroy` see every element).
- `pop_front` and `clear` destroy and deallocate exactly once, and the list is usable again after `clear`.
- `push_front(const T&)` copies once; `push_front(T&&)` moves once and copies nothing; `emplace_front(args...)` constructs in place and returns the new element.
- Types with no default constructor and move-only types work.
- If constructing the element throws, the node is deallocated and the list is unchanged.
- The allocator passed to the constructor is returned by `get_allocator()`, and every node comes from it.
- Iterators satisfy `std::forward_iterator` (mutable and const), work with `std::find_if` and `std::distance`, and range-for works.
- `MinimalAlloc` (no `construct`/`destroy` members) and `my::allocator` work; a 20000-element list is destroyed completely.

## Hints

- Keep the head inside the list object: a `node_base { node_base* next; }` member works as a "before begin" node, so an empty list needs no allocation and `push_front` is the same code whether or not the list is empty.
- Put the element in a `union { T value; };` inside `node`, so allocating a node does not construct a `T`. You construct it separately, through the traits.
- Write one `make_node(args...)` that allocates, constructs inside `try`, and on exception deallocates and rethrows. Every insertion uses it.
- Store the allocator with `[[no_unique_address]]` so a stateless allocator costs nothing.
- A forward iterator needs `iterator_category` (or `iterator_concept`), `value_type`, `difference_type`, `*`, `->`, pre- and post-`++` and `==`. Make the const iterator constructible from the non-const one.

## Gotchas

- Destroy the element *and* deallocate the node, in that order, and read `next` before you free the node.
- `node_traits::construct(alloc, n, ...)` would construct a whole node; you want only the element: pass `std::addressof(n->value)`.
- `std::allocator_traits<A>::rebind_alloc` would also compile here, but the tests use your traits through the challenge's rules; build on stage 3.
- Recursion in the destructor (a node destroying its `next`) overflows the stack for long lists. Loop instead.

## Now read the real one

- libstdc++: [`bits/forward_list.h`](https://github.com/gcc-mirror/gcc/blob/master/libstdc%2B%2B-v3/include/bits/forward_list.h). `_Fwd_list_node_base` is the before-begin head, `_Fwd_list_node` stores the value in `__gnu_cxx::__aligned_buffer`, and `_Fwd_list_base::_M_create_node` allocates and constructs with the rollback you just wrote.
- libc++: [`forward_list`](https://github.com/llvm/llvm-project/blob/main/libcxx/include/forward_list). `__forward_list_base` holds the before-begin node and the rebound node allocator; `__create_node` uses a `__allocation_guard`-style rollback.
- MSVC STL: [`stl/inc/forward_list`](https://github.com/microsoft/STL/blob/main/stl/inc/forward_list), with `_Flist_node` and the `_Alnode` rebound allocator type.

Standard: [forward.list], [container.alloc.reqmts]. cppreference: [`std::forward_list`](https://en.cppreference.com/w/cpp/container/forward_list).
