## Your task

Write `my::pool_options` and `my::unsynchronized_pool_resource`. A pool keeps a *size class* for each block size up to `largest_required_pool_block`; each class has a free list of fixed-size blocks carved from chunks it gets from upstream. Freed blocks go back on their class's list and are reused.

```cpp
struct pool_options {
    std::size_t max_blocks_per_chunk = 0;
    std::size_t largest_required_pool_block = 0;
};

unsynchronized_pool_resource();                                  // upstream: get_default_resource()
explicit unsynchronized_pool_resource(std::pmr::memory_resource* upstream);
explicit unsynchronized_pool_resource(const pool_options& opts);
unsynchronized_pool_resource(const pool_options& opts, std::pmr::memory_resource* upstream);
unsynchronized_pool_resource(const unsynchronized_pool_resource&) = delete;
~unsynchronized_pool_resource();                                 // release()

void release();
std::pmr::memory_resource* upstream_resource() const;
pool_options options() const;                                    // the values in use
```

- `do_allocate(bytes, alignment)`: pick the smallest class that fits `max(bytes, alignment)`. If its free list is empty, get a chunk from upstream (growing chunk sizes, up to `max_blocks_per_chunk` blocks) and thread its blocks onto the list. Pop one.
- `do_deallocate`: push the block back onto its class's list.
- Requests above `largest_required_pool_block` go straight to upstream, and come back from there on `deallocate`.
- `release()` returns every chunk and every large block to upstream.

`options()` reports the values actually used. A zero means "pick a default", and implementations may round values (up, for `largest_required_pool_block`).

## What the tests check

- Constructors record the upstream; `options()` are non-zero, and a requested `largest_required_pool_block` of 512 is reported as at least 512.
- Blocks of sizes 1 to 500 at alignments 1 to 16, plus `allocate(48, 16)` and `allocate(64, 64)`, are aligned, do not overlap, and keep their contents.
- Reuse: after a warm-up round, 50 more rounds of the same 200 allocations and frees make no new upstream calls.
- 10000 allocations of 16 bytes make at most 200 upstream calls.
- A request four times `largest_required_pool_block` is passed upstream as one request of at least that size, and deallocating it returns those bytes to upstream.
- `release()` and the destructor return everything (chunks and large blocks); the pool is usable after `release()`.
- A 20000-step seeded random stress of allocations and frees (sizes 1 to 10000, alignments 1 to 16) never returns overlapping blocks or corrupts a live one.
- Capstone: a `forward_list` of pmr strings on your pool, over your arena, over a 1 MiB buffer, over `null_memory_resource()`, filled and drained repeatedly and copied, makes zero global allocations.

Chunk sizes, the size classes and their growth are your choice; the tests only bound the number of upstream calls.

## Hints

- Power-of-two classes from 8 bytes make the class index `countr_zero(bit_ceil(max(bytes, alignment, 8))) - 3`. A block of size `2^k` carved from a chunk aligned to `2^k` is automatically aligned to anything up to `2^k`.
- The free list is intrusive: a free block stores the pointer to the next free block in its own first bytes, so it needs no memory of its own.
- Record each chunk (base, size, alignment) so `release()` can return it. A small header at the end of the chunk, linked into a per-class list, works.
- For large blocks, put a header in front of the block (or keep a separate list) so `deallocate` and `release()` can find the upstream allocation.

## Gotchas

- The pool computes the class from `(bytes, alignment)` in both `allocate` and `deallocate`. They must agree, so never round differently in the two places.
- Writing the free-list pointer into a block that is still in use corrupts the user's data; the stress test fills each live block with a pattern and checks it before freeing.
- `unsynchronized` means exactly that: no locking. `synchronized_pool_resource` is the same design with a mutex (or per-thread pools).

## Now read the real one

- libstdc++: [`src/c++17/memory_resource.cc`](https://github.com/gcc-mirror/gcc/blob/master/libstdc%2B%2B-v3/src/c%2B%2B17/memory_resource.cc): `__pool_resource` with `_Pool` objects, each a vector of `chunk`s that track free blocks with a *bitset* instead of a free list, a fixed table of `pool_sizes`, and `big_block` records for large requests, kept in a vector allocated from upstream.
- libc++: `unsynchronized_pool_resource` in [`src/memory_resource.cpp`](https://github.com/llvm/llvm-project/blob/main/libcxx/src/memory_resource.cpp): `__fixed_pool` per power-of-two class with an intrusive free list and chunk footers, and an `__adhoc_pool` for large blocks.
- MSVC STL: `unsynchronized_pool_resource` in [`stl/inc/memory_resource`](https://github.com/microsoft/STL/blob/main/stl/inc/memory_resource), with `_Pool` objects holding intrusive free lists.

Standard: [mem.res.pool]. cppreference: [`std::pmr::unsynchronized_pool_resource`](https://en.cppreference.com/w/cpp/memory/unsynchronized_pool_resource), [`std::pmr::pool_options`](https://en.cppreference.com/w/cpp/memory/pool_options).
