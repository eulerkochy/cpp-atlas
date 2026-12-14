// my/memory_resource.hpp - YOUR std::pmr (stages 6-8).
//
// Specs: https://cppatlas.com/build/allocators/polymorphic-allocator
//        https://cppatlas.com/build/allocators/monotonic-arena
//        https://cppatlas.com/build/allocators/pool-resource
//
// Your resources derive from the STANDARD base class std::pmr::memory_resource
// (that is what makes them pluggable into std::pmr containers), and override
//   void* do_allocate(std::size_t bytes, std::size_t alignment);
//   void  do_deallocate(void* p, std::size_t bytes, std::size_t alignment);
//   bool  do_is_equal(const std::pmr::memory_resource& other) const noexcept;
//
// Stage 6 (polymorphic-allocator):
//   std::pmr::memory_resource* my::new_delete_resource() noexcept;
//   std::pmr::memory_resource* my::null_memory_resource() noexcept;
//   template <class T> class my::polymorphic_allocator {
//       value_type; polymorphic_allocator() noexcept (uses std::pmr::get_default_resource());
//       polymorphic_allocator(std::pmr::memory_resource*) noexcept (implicit);
//       converting copy from polymorphic_allocator<U>; T* allocate(n); deallocate(p, n);
//       construct(U* p, Args&&...) (uses-allocator construction);
//       select_on_container_copy_construction(); resource(); operator==
//   };
// Stage 7 (monotonic-arena):  class my::monotonic_buffer_resource
//   (constructors (), (upstream), (initial_size[, upstream]),
//   (buffer, size[, upstream]); release(); upstream_resource(); not copyable)
// Stage 8 (pool-resource):  struct my::pool_options and
//   class my::unsynchronized_pool_resource
//   (constructors (), (upstream), (const pool_options&[, upstream]); release();
//   upstream_resource(); options(); not copyable)
//
// The declarations below exist so the earlier stages compile. They are empty
// or throw on purpose: the grader lists what each stage needs.
#pragma once

#include <bit>
#include <cstddef>
#include <cstdint>
#include <limits>
#include <memory>
#include <memory_resource>  // std::pmr::memory_resource, get_default_resource
#include <new>
#include <stdexcept>
#include <utility>

namespace my {

// ---------------------------------------------------------------- stage 6
inline std::pmr::memory_resource* new_delete_resource() noexcept {
    // TODO(stage 6): return a pointer to a (function-local static) resource
    // that allocates with ::operator new and frees with ::operator delete,
    // honouring the alignment.
    return nullptr;  // placeholder: this stage is not implemented yet
}

inline std::pmr::memory_resource* null_memory_resource() noexcept {
    // TODO(stage 6): a resource whose allocate always throws std::bad_alloc.
    return nullptr;  // placeholder: this stage is not implemented yet
}

template <class T>
class polymorphic_allocator {
    // TODO(stage 6)
};

// ---------------------------------------------------------------- stage 7
class monotonic_buffer_resource {
    // TODO(stage 7): derive from std::pmr::memory_resource.
};

// ---------------------------------------------------------------- stage 8
struct pool_options {
    std::size_t max_blocks_per_chunk = 0;
    std::size_t largest_required_pool_block = 0;
};

class unsynchronized_pool_resource {
    // TODO(stage 8): derive from std::pmr::memory_resource.
};

}  // namespace my
