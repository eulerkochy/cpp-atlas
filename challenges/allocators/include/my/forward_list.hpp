// my/forward_list.hpp - YOUR allocator-aware singly linked list (stages 4-5).
//
// Specs: https://cppatlas.com/build/allocators/node-container
//        https://cppatlas.com/build/allocators/propagation
//
// The point of this file is the allocator, not the list. A node-based
// container never allocates a T: it allocates NODES. So it rebinds its
// allocator to the node type and talks to it only through your
// my::allocator_traits:
//
//     using node_alloc  = typename my::allocator_traits<A>::template rebind_alloc<node>;
//     using node_traits = my::allocator_traits<node_alloc>;
//     node* n = node_traits::allocate(alloc_, 1);                     // raw memory for ONE node
//     node_traits::construct(alloc_, std::addressof(n->value), args...);   // the element
//     ...
//     node_traits::destroy(alloc_, std::addressof(n->value));
//     node_traits::deallocate(alloc_, n, 1);
//
// Stage 4 (node-container) needs:
//   forward_list()                         default constructor
//   explicit forward_list(const A& a)      remembers `a` (stateful allocators)
//   ~forward_list()                        destroys and deallocates every node
//   A get_allocator() const
//   bool empty() const
//   T& front(), const T& front() const
//   void push_front(const T&), void push_front(T&&)
//   template <class... Args> T& emplace_front(Args&&...)
//   void pop_front(), void clear() noexcept
//   begin()/end() (and const overloads): a forward iterator
// Stage 5 (propagation) adds copy/move construction and assignment, the
// allocator-extended constructors forward_list(const forward_list&, const A&)
// and forward_list(forward_list&&, const A&), and swap.
//
// Everything is missing on purpose: the grader lists what to add.
#pragma once

#include <cstddef>
#include <iterator>
#include <memory>
#include <type_traits>
#include <utility>

#include <my/allocator.hpp>
#include <my/allocator_traits.hpp>

namespace my {

template <class T, class A = my::allocator<T>>
class forward_list {
public:
    using value_type = T;
    using allocator_type = A;

    // TODO(stage 4): the members listed above.

    // Copying and moving are stage 5. Until then they are disabled, so the
    // compiler-generated versions cannot silently share (and double-free) nodes.
    forward_list() = default;
    forward_list(const forward_list&) = delete;
    forward_list& operator=(const forward_list&) = delete;
};

}  // namespace my
