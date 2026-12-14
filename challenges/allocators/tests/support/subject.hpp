// tests/support/subject.hpp - the ONE place that decides what the subject is.
//
//   default              #include <my/allocator.hpp>, <my/allocator_traits.hpp>,
//                        <my/forward_list.hpp>, <my/memory_resource.hpp>
//                        (the learner's headers)
//   -DUSE_STD=ON         CMake defines CPPATLAS_USE_STD and every my:: name
//                        becomes the standard one:
//                          my::allocator               std::allocator
//                          my::allocator_traits        std::allocator_traits
//                          my::forward_list            std::forward_list
//                          my::polymorphic_allocator   std::pmr::polymorphic_allocator
//                          my::monotonic_buffer_resource, my::unsynchronized_pool_resource,
//                          my::pool_options, my::new_delete_resource(),
//                          my::null_memory_resource()  their std::pmr counterparts
//
// USE_STD keeps the tests honest: every test must pass against the standard
// library on both libstdc++ and libc++, so tests may only assert what the
// standard guarantees (no exact block sizes, growth factors or chunk sizes of
// the pmr resources, no particular moved-from state).
//
// Inside CPPATLAS_TEST bodies the subject is reached through the body's
// template parameters (allocator, allocator_traits, forward_list,
// polymorphic_allocator, monotonic_buffer_resource,
// unsynchronized_pool_resource, pool_options); see preflight.hpp.
#pragma once

#include <memory_resource>

#if defined(CPPATLAS_USE_STD)

#include <forward_list>
#include <memory>

namespace my {
using std::allocator;
using std::allocator_traits;
using std::forward_list;
using std::pmr::monotonic_buffer_resource;
using std::pmr::new_delete_resource;
using std::pmr::null_memory_resource;
using std::pmr::polymorphic_allocator;
using std::pmr::pool_options;
using std::pmr::unsynchronized_pool_resource;
}  // namespace my

namespace cppatlas {
inline constexpr bool testing_std = true;
}

#else

#include <my/allocator.hpp>
#include <my/allocator_traits.hpp>
#include <my/forward_list.hpp>
#include <my/memory_resource.hpp>

namespace cppatlas {
inline constexpr bool testing_std = false;
}

#endif
