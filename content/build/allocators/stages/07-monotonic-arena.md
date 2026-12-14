## Your task

Write `my::monotonic_buffer_resource`, derived from `std::pmr::memory_resource`. It hands out memory by bumping a pointer and never reuses it until `release()`.

```cpp
monotonic_buffer_resource();                                    // upstream: get_default_resource()
explicit monotonic_buffer_resource(std::pmr::memory_resource* upstream);
explicit monotonic_buffer_resource(std::size_t initial_size);
monotonic_buffer_resource(std::size_t initial_size, std::pmr::memory_resource* upstream);
monotonic_buffer_resource(void* buffer, std::size_t size);
monotonic_buffer_resource(void* buffer, std::size_t size, std::pmr::memory_resource* upstream);
monotonic_buffer_resource(const monotonic_buffer_resource&) = delete;
~monotonic_buffer_resource();                                   // release()

void release();
std::pmr::memory_resource* upstream_resource() const;
```

- `do_allocate(bytes, alignment)`: align the current pointer, and if the block fits in what is left, bump past it. Otherwise get a new block from upstream, larger than the previous one (geometric growth) and at least big enough for the request, and carve from that.
- `do_deallocate`: nothing.
- `release()`: return every upstream block with the exact `(bytes, alignment)` it was allocated with, and start again from the initial buffer.
- `do_is_equal`: identity.

## What the tests check

All upstream traffic goes through `TrackingResource`, which checks each deallocation against its allocation and reports blocks still live when it is destroyed.

- Constructors record the upstream (the default ones use the default resource) and allocate nothing yet.
- With an initial buffer, requests are served from the buffer first, without touching upstream; when it is full, the next block comes from upstream.
- An alignment sweep (1 to 256, sizes 1 to 1000, from a deliberately misaligned buffer) returns aligned pointers, and no two blocks overlap or corrupt each other.
- `deallocate` does nothing; memory is not reused before `release()`.
- 20000 allocations of 64 bytes take at most 40 upstream calls (O(log N)). With `initial_size` 4096 the first upstream block is at least 4096 bytes.
- A 1 MiB, 4096-aligned request works after small ones.
- `release()` and the destructor give back every upstream block with matching sizes; the resource is usable after `release()`, and the initial buffer is used again.
- Over `null_memory_resource()`, a 256-byte buffer serves a few blocks and then throws `std::bad_alloc`; after `release()` it serves from the buffer again.
- A `forward_list` of pmr strings on a stack arena makes zero global allocations.

## Hints

- `std::align(alignment, bytes, ptr, space)` does the alignment arithmetic and tells you whether the block fits.
- Keep the upstream blocks in an intrusive list: put a small header (previous block, size, alignment) at the start of each upstream block. `release()` walks that list.
- Ask upstream for `max(next_size, bytes + header + alignment slack)` and with the alignment of the request (at least the header's), then grow `next_size`.

## Gotchas

- Remember the alignment you asked upstream for. `deallocate` must pass back the same pair, and a pool or a `TrackingResource` upstream will notice.
- Do not free the initial buffer: it is not yours.
- A monotonic resource is the right tool when everything dies together (a request, a frame, a parse). Used for long-lived, churning data it just grows.

## Now read the real one

- libstdc++: [`src/c++17/memory_resource.cc`](https://github.com/gcc-mirror/gcc/blob/master/libstdc%2B%2B-v3/src/c%2B%2B17/memory_resource.cc): `monotonic_buffer_resource::_M_new_buffer` and the `_Chunk` list, which stores its bookkeeping at the *end* of each upstream block; the fast path `do_allocate` is inline in [`bits/memory_resource.h`](https://github.com/gcc-mirror/gcc/blob/master/libstdc%2B%2B-v3/include/bits/memory_resource.h) or [`memory_resource`](https://github.com/gcc-mirror/gcc/blob/master/libstdc%2B%2B-v3/include/std/memory_resource). Growth factor 1.5.
- libc++: [`__memory_resource/monotonic_buffer_resource.h`](https://github.com/llvm/llvm-project/blob/main/libcxx/include/__memory_resource/monotonic_buffer_resource.h) and `monotonic_buffer_resource::do_allocate` in [`src/memory_resource.cpp`](https://github.com/llvm/llvm-project/blob/main/libcxx/src/memory_resource.cpp), which allocates *downwards* from the end of each chunk.
- MSVC STL: `monotonic_buffer_resource` in [`stl/inc/memory_resource`](https://github.com/microsoft/STL/blob/main/stl/inc/memory_resource).

Standard: [mem.res.monotonic.buffer]. cppreference: [`std::pmr::monotonic_buffer_resource`](https://en.cppreference.com/w/cpp/memory/monotonic_buffer_resource), [`std::align`](https://en.cppreference.com/w/cpp/memory/align).
