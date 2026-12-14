// my/allocator.hpp - YOUR std::allocator (stages 1-2).
//
// Get graded with `./cppatlas submit`. It sends the four headers in
// include/my/ to the cppatlas grader (no local compiler needed), prints a
// [tester::#N] log for the stage you are on, and advances you when it passes.
// Each stage's spec lives at https://cppatlas.com/build/allocators/<stage-slug>.
// Optional: `./cppatlas test` builds and runs the same tests locally.
//
// Which file does each stage edit?
//   stages 1-2  include/my/allocator.hpp         (this file)
//   stage  3    include/my/allocator_traits.hpp
//   stages 4-5  include/my/forward_list.hpp
//   stages 6-8  include/my/memory_resource.hpp
//
// STAGE 1 (free pass, proves the submit loop works):
//   1) Uncomment the 3 lines marked with "STAGE 1" below.
//   2) Run `./cppatlas submit`.
//   3) It passes and advances you to stage 2.
//   The placeholder lines next to them can stay or be deleted; they become dead
//   code once the marked lines are active.
//
//   Stage 1 (minimal-allocator):    allocate(n) returns raw storage for n T's
//            (it constructs nothing), deallocate(p, n) gives it back, and any
//            two my::allocator's compare equal. std::vector and std::list
//            accept the result.
//   Stage 2 (alignment-and-limits): over-aligned T (alignas(64)) gets 64-aligned
//            storage, n * sizeof(T) overflowing throws std::bad_array_new_length,
//            and deallocate calls the operator delete that matches the
//            operator new allocate used (same size, same alignment).
//
// Rules of the challenge:
//   - Do not wrap std::allocator, std::allocator_traits, std::forward_list or the
//     std::pmr resources. Use ::operator new / ::operator delete, std::construct_at,
//     std::destroy_at, std::align and std::uninitialized_construct_using_allocator.
//   - Keep the names and namespaces: my::allocator, my::allocator_traits,
//     my::forward_list, my::polymorphic_allocator, ... (the tests use them).
#pragma once

#include <cstddef>    // std::size_t
#include <limits>     // std::numeric_limits (stage 2)
#include <new>        // ::operator new, std::align_val_t, std::bad_array_new_length
#include <stdexcept>  // std::logic_error (used by the placeholders below)
#include <type_traits>

namespace my {

template <class T>
struct allocator {
    using value_type = T;

    allocator() noexcept = default;

    // The converting constructor: containers REBIND your allocator to their
    // node type (std::list<int, my::allocator<int>> really allocates
    // list nodes) and build that allocator from yours.
    template <class U>
    allocator(const allocator<U>&) noexcept {}

    // ---------------------------------------------------------------- stage 1
    [[nodiscard]] T* allocate(std::size_t n) {
        // return static_cast<T*>(::operator new(n * sizeof(T)));  // STAGE 1: uncomment this line
        (void)n;
        throw std::logic_error("my::allocator::allocate is not implemented yet (stage 1)");
    }

    void deallocate(T* p, std::size_t n) noexcept {
        // ::operator delete(p);  // STAGE 1: uncomment this line
        (void)p;
        (void)n;
    }

    // TODO(stage 2): over-aligned T (alignof(T) > __STDCPP_DEFAULT_NEW_ALIGNMENT__)
    // needs ::operator new(bytes, std::align_val_t{alignof(T)}) and the matching
    // aligned operator delete; n * sizeof(T) must not overflow; and the sized
    // operator delete(p, bytes) lets the heap skip looking the size up.
};

template <class T, class U>
bool operator==(const allocator<T>&, const allocator<U>&) noexcept {
    // return true;  // STAGE 1: uncomment this line
    return false;  // placeholder: can memory from one my::allocator be freed by another?
}

}  // namespace my
