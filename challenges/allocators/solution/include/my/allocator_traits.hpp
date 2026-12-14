// my/allocator_traits.hpp - reference solution, stage 3.
#pragma once

#include <cstddef>
#include <limits>
#include <memory>
#include <type_traits>
#include <utility>

namespace my {

namespace traits_detail {

// pointer: A::pointer, else value_type*.
template <class A>
struct pointer_of {
    using type = typename A::value_type*;
};
template <class A>
    requires requires { typename A::pointer; }
struct pointer_of<A> {
    using type = typename A::pointer;
};

// const_pointer: A::const_pointer, else pointer rebound to const value_type.
template <class A, class P>
struct const_pointer_of {
    using type = typename std::pointer_traits<P>::template rebind<const typename A::value_type>;
};
template <class A, class P>
    requires requires { typename A::const_pointer; }
struct const_pointer_of<A, P> {
    using type = typename A::const_pointer;
};

// difference_type: A::difference_type, else pointer_traits<pointer>::difference_type.
template <class A, class P>
struct difference_of {
    using type = typename std::pointer_traits<P>::difference_type;
};
template <class A, class P>
    requires requires { typename A::difference_type; }
struct difference_of<A, P> {
    using type = typename A::difference_type;
};

// size_type: A::size_type, else make_unsigned_t<difference_type>.
template <class A, class D>
struct size_of {
    using type = std::make_unsigned_t<D>;
};
template <class A, class D>
    requires requires { typename A::size_type; }
struct size_of<A, D> {
    using type = typename A::size_type;
};

// The propagation traits: A::X, else false_type.
template <class A>
struct pocca {
    using type = std::false_type;
};
template <class A>
    requires requires { typename A::propagate_on_container_copy_assignment; }
struct pocca<A> {
    using type = typename A::propagate_on_container_copy_assignment;
};
template <class A>
struct pocma {
    using type = std::false_type;
};
template <class A>
    requires requires { typename A::propagate_on_container_move_assignment; }
struct pocma<A> {
    using type = typename A::propagate_on_container_move_assignment;
};
template <class A>
struct pocs {
    using type = std::false_type;
};
template <class A>
    requires requires { typename A::propagate_on_container_swap; }
struct pocs<A> {
    using type = typename A::propagate_on_container_swap;
};

// is_always_equal: A::is_always_equal, else is_empty<A>.
template <class A>
struct always_equal {
    using type = typename std::is_empty<A>::type;
};
template <class A>
    requires requires { typename A::is_always_equal; }
struct always_equal<A> {
    using type = typename A::is_always_equal;
};

// rebind_alloc<U>: A::rebind<U>::other, else Alloc<U, Args...> for A = Alloc<T, Args...>.
template <class A, class U>
struct replace_first;
template <template <class, class...> class Alloc, class T, class... Args, class U>
struct replace_first<Alloc<T, Args...>, U> {
    using type = Alloc<U, Args...>;
};
template <class A, class U>
struct rebind_of {
    using type = typename replace_first<A, U>::type;
};
template <class A, class U>
    requires requires { typename A::template rebind<U>::other; }
struct rebind_of<A, U> {
    using type = typename A::template rebind<U>::other;
};

}  // namespace traits_detail

template <class A>
struct allocator_traits {
    using allocator_type = A;
    using value_type = typename A::value_type;
    using pointer = typename traits_detail::pointer_of<A>::type;
    using const_pointer = typename traits_detail::const_pointer_of<A, pointer>::type;
    using difference_type = typename traits_detail::difference_of<A, pointer>::type;
    using size_type = typename traits_detail::size_of<A, difference_type>::type;
    using propagate_on_container_copy_assignment = typename traits_detail::pocca<A>::type;
    using propagate_on_container_move_assignment = typename traits_detail::pocma<A>::type;
    using propagate_on_container_swap = typename traits_detail::pocs<A>::type;
    using is_always_equal = typename traits_detail::always_equal<A>::type;

    template <class U>
    using rebind_alloc = typename traits_detail::rebind_of<A, U>::type;
    template <class U>
    using rebind_traits = allocator_traits<rebind_alloc<U>>;

    [[nodiscard]] static pointer allocate(A& a, size_type n) { return a.allocate(n); }

    static void deallocate(A& a, pointer p, size_type n) { a.deallocate(p, n); }

    template <class T, class... Args>
    static void construct(A& a, T* p, Args&&... args) {
        if constexpr (requires { a.construct(p, std::forward<Args>(args)...); })
            a.construct(p, std::forward<Args>(args)...);
        else
            std::construct_at(p, std::forward<Args>(args)...);
    }

    template <class T>
    static void destroy(A& a, T* p) {
        if constexpr (requires { a.destroy(p); })
            a.destroy(p);
        else
            std::destroy_at(p);
    }

    static size_type max_size(const A& a) noexcept {
        if constexpr (requires { a.max_size(); })
            return a.max_size();
        else
            return std::numeric_limits<size_type>::max() / sizeof(value_type);
    }

    static A select_on_container_copy_construction(const A& a) {
        if constexpr (requires { a.select_on_container_copy_construction(); })
            return a.select_on_container_copy_construction();
        else
            return a;
    }
};

}  // namespace my
