// my/allocator_traits.hpp - YOUR std::allocator_traits (stage 3).
//
// Spec: https://cppatlas.com/build/allocators/allocator-traits
//
// Containers never talk to an allocator directly. They ask
// allocator_traits<A>, which forwards to A when A provides a member and
// supplies a default when it does not. That is what lets an allocator be as
// small as value_type + allocate + deallocate.
//
// my::allocator_traits<A> needs (the tests check each one, with allocators
// that provide it and allocators that do not):
//
//   allocator_type, value_type
//   pointer          A::pointer          else value_type*
//   const_pointer    A::const_pointer    else pointer_traits<pointer>::rebind<const value_type>
//   difference_type  A::difference_type  else pointer_traits<pointer>::difference_type
//   size_type        A::size_type        else std::make_unsigned_t<difference_type>
//   propagate_on_container_copy_assignment / _move_assignment / _swap
//                    A::...              else std::false_type
//   is_always_equal  A::is_always_equal  else std::is_empty<A>::type
//   template <class U> using rebind_alloc  = A::rebind<U>::other if it exists,
//                    else Alloc<U, Args...> when A is Alloc<T, Args...>
//   template <class U> using rebind_traits = allocator_traits<rebind_alloc<U>>
//   static pointer allocate(A&, size_type n)
//   static void deallocate(A&, pointer p, size_type n)
//   static void construct(A&, T* p, Args&&...)  a.construct(...) else std::construct_at
//   static void destroy(A&, T* p)               a.destroy(p) else std::destroy_at
//   static size_type max_size(const A&) noexcept
//                    a.max_size() else numeric_limits<size_type>::max() / sizeof(value_type)
//   static A select_on_container_copy_construction(const A&)
//                    a.select_on_container_copy_construction() else a copy of a
//
// Detection: `if constexpr (requires { a.construct(p, args...); })` for the
// functions, and a partial specialization constrained with
// `requires requires { typename A::pointer; }` for the types.
//
// Everything below is missing on purpose. When stage 3 runs, the grader lists
// exactly which members to add.
#pragma once

#include <cstddef>
#include <limits>
#include <memory>       // std::pointer_traits, std::construct_at, std::destroy_at
#include <type_traits>
#include <utility>

namespace my {

template <class A>
struct allocator_traits {
    using allocator_type = A;
    using value_type = typename A::value_type;

    // TODO(stage 3): the rest of the table above.
};

}  // namespace my
