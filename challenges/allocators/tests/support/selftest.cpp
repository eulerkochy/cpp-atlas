// tests/support/selftest.cpp - the harness tests itself.
//
// Always built against the standard library (CPPATLAS_USE_STD is forced for
// this target in CMakeLists.txt), so it is independent of the learner's
// headers. It proves the fixtures detect what they claim to detect.
#include <forward_list>
#include <list>
#include <memory_resource>
#include <string>
#include <vector>

#include "harness.hpp"

using namespace cppatlas;

namespace preflight {
CPPATLAS_PREFLIGHT(std_forward_list, "selftest: std::forward_list has push_front", my::forward_list<int>,
                   requires(V& l) { l.push_front(1); });
}  // namespace preflight
CPPATLAS_STAGE_GATE(preflight::std_forward_list);

static_assert(testing_std, "the self-test must be built with CPPATLAS_USE_STD");

// ---------------------------------------------------------------- ledger
TEST_CASE("ledger: a block freed through an unequal allocator is reported") {
    ledger::clear();
    LedgerAlloc<int> a(1);
    LedgerAlloc<int> b(2);
    int* p = a.allocate(4);
    b.deallocate(p, 4);
    CHECK(ledger::stats().errors == 1);
    CHECK(std::string(ledger::first_error()).find("deallocated through allocator #2") != std::string::npos);
    ledger::clear();
}

TEST_CASE("ledger: wrong count and unknown pointers are reported") {
    ledger::clear();
    LedgerAlloc<int> a(1);
    int* p = a.allocate(4);
    a.deallocate(p, 3);
    CHECK(ledger::stats().errors == 1);
    CHECK(std::string(ledger::first_error()).find("deallocate(p, 3)") != std::string::npos);
    ledger::clear();
    int dummy = 0;
    ledger::record_dealloc(&dummy, 1, sizeof(int), typeid(int), 1);
    CHECK(ledger::stats().errors == 1);
    ledger::clear();
}

TEST_CASE("ledger: rebinding keeps the id; the element type is checked") {
    ledger::clear();
    LedgerAlloc<int> a(5);
    LedgerAlloc<long> b(a);
    CHECK(b.id == 5);
    CHECK(a == b);
    long* p = b.allocate(1);
    a.deallocate(reinterpret_cast<int*>(p), 1);
    CHECK(ledger::stats().errors == 1);
    ledger::clear();
}

CPPATLAS_TEST("ledger: std::forward_list with LedgerAlloc is clean and counts construct/destroy") {
    {
        std::forward_list<Tracked, LedgerAlloc<Tracked>> l(LedgerAlloc<Tracked>(3));
        for (int i = 0; i < 5; ++i) l.push_front(Tracked(i));
        CHECK(ledger::stats().allocations == 5);
        CHECK(ledger::stats().constructs == 5);
    }
    CHECK(ledger::stats().destroys == 5);
    CHECK(ledger::stats().live == 0);
    VERIFY(expect::ledger_clean());
}

// ---------------------------------------------------------------- TrackingResource / BlockMap
TEST_CASE("TrackingResource: a mismatched deallocate triple is reported") {
    fixture_errors::clear();
    {
        TrackingResource r("r");
        void* p = r.allocate(64, 16);
        r.deallocate(p, 32, 16);
        CHECK(fixture_errors::count() == 1);
        CHECK(std::string(fixture_errors::first()).find("(64 bytes, alignment 16)") != std::string::npos);
    }
    fixture_errors::clear();
}

TEST_CASE("TrackingResource: an outstanding block at destruction is reported (and freed)") {
    fixture_errors::clear();
    {
        TrackingResource r("leaky");
        (void)r.allocate(10, 8);
    }
    CHECK(fixture_errors::count() == 1);
    CHECK(std::string(fixture_errors::first()).find("leaky was destroyed with 1 block") != std::string::npos);
    fixture_errors::clear();
}

TEST_CASE("TrackingResource: limit throws bad_alloc") {
    TrackingResource r("limited", 1);
    void* p = r.allocate(8, 8);
    CHECK_THROWS_AS((void)r.allocate(8, 8), std::bad_alloc);
    r.deallocate(p, 8, 8);
}

TEST_CASE("BlockMap: overlap and corruption are detected") {
    fixture_errors::clear();
    alignas(16) unsigned char buf[64];
    BlockMap m;
    CHECK(m.add(buf, 32));
    CHECK_FALSE(m.add(buf + 16, 32));
    CHECK(fixture_errors::count() == 1);
    fixture_errors::clear();
    CHECK(m.add(buf + 32, 16));
    buf[40] ^= 0xFF;
    CHECK_FALSE(m.verify_all());
    CHECK(fixture_errors::count() == 1);
    fixture_errors::clear();
}

// ---------------------------------------------------------------- alloc_check
TEST_CASE("alloc_check: AllocWindow counts global allocations; forms are checked") {
    if (!alloc_check::enabled()) return;
    {
        alloc_check::Scope scope;
        alloc_check::AllocWindow w;
        void* p = ::operator new(24);
        CHECK(w.count() == 1);
        ::operator delete(p, 24);
        CHECK(alloc_check::mismatches() == 0);
        void* q = ::operator new(24, std::align_val_t{64});
        ::operator delete(q, 24);  // wrong form
        CHECK(alloc_check::mismatches() == 1);
        CHECK(std::string(alloc_check::first_mismatch()).find("align_val_t{64}") != std::string::npos);
        w.restart();
        void* r = ::operator new(16);
        const std::size_t made = w.count();
        ::operator delete(r, 8);  // wrong size
        CHECK(alloc_check::mismatches() == 2);
        CHECK(made == 1);
    }
}

TEST_CASE("alloc_check: records allocations made in a scope until they are freed") {
    if (!alloc_check::enabled()) return;
    alloc_check::Scope scope;
    void* p = ::operator new(40);
    CHECK(scope.live() == 1);
    ::operator delete(p);
    CHECK(scope.live() == 0);
}

CPPATLAS_TEST("std::pmr containers leave nothing allocated and match forms (checked automatically)") {
    std::pmr::vector<std::pmr::string> v;
    for (int i = 0; i < 20; ++i) v.emplace_back(50, 'x');
    std::vector<Over64> o(5);
    std::list<std::string> l(3, std::string(40, 'y'));
}

CPPATLAS_TEST("DefaultResourceGuard restores the default resource") {
    std::pmr::memory_resource* before = std::pmr::get_default_resource();
    {
        TrackingResource r;
        DefaultResourceGuard g(&r);
        CHECK(std::pmr::get_default_resource() == &r);
    }
    CHECK(std::pmr::get_default_resource() == before);
}
