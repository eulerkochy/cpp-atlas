// tests/support/preflight.hpp - one clear message per missing member, no error walls.
//
// THE PROBLEM. When the learner has not written `push_front` yet, every test
// that calls it produces a screenful of template errors, and the useful
// sentence ("you need push_front") drowns.
//
// THE MECHANISM (three pieces, all used by every stage TU):
//
//  1. CPPATLAS_PREFLIGHT(id, "message", Subject, requires-expression-on-V);
//     Defines `constexpr bool id` = whether Subject satisfies the requirement
//     and static_asserts it with "message". Missing member => exactly one
//     "static assertion failed: <message>" line per missing piece.
//     The requirement is written against the placeholder type `V` (bound to
//     Subject), which keeps it dependent so a missing member makes the check
//     false instead of being a hard error.
//
//  2. CPPATLAS_STAGE_GATE(id1 && id2 && ...);
//     ANDs all preflight results into `cppatlas_stage_ok`.
//
//  3. CPPATLAS_TEST("name") { ...body... }
//     Like doctest's TEST_CASE, but the body is a function template whose
//     template parameters are bound to the subject:
//         allocator                     my::allocator             (template)
//         allocator_traits              my::allocator_traits      (template)
//         forward_list                  my::forward_list          (template)
//         polymorphic_allocator         my::polymorphic_allocator (template)
//         monotonic_buffer_resource     my::monotonic_buffer_resource
//         unsynchronized_pool_resource  my::unsynchronized_pool_resource
//         pool_options                  my::pool_options
//     Inside the body you write `forward_list<int, CountingAlloc<int>> l;`,
//     which is a DEPENDENT type, so the compiler does not look at
//     `l.push_front(...)` until the template is instantiated -- and it is only
//     instantiated when cppatlas_stage_ok is true. When preflight fails, the
//     static_assert lines are the only errors.
//
// RULES for test authors (see README.md for the long version):
//   - Inside CPPATLAS_TEST bodies always use the parameter names, never
//     `my::forward_list<...>` (non-dependent, compiled eagerly). The free
//     functions my::new_delete_resource() / my::null_memory_resource() exist
//     in the starter, so calling them directly is fine.
//   - Helpers that touch the subject must be templates: `template <class L> void f(L& l)`.
//   - forward_list is always spelled with BOTH arguments: forward_list<T, A>.
//   - Every member a stage's tests use must be covered by a preflight check in
//     that stage (including members from earlier stages that it relies on).
//   - Subject must not contain a top-level comma (use an alias if needed).
//
// CPPATLAS_TEST also wraps every test body:
//   before: cppatlas::reset() (counters, errors, injection), ledger::clear(),
//           fixture_errors::clear(), full_alloc_counters() reset, trace marker
//   after (only if the body returned normally):
//           expect::lifetime_clean(), expect::all_destroyed(...),
//           expect::ledger_clean(), expect::ledger_balanced(...),
//           expect::fixtures_clean(), expect::new_delete_forms_match()
//           and, if the test otherwise passed, expect::allocations_freed(...)
// so every test automatically fails with a diagnosis on leaked or
// double-destroyed elements, on blocks freed through the wrong allocator, with
// the wrong size, or never, and on leaked storage (alloc_check.hpp).
#pragma once

#include <concepts>
#include <cstdio>
#include <cstdlib>

#include "alloc_check.hpp"
#include "diagnose.hpp"
#include "doctest.h"
#include "subject.hpp"
#include "tracked.hpp"
#include "trace.hpp"
#include "verdicts.hpp"

// The subject, as template arguments (order matches CPPATLAS_SUBJECT_PARAMS_).
#define CPPATLAS_SUBJECT_ARGS_                                                                       \
    my::allocator, my::allocator_traits, my::forward_list, my::polymorphic_allocator,                \
        my::monotonic_buffer_resource, my::unsynchronized_pool_resource, my::pool_options
#define CPPATLAS_SUBJECT_PARAMS_                                                                     \
    template <class...> class allocator, template <class...> class allocator_traits,                 \
        template <class...> class forward_list, template <class...> class polymorphic_allocator,     \
        class monotonic_buffer_resource, class unsynchronized_pool_resource, class pool_options

#define CPPATLAS_CAT_IMPL_(a, b) a##b
#define CPPATLAS_CAT_(a, b) CPPATLAS_CAT_IMPL_(a, b)

#define CPPATLAS_PREFLIGHT(id, message, Subject, ...)                        \
    template <class V>                                                       \
    concept cppatlas_preflight_concept_##id = (__VA_ARGS__);                 \
    inline constexpr bool id = cppatlas_preflight_concept_##id<Subject>;    \
    static_assert(id, message)

#define CPPATLAS_STAGE_GATE(...) inline constexpr bool cppatlas_stage_ok = (__VA_ARGS__)

namespace cppatlas::detail {

// With CPPATLAS_PROGRESS=1 (set by ./cppatlas) every test announces itself on
// stderr, so a hanging or crashing test can be named. ./cppatlas strips these lines.
inline bool progress_enabled() noexcept {
    static const bool on = [] {
        const char* v = std::getenv("CPPATLAS_PROGRESS");
        return v != nullptr && *v != '\0' && *v != '0';
    }();
    return on;
}

// Runs one gated test body. `file`/`line` locate the CPPATLAS_TEST so the
// automatic end-of-test checks are reported at the test, not in this header.
template <bool Ok, class Body>
void run_stage_test(const char* name, const char* file, int line) {
    if constexpr (Ok) {
        ::cppatlas::reset();
        ::cppatlas::ledger::clear();
        ::cppatlas::fixture_errors::clear();
        ::cppatlas::full_alloc_counters() = {};
        ::cppatlas::trace::test_begin(name);
        if (progress_enabled()) std::fprintf(stderr, "[cppatlas] running: %s\n", name);
        long leaked_allocs = 0;
        std::size_t leaked_bytes = 0;
        {
            ::cppatlas::alloc_check::Scope allocs;  // see alloc_check.hpp
            Body::template run<CPPATLAS_SUBJECT_ARGS_>();
            allocs.stop();
            if (allocs.reliable()) {
                leaked_allocs = allocs.live();
                leaked_bytes = allocs.live_bytes();
            }
        }
        for (const Verdict& v : {::cppatlas::expect::ledger_clean(), ::cppatlas::expect::fixtures_clean(),
                                 ::cppatlas::expect::new_delete_forms_match()})
            if (!v.ok) DOCTEST_ADD_FAIL_CHECK_AT(file, line, v.message);
        if (::cppatlas::ledger::stats().errors == 0 && ::cppatlas::ledger::reliable()) {
            const Verdict v = ::cppatlas::expect::ledger_balanced("when the test ended");
            if (!v.ok) DOCTEST_ADD_FAIL_CHECK_AT(file, line, v.message);
        }
        // Automatic checks, skipped if the body already reported the same problem.
        const Ledger& l = ledger();
        if (!l.reported_lifetime) {
            const Verdict v = ::cppatlas::expect::lifetime_clean();
            if (!v.ok) DOCTEST_ADD_FAIL_CHECK_AT(file, line, v.message);
        }
        if (!l.reported_live) {
            const Verdict v = ::cppatlas::expect::all_destroyed("when the test ended (every container in it is gone)");
            if (!v.ok) DOCTEST_ADD_FAIL_CHECK_AT(file, line, v.message);
        }
        // Only for a test that otherwise passed: a failure allocates its own
        // message, and one diagnosis at a time is enough.
        if (leaked_allocs > 0 && ::cppatlas::alloc_check::failures_in_current_test() == 0) {
            const Verdict v = ::cppatlas::expect::allocations_freed(leaked_allocs, leaked_bytes);
            if (!v.ok) DOCTEST_ADD_FAIL_CHECK_AT(file, line, v.message);
        }
    } else {
        (void)name;
        (void)file;
        (void)line;
    }
}

}  // namespace cppatlas::detail

#define CPPATLAS_TEST_IMPL_(name, body)                                                    \
    namespace {                                                                            \
    struct body {                                                                          \
        template <CPPATLAS_SUBJECT_PARAMS_>                                                \
        static void run();                                                                 \
    };                                                                                     \
    }                                                                                      \
    TEST_CASE(name) {                                                                      \
        ::cppatlas::detail::run_stage_test<cppatlas_stage_ok, body>(name, __FILE__, __LINE__); \
    }                                                                                      \
    template <CPPATLAS_SUBJECT_PARAMS_>                                                    \
    void body::run()

#define CPPATLAS_TEST(name) CPPATLAS_TEST_IMPL_(name, CPPATLAS_CAT_(cppatlas_test_body_, __COUNTER__))
