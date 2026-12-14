# Reference solution (private)

`include/my/*.hpp` is the canonical answer to all 8 stages: the learner's
starter headers, completed. CI builds the stage tests against it with
`-DCPPATLAS_SOLUTION=ON` to prove every stage is passable. It is not shipped
in the learner template.

## Design notes

- **`allocator<T>`** (stages 1-2): `::operator new(n * sizeof(T))`, or the
  `std::align_val_t` form when `alignof(T) > __STDCPP_DEFAULT_NEW_ALIGNMENT__`;
  `deallocate` uses the matching sized (and aligned) `operator delete`. An `n`
  whose byte count overflows throws `std::bad_array_new_length` before
  anything is allocated. Empty, so `is_always_equal` is true and
  `operator==` across all `allocator<U>` returns true;
  `propagate_on_container_move_assignment` is true like `std::allocator`.
- **`allocator_traits<A>`** (stage 3): each member type is detected with a
  constrained partial specialization ("`A::pointer` if it exists, else the
  default"); `size_type` defaults to `make_unsigned_t<difference_type>` of the
  traits' own `difference_type`. `rebind_alloc<U>` is `A::rebind<U>::other`
  when present, else the first template argument of `A` is replaced (keeping
  the others). `construct`, `destroy`, `max_size` and
  `select_on_container_copy_construction` use `if constexpr (requires {...})`
  and fall back to `std::construct_at`, `std::destroy_at`,
  `numeric_limits<size_type>::max() / sizeof(value_type)` and a copy.
- **`forward_list<T, A>`** (stages 4-5): the list object holds a
  `node_base` (just `next`) as the before-begin head, so an empty list
  allocates nothing; nodes are `node : node_base { union { T value; }; }`,
  allocated one at a time through `allocator_traits<A>::rebind_alloc<node>`
  (stored `[[no_unique_address]]`). Elements are constructed and destroyed
  with `node_traits::construct/destroy`, so a uses-allocator `construct` (like
  `polymorphic_allocator`'s) takes effect. `make_node` deallocates the node if
  constructing the element throws. Copy construction asks
  `select_on_container_copy_construction`; copy assignment frees through the
  old allocator before adopting the new one when POCCA is true; move
  assignment steals when POCMA is true or the allocators compare equal, and
  otherwise moves element by element into nodes from its own allocator
  (`noexcept` exactly when POCMA || is_always_equal); the allocator-extended
  move constructor does the same comparison. `swap` swaps allocators when POCS
  is true.
- **`memory_resource.hpp`** (stages 6-8): `new_delete_resource()` and
  `null_memory_resource()` are function-local statics.
  `polymorphic_allocator<T>` forwards `n * sizeof(T), alignof(T)`, does
  uses-allocator construction with `std::uninitialized_construct_using_allocator`,
  returns a default-resource allocator from
  `select_on_container_copy_construction`, and is not assignable.
  `monotonic_buffer_resource` bumps through the initial buffer with
  `std::align`, then through upstream blocks whose sizes grow geometrically
  (x2, at least 256 bytes, at least the request); each upstream block starts
  with a header (previous block, size, alignment) so `release()` can return
  every block with its exact `(bytes, alignment)` and reset to the initial
  buffer. `unsynchronized_pool_resource` has power-of-two size classes from 8
  bytes to `largest_required_pool_block` (default 4096, capped at 1 MiB); each
  class carves chunks (aligned to the class size, so any alignment up to the
  class size is honoured) into an intrusive free list, starting at 16 blocks
  per chunk and doubling up to `max_blocks_per_chunk`. Larger requests go
  upstream with a small header in a doubly linked list, so they can be freed
  individually and by `release()`. `options()` returns the normalized values.

## Extra tests

`tests/fuzz.cpp` runs random operation sequences on `my::forward_list`
(with `my::allocator` and with `polymorphic_allocator` over three pools, so
assignments cross unequal allocators) against `std::forward_list`, and random
allocate/deallocate traffic on a pool over an arena over a checking upstream
(alignment, overlap, contents, balanced upstream). Build from
`challenges/allocators`:

```sh
g++-16 -std=c++23 -Wall -Wextra -g -O1 -fsanitize=address,undefined -fno-sanitize=vptr \
  -isysroot "$(xcrun --show-sdk-path)" \
  -I solution/include solution/tests/fuzz.cpp -o /tmp/fuzz
/tmp/fuzz 300 200 4242     # sequences steps-per-sequence seed
```
