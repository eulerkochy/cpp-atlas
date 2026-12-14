// tests/support/diagnose.hpp - checks that EXPLAIN what went wrong.
//
// A failing check should tell the learner what their allocator, container or
// memory resource probably does wrong, not just "3 != 0". The pattern:
//
//     cppatlas::CounterScope scope;
//     list.push_front(Tracked(1));
//     VERIFY(expect::ops(scope.delta(), Op::move_construct, 1));
//
// VERIFY(verdict) records a doctest check at the CALLER's file:line. On
// failure it prints the verdict's message as an ERROR line, e.g.
//
//     stage_05.cpp:57: ERROR: block #3 (allocated by allocator #1) was
//     deallocated through allocator #2.
//     -> when the allocators compare unequal and do not propagate ...
//
// REQUIRE_VERIFY(verdict) is the same but aborts the test case on failure (use
// it when continuing would be meaningless or unsafe).
//
// Verdict factories live in cppatlas::expect. Write new ones here (not inline
// in a stage) when a diagnosis could be reused by another stage. A factory is a
// plain function returning Verdict{ok, message}; build messages with
// cppatlas::Message (an ostringstream wrapper):  Message() << "saw " << n;
//
// Every message ends with a "-> " line that suggests the likely cause.
#pragma once

#include <cstddef>
#include <initializer_list>
#include <sstream>
#include <string>
#include <string_view>
#include <utility>

#include "doctest.h"
#include "tracked.hpp"

namespace cppatlas {

struct Verdict {
    bool ok = true;
    std::string message;

    static Verdict pass() { return {true, {}}; }
    static Verdict fail(std::string msg) { return {false, std::move(msg)}; }
    explicit operator bool() const noexcept { return ok; }
};

// Tiny string builder: Message() << "a" << 1 << "b"  converts to std::string.
class Message {
public:
    template <class T>
    Message& operator<<(const T& v) {
        os_ << v;
        return *this;
    }
    std::string str() const { return os_.str(); }
    operator std::string() const { return str(); }  // NOLINT(google-explicit-constructor)

private:
    std::ostringstream os_;
};

namespace expect {

// Generic: exactly `expected` occurrences of `op` in the window `d`.
inline Verdict ops(const Counts& d, Op op, long expected, std::string_view hint = {}) {
    const long got = d.get(op);
    if (got == expected) return Verdict::pass();
    Message m;
    m << "expected " << expected << " x " << op_name(op) << ", saw " << got << " (all element operations in this window: "
      << to_string(d) << ")";
    if (!hint.empty()) m << "\n-> " << hint;
    return Verdict::fail(m);
}

// The window `d` must not contain any constructor, assignment or destructor
// call. `what` names the operation under test ("moving the list").
inline Verdict no_element_ops(const Counts& d, std::string_view what, std::string_view hint = {}) {
    if (d.element_ops() == 0) return Verdict::pass();
    Message m;
    m << what << " must not touch any element, but it performed: " << to_string(d);
    if (!hint.empty())
        m << "\n-> " << hint;
    else if (d.default_ctor > 0)
        m << "\n-> elements were default-constructed: allocate raw storage instead of `new T[n]`.";
    return Verdict::fail(m);
}

// T must never be default-constructed by the container itself.
inline Verdict no_default_constructions(const Counts& d) {
    if (d.default_ctor == 0) return Verdict::pass();
    return Verdict::fail(Message()
                         << "T was default-constructed " << d.default_ctor
                         << " time(s), but nothing in this test asks for a default-constructed T."
                         << "\n-> allocate raw, uninitialized storage (std::allocator<T>().allocate(n) or "
                            "::operator new(n * sizeof(T))) instead of `new T[n]`, and construct each element "
                            "in place through allocator_traits<A>::construct.");
}

// No objects may be alive "now" (call it after the container went out of scope).
inline Verdict all_destroyed(std::string_view when = "after the container was destroyed") {
    const long live = counts().live;
    if (live == 0) return Verdict::pass();
    detail::ledger().reported_live = true;
    Message m;
    if (live > 0) {
        m << live << " element object(s) still alive " << when << "."
          << "\n-> does the container destroy every element (allocator_traits<A>::destroy) BEFORE deallocating "
             "its node? Freeing memory does not run destructors.";
    } else {
        m << "more elements were destroyed than constructed (live = " << live << ") " << when << "."
          << "\n-> an element is being destroyed twice, or a slot that never held an element is destroyed.";
    }
    return Verdict::fail(m);
}

// Exactly `expected` objects alive right now.
inline Verdict live(long expected, std::string_view hint = {}) {
    const long got = counts().live;
    if (got == expected) return Verdict::pass();
    Message m;
    m << "expected " << expected << " live element object(s), found " << got << ".";
    if (!hint.empty()) m << "\n-> " << hint;
    return Verdict::fail(m);
}

// In a closed window (everything created inside it is gone again), every
// construction is matched by exactly one destruction.
inline Verdict destroyed_exactly_once(const Counts& d) {
    // Objects "adopted" by an assignment into raw memory count as created.
    const long created = d.constructions() + d.assign_to_raw;
    if (created == d.dtor && d.bad_destroy == 0) return Verdict::pass();
    Message m;
    m << created << " element(s) were created but " << d.dtor << " destructor call(s) ran on live objects";
    if (d.bad_destroy) m << " (+" << d.bad_destroy << " on dead/raw memory)";
    m << " (" << to_string(d) << ").";
    if (d.bad_destroy > 0)
        m << "\n-> some elements were destroyed more than once, or memory that never held an element was destroyed.";
    else if (d.dtor < created)
        m << "\n-> some elements were never destroyed: clear(), pop_front() and the destructor must "
             "destroy each element exactly once.";
    else
        m << "\n-> more destructor calls than objects: an element is destroyed twice.";
    return Verdict::fail(m);
}

// No double-destroy / use-after-destroy / assignment into raw memory so far.
inline Verdict lifetime_clean() {
    const Counts& c = counts();
    if (c.lifetime_errors() == 0) return Verdict::pass();
    detail::ledger().reported_lifetime = true;
    Message m;
    m << "object lifetime error(s) detected: ";
    if (c.bad_destroy) m << c.bad_destroy << " bad destroy ";
    if (c.use_after_destroy) m << c.use_after_destroy << " use after destroy ";
    if (c.assign_to_raw) m << c.assign_to_raw << " assignment into raw memory ";
    m << "\nfirst one: " << first_lifetime_error();
    if (c.assign_to_raw)
        m << "\n-> assigning into uninitialized storage is undefined behaviour: create the element with "
             "allocator_traits<A>::construct (or std::construct_at) instead.";
    else if (c.bad_destroy)
        m << "\n-> destroy each element exactly once, and only elements that were constructed.";
    else
        m << "\n-> an element was used after its destructor ran: is a node destroyed (or its memory handed "
             "out again) while the container still links to it?";
    return Verdict::fail(m);
}

// No copy construction and no copy assignment in `d`.
inline Verdict no_copies(const Counts& d, std::string_view what, std::string_view hint = {}) {
    if (d.copies() == 0) return Verdict::pass();
    Message m;
    m << what << " must not copy any element, but it performed: " << to_string(d);
    if (!hint.empty()) m << "\n-> " << hint;
    return Verdict::fail(m);
}

// `n` allocations (`bytes` bytes in total) made during a test were still not
// freed when it ended (alloc_check.hpp measures it; preflight.hpp reports it).
inline Verdict allocations_freed(long n, std::size_t bytes) {
    if (n <= 0) return Verdict::pass();
    return Verdict::fail(Message()
                         << n << " allocation(s) (" << bytes << " bytes) made during this test were never freed."
                         << "\n-> memory leak: every allocate(n) needs a matching deallocate(p, n): free each node "
                            "when it is erased or the container is destroyed, free the node on the error path when "
                            "constructing the element throws, and free upstream blocks in release() and the "
                            "resource's destructor.");
}

// The first failing verdict of the list, or pass. For a group of checks that
// would all fail for the same reason: report only the first one.
inline Verdict first_failure(std::initializer_list<Verdict> verdicts) {
    for (const Verdict& v : verdicts)
        if (!v.ok) return v;
    return Verdict::pass();
}

// `got` must not exceed `bound`. `what` names the quantity.
inline Verdict at_most(long got, long bound, std::string_view what, std::string_view hint = {}) {
    if (got <= bound) return Verdict::pass();
    Message m;
    m << what << ": expected at most " << bound << ", saw " << got << ".";
    if (!hint.empty()) m << "\n-> " << hint;
    return Verdict::fail(m);
}

}  // namespace expect

}  // namespace cppatlas

#define CPPATLAS_VERIFY(...)                                                \
    do {                                                                    \
        const ::cppatlas::Verdict cppatlas_verdict_ = (__VA_ARGS__);        \
        if (cppatlas_verdict_.ok) {                                         \
            CHECK(true);                                                    \
        } else {                                                            \
            FAIL_CHECK(cppatlas_verdict_.message);                          \
        }                                                                   \
    } while (false)

#define CPPATLAS_REQUIRE_VERIFY(...)                                        \
    do {                                                                    \
        const ::cppatlas::Verdict cppatlas_verdict_ = (__VA_ARGS__);        \
        if (cppatlas_verdict_.ok) {                                         \
            CHECK(true);                                                    \
        } else {                                                            \
            FAIL(cppatlas_verdict_.message);                                \
        }                                                                   \
    } while (false)

#if !defined(CPPATLAS_NO_SHORT_MACROS)
#define VERIFY(...) CPPATLAS_VERIFY(__VA_ARGS__)
#define REQUIRE_VERIFY(...) CPPATLAS_REQUIRE_VERIFY(__VA_ARGS__)
#endif
