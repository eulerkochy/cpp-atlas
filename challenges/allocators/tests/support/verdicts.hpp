// tests/support/verdicts.hpp - allocator-specific verdicts (cppatlas::expect).
//
//   expect::aligned(p, a, what)                 p is a multiple of a
//   expect::no_global_allocations(window, what) no global operator new in the window
//   expect::ledger_clean()                      no ledger errors (alloc_fixtures.hpp)
//   expect::fixtures_clean()                    no TrackingResource / BlockMap errors
//   expect::new_delete_forms_match()            every operator delete matched its new
//
// The last three run automatically at the end of every CPPATLAS_TEST.
#pragma once

#include <cstddef>
#include <cstdint>
#include <string_view>

#include "alloc_check.hpp"
#include "alloc_fixtures.hpp"
#include "diagnose.hpp"
#include "resource_fixtures.hpp"

namespace cppatlas::expect {

inline Verdict aligned(const void* p, std::size_t a, std::string_view what, std::string_view hint = {}) {
    if (is_aligned(p, a)) return Verdict::pass();
    Message m;
    m << what << " returned " << p << ", which is not aligned to " << a << " bytes (address % " << a << " == "
      << reinterpret_cast<std::uintptr_t>(p) % a << ").";
    if (!hint.empty()) m << "\n-> " << hint;
    return Verdict::fail(m);
}

inline Verdict no_global_allocations(const alloc_check::AllocWindow& w, std::string_view what,
                                     std::string_view hint = {}) {
    const std::size_t n = w.count();
    if (n == 0) return Verdict::pass();
    Message m;
    m << what << " must not call the global operator new, but it did " << n << " time(s).";
    if (!hint.empty()) m << "\n-> " << hint;
    return Verdict::fail(m);
}

inline Verdict ledger_clean() {
    if (ledger::stats().errors == 0) return Verdict::pass();
    Message m;
    m << ledger::stats().errors << " allocator ledger error(s); the first one:\n" << ledger::first_error();
    return Verdict::fail(m);
}

inline Verdict ledger_balanced(std::string_view when) {
    const long live = ledger::stats().live;
    if (live == 0) return Verdict::pass();
    Message m;
    m << live << " block(s) allocated through a harness allocator were never deallocated " << when << ".";
    m << "\n-> every node allocated with allocator_traits<NodeAlloc>::allocate must be returned with "
         "allocator_traits<NodeAlloc>::deallocate (pop_front, clear, the destructor, assignment, and the "
         "error path when constructing the element throws).";
    return Verdict::fail(m);
}

inline Verdict fixtures_clean() {
    if (fixture_errors::count() == 0) return Verdict::pass();
    Message m;
    m << fixture_errors::count() << " memory error(s) detected; the first one:\n" << fixture_errors::first();
    return Verdict::fail(m);
}

inline Verdict new_delete_forms_match() {
    if (alloc_check::mismatches() == 0) return Verdict::pass();
    Message m;
    m << alloc_check::mismatches() << " operator delete call(s) did not match the operator new that made the block; "
      << "the first one: " << alloc_check::first_mismatch() << "."
      << "\n-> release memory with the counterpart of the form that allocated it: the same size for sized "
         "delete, and std::align_val_t{alignof(T)} on both sides for over-aligned types (or on neither).";
    return Verdict::fail(m);
}

}  // namespace cppatlas::expect
