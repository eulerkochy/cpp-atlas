// Stage 2 - alignment-and-limits
// Spec: https://cppatlas.com/build/allocators/alignment-and-limits
//
// Over-aligned types get storage aligned to alignof(T); a request whose byte
// count overflows std::size_t throws std::bad_array_new_length; deallocate
// calls the operator delete that matches the operator new allocate used.
#include <cstdint>
#include <limits>
#include <vector>

#include "support/harness.hpp"

using namespace cppatlas;

namespace preflight {

CPPATLAS_PREFLIGHT(has_allocate,
                   "stage 2 (alignment-and-limits): my::allocator<T> needs `T* allocate(std::size_t n)`.",
                   my::allocator<Over64>,
                   requires(V& a, std::size_t n) {
                       { a.allocate(n) } -> std::same_as<Over64*>;
                   });

CPPATLAS_PREFLIGHT(has_deallocate,
                   "stage 2 (alignment-and-limits): my::allocator<T> needs `void deallocate(T* p, std::size_t n)`.",
                   my::allocator<Over64>, requires(V& a, Over64* p, std::size_t n) { a.deallocate(p, n); });

}  // namespace preflight

CPPATLAS_STAGE_GATE(preflight::has_allocate && preflight::has_deallocate);

namespace {
// Runtime values the optimizer cannot fold (keeps -Walloc-size-larger-than quiet).
std::size_t opaque(std::size_t n) {
    static volatile std::size_t sink;
    sink = n;
    return sink;
}
}  // namespace

CPPATLAS_TEST("allocator<Over64> returns 64-byte aligned storage, every time") {
    static_assert(alignof(Over64) == 64);
    allocator<Over64> a;
    Over64* blocks[100] = {};
    bool all_aligned = true;
    const void* bad = nullptr;
    for (std::size_t i = 0; i < 100; ++i) {
        blocks[i] = a.allocate(i % 7 + 1);
        if (!is_aligned(blocks[i], 64) && all_aligned) {
            all_aligned = false;
            bad = blocks[i];
        }
    }
    for (std::size_t i = 0; i < 100; ++i) a.deallocate(blocks[i], i % 7 + 1);
    CHECK_MESSAGE(all_aligned,
                  "allocate returned " << bad << " for an alignas(64) type.\n-> plain ::operator new only "
                  "guarantees __STDCPP_DEFAULT_NEW_ALIGNMENT__ (usually 16). For alignof(T) above that, call "
                  "::operator new(bytes, std::align_val_t{alignof(T)}).");
}

CPPATLAS_TEST("std::vector<Over64, my::allocator<Over64>> keeps every element aligned") {
    std::vector<Over64, allocator<Over64>> v;
    for (int i = 0; i < 40; ++i) v.push_back(Over64{i, {}});
    REQUIRE(v.size() == 40);
    VERIFY(expect::aligned(v.data(), 64, "the vector's buffer (from my::allocator<Over64>::allocate)"));
    CHECK(v[39].value == 39);
}

CPPATLAS_TEST("aligned storage is released with the aligned operator delete") {
    // The harness's operator delete checks that its form matches the operator
    // new that made the block (alignment on both sides, or on neither).
    allocator<Over64> a;
    Over64* p = a.allocate(3);
    REQUIRE(p != nullptr);
    a.deallocate(p, 3);
    VERIFY(expect::new_delete_forms_match());
}

CPPATLAS_TEST("ordinary types keep working, with matching new/delete forms") {
    allocator<long> a;
    long* p = a.allocate(10);
    REQUIRE(p != nullptr);
    VERIFY(expect::aligned(p, alignof(long), "allocate(10) for long"));
    a.deallocate(p, 10);
    VERIFY(expect::new_delete_forms_match());
}

CPPATLAS_TEST("n * sizeof(T) that overflows std::size_t throws std::bad_array_new_length") {
    allocator<std::uint64_t> a;
    const std::size_t n = opaque(std::numeric_limits<std::size_t>::max() / sizeof(std::uint64_t) + 1);
    std::uint64_t* p = nullptr;
    bool threw_right = false;
    bool threw_other = false;
    try {
        p = a.allocate(n);
    } catch (const std::bad_array_new_length&) {
        threw_right = true;
    } catch (...) {
        threw_other = true;
    }
    if (p != nullptr) ::operator delete(static_cast<void*>(p));  // the wrapped-around block; free it to stay clean
    CHECK_MESSAGE(threw_right,
                  "allocate(" << n << ") for 8-byte elements asks for more than SIZE_MAX bytes, but "
                  << (threw_other ? "it threw something other than std::bad_array_new_length"
                                  : "it did not throw: n * sizeof(T) wrapped around to a small number and you "
                                    "returned a tiny block")
                  << ".\n-> check `n > std::numeric_limits<std::size_t>::max() / sizeof(T)` first and throw "
                     "std::bad_array_new_length.");
    clear_lifetime_errors();
}

CPPATLAS_TEST("the largest non-overflowing request does not wrap either") {
    // SIZE_MAX / 2 + 1 elements of 2 bytes would wrap to 0 bytes.
    allocator<std::uint16_t> a;
    const std::size_t n = opaque(std::numeric_limits<std::size_t>::max() / 2 + 1);
    std::uint16_t* p = nullptr;
    bool threw = false;
    try {
        p = a.allocate(n);
    } catch (const std::bad_alloc&) {  // bad_array_new_length is a bad_alloc
        threw = true;
    }
    if (p != nullptr) ::operator delete(static_cast<void*>(p));
    CHECK_MESSAGE(threw, "allocate(SIZE_MAX / 2 + 1) for 2-byte elements returned a block instead of throwing.\n-> "
                         "n * sizeof(T) overflowed; throw std::bad_array_new_length when n > SIZE_MAX / sizeof(T).");
}

CPPATLAS_TEST("bad_array_new_length is still a std::bad_alloc (callers may catch either)") {
    allocator<double> a;
    // Wraps to 16 bytes if unchecked (never a huge request, so a wrong
    // allocator fails this check instead of aborting under a sanitizer).
    const std::size_t n = opaque(std::numeric_limits<std::size_t>::max() / sizeof(double) + 3);
    double* p = nullptr;
    bool threw = false;
    try {
        p = a.allocate(n);
    } catch (const std::bad_alloc&) {
        threw = true;
    }
    if (p != nullptr) ::operator delete(static_cast<void*>(p));
    CHECK_MESSAGE(threw, "allocate(n) with n * sizeof(T) > SIZE_MAX must throw (std::bad_array_new_length).");
}
