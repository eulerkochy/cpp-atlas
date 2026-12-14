// Stage 5 - propagation
// Spec: https://cppatlas.com/build/allocators/propagation
//
// Copy, move and swap of a container with a STATEFUL allocator. The harness
// allocators carry an id; allocators compare equal iff their ids match. The
// ledger checks that every node goes back to an allocator equal to the one
// that allocated it, and the propagate_on_container_* traits decide whether
// the allocator travels with the contents.
#include <vector>

#include "support/harness.hpp"

using namespace cppatlas;

namespace preflight {

using L = my::forward_list<Tracked, CountingAlloc<Tracked>>;
using A = CountingAlloc<Tracked>;

CPPATLAS_PREFLIGHT(basics,
                   "stage 5 (propagation): my::forward_list<T, A> needs the stage 4 members (push_front, front, "
                   "empty, begin/end, get_allocator, a constructor from const A&).",
                   L,
                   requires(V& l, const V& cl, const A& a) {
                       l.push_front(Tracked(1));
                       cl.front();
                       cl.empty();
                       cl.begin();
                       cl.end();
                       cl.get_allocator();
                       V(a);
                   });
CPPATLAS_PREFLIGHT(copy_ctor,
                   "stage 5 (propagation): my::forward_list<T, A> needs a copy constructor "
                   "`forward_list(const forward_list& other)`.",
                   L, std::is_copy_constructible_v<V>);
CPPATLAS_PREFLIGHT(copy_assign,
                   "stage 5 (propagation): my::forward_list<T, A> needs copy assignment "
                   "`forward_list& operator=(const forward_list& other)`.",
                   L, std::is_copy_assignable_v<V>);
CPPATLAS_PREFLIGHT(move_ctor,
                   "stage 5 (propagation): my::forward_list<T, A> needs a noexcept move constructor "
                   "`forward_list(forward_list&& other) noexcept`.",
                   L, std::is_nothrow_move_constructible_v<V>);
CPPATLAS_PREFLIGHT(move_assign,
                   "stage 5 (propagation): my::forward_list<T, A> needs move assignment "
                   "`forward_list& operator=(forward_list&& other)`.",
                   L, std::is_move_assignable_v<V>);
CPPATLAS_PREFLIGHT(alloc_copy_ctor,
                   "stage 5 (propagation): my::forward_list<T, A> needs the allocator-extended copy constructor "
                   "`forward_list(const forward_list& other, const A& a)`.",
                   L, std::is_constructible_v<V, const V&, const A&>);
CPPATLAS_PREFLIGHT(alloc_move_ctor,
                   "stage 5 (propagation): my::forward_list<T, A> needs the allocator-extended move constructor "
                   "`forward_list(forward_list&& other, const A& a)`.",
                   L, std::is_constructible_v<V, V&&, const A&>);
CPPATLAS_PREFLIGHT(has_swap,
                   "stage 5 (propagation): my::forward_list<T, A> needs `void swap(forward_list& other)`.", L,
                   requires(V& a, V& b) { a.swap(b); });

}  // namespace preflight

CPPATLAS_STAGE_GATE(preflight::basics && preflight::copy_ctor && preflight::copy_assign && preflight::move_ctor &&
                    preflight::move_assign && preflight::alloc_copy_ctor && preflight::alloc_move_ctor &&
                    preflight::has_swap);

namespace {

template <class List>
std::vector<int> values(const List& l, std::size_t limit = 100000) {
    std::vector<int> out;
    for (auto it = l.begin(); it != l.end() && out.size() < limit; ++it) out.push_back(it->value());
    return out;
}

// Fills `l` so that iteration yields first, first+1, ..., first+n-1.
template <class List>
void fill(List& l, int first, int n) {
    for (int i = n - 1; i >= 0; --i) l.push_front(Tracked(first + i));
}

// How many live ledger blocks were allocated by allocator `id`.
long blocks_of(int id) {
    long n = 0;
    ledger::for_each_live([&](const ledger::Entry& e) { n += e.id == id; });
    return n;
}

}  // namespace

// ---------------------------------------------------------------- copy construction
CPPATLAS_TEST("copy construction copies every element, in order") {
    forward_list<Tracked, CountingAlloc<Tracked>> a(CountingAlloc<Tracked>(1));
    fill(a, 10, 4);
    CounterScope scope;
    auto b = a;
    VERIFY(expect::first_failure({expect::ops(scope.delta(), Op::copy_construct, 4),
                                  expect::ops(scope.delta(), Op::move_construct, 0)}));
    CHECK(values(b) == std::vector<int>{10, 11, 12, 13});
    CHECK(values(a) == std::vector<int>{10, 11, 12, 13});
}

CPPATLAS_TEST("copy construction asks select_on_container_copy_construction for the copy's allocator") {
    forward_list<Tracked, SelectAlloc<Tracked>> a(SelectAlloc<Tracked>(3));
    fill(a, 0, 3);
    auto b = a;
    CHECK_MESSAGE(b.get_allocator().id == kSelectedId,
                  "SelectAlloc::select_on_container_copy_construction() returns an allocator with id "
                  << kSelectedId << ", but the copy's allocator has id " << b.get_allocator().id
                  << ".\n-> initialize the copy's allocator with "
                     "node_traits::select_on_container_copy_construction(other.alloc_)");
    CHECK_MESSAGE(blocks_of(kSelectedId) == 3, "the copy's nodes must come from the copy's own allocator");
    CHECK(blocks_of(3) == 3);
}

CPPATLAS_TEST("the allocator-extended copy constructor uses the given allocator") {
    forward_list<Tracked, CountingAlloc<Tracked>> a(CountingAlloc<Tracked>(1));
    fill(a, 0, 3);
    forward_list<Tracked, CountingAlloc<Tracked>> b(a, CountingAlloc<Tracked>(9));
    CHECK(b.get_allocator().id == 9);
    CHECK(blocks_of(9) == 3);
    CHECK(values(b) == std::vector<int>{0, 1, 2});
}

CPPATLAS_TEST("a copy constructor that throws midway frees what it built") {
    forward_list<Tracked, CountingAlloc<Tracked>> a(CountingAlloc<Tracked>(1));
    fill(a, 0, 5);
    {
        ThrowOn arm(Op::copy_construct, 3);
        using List = forward_list<Tracked, CountingAlloc<Tracked>>;
        CHECK_THROWS_AS((void)List(a), InjectedError);
        CHECK(arm.fired());
    }
    CHECK_MESSAGE(ledger::stats().live == 5,
                  "after the copy constructor threw, " << ledger::stats().live - 5
                  << " node(s) of the half-built copy were still allocated.\n-> the destructor does not run "
                     "when a constructor throws: catch, free the nodes built so far, rethrow");
    VERIFY(expect::live(5, "only the original's 5 elements may be alive"));
}

// ---------------------------------------------------------------- copy assignment
CPPATLAS_TEST("copy assignment, POCCA true, unequal allocators: free with the old allocator, then adopt the new one") {
    using A = LedgerAlloc<Tracked, true, false, false>;
    forward_list<Tracked, A> dst(A(1));
    forward_list<Tracked, A> src(A(2));
    fill(dst, 100, 3);
    fill(src, 0, 2);
    dst = src;
    CHECK(values(dst) == std::vector<int>{0, 1});
    CHECK_MESSAGE(dst.get_allocator().id == 2,
                  "propagate_on_container_copy_assignment is true: the destination must adopt the source's "
                  "allocator (it has id " << dst.get_allocator().id << ", expected 2)");
    CHECK_MESSAGE(blocks_of(1) == 0, "the destination's old nodes (allocator #1) were not all freed");
    CHECK_MESSAGE(blocks_of(2) == 4, "the destination's new nodes must come from the adopted allocator #2");
    // The ledger (checked automatically) reports old nodes freed through #2.
}

CPPATLAS_TEST("copy assignment, POCCA false: the destination keeps its allocator") {
    using A = LedgerAlloc<Tracked, false, false, false>;
    forward_list<Tracked, A> dst(A(1));
    forward_list<Tracked, A> src(A(2));
    fill(dst, 100, 3);
    fill(src, 0, 4);
    dst = src;
    CHECK(values(dst) == std::vector<int>{0, 1, 2, 3});
    CHECK(dst.get_allocator().id == 1);
    CHECK_MESSAGE(blocks_of(1) == 4, "the destination's nodes must still come from its own allocator #1");
    CHECK(values(src) == std::vector<int>{0, 1, 2, 3});
}

CPPATLAS_TEST("copy assignment to itself changes nothing") {
    forward_list<Tracked, CountingAlloc<Tracked>> a(CountingAlloc<Tracked>(1));
    fill(a, 0, 3);
    auto& self = a;
    CounterScope scope;
    a = self;
    CHECK(values(a) == std::vector<int>{0, 1, 2});
    CHECK(ledger::stats().live == 3);
}

CPPATLAS_TEST("copy assignment that throws leaks nothing") {
    using A = LedgerAlloc<Tracked, true, false, false>;
    forward_list<Tracked, A> dst(A(1));
    forward_list<Tracked, A> src(A(2));
    fill(dst, 100, 2);
    fill(src, 0, 5);
    {
        ThrowOn arm(Op::copy_construct, 3);
        CHECK_THROWS_AS(dst = src, InjectedError);
    }
    // Basic guarantee: dst is valid (whatever it holds); everything is freed at
    // the end of the test (checked automatically).
    CHECK(values(dst).size() <= 5);
}

// ---------------------------------------------------------------- move construction
CPPATLAS_TEST("move construction steals the nodes and the allocator: no element operations, no allocations") {
    forward_list<Tracked, CountingAlloc<Tracked>> a(CountingAlloc<Tracked>(4));
    fill(a, 0, 5);
    CounterScope scope;
    const long allocs = ledger::stats().allocations;
    forward_list<Tracked, CountingAlloc<Tracked>> b(std::move(a));
    VERIFY(expect::no_element_ops(scope.delta(), "move construction"));
    CHECK(ledger::stats().allocations == allocs);
    CHECK(b.get_allocator().id == 4);
    CHECK(values(b) == std::vector<int>{0, 1, 2, 3, 4});
}

CPPATLAS_TEST("allocator-extended move construction with an UNEQUAL allocator moves element by element") {
    forward_list<Tracked, CountingAlloc<Tracked>> a(CountingAlloc<Tracked>(1));
    fill(a, 0, 4);
    CounterScope scope;
    forward_list<Tracked, CountingAlloc<Tracked>> b(std::move(a), CountingAlloc<Tracked>(2));
    VERIFY(expect::first_failure(
        {expect::ops(scope.delta(), Op::move_construct, 4,
                     "b's allocator (#2) compares unequal to a's (#1): b may not take a's nodes, which belong to "
                     "#1. Allocate new nodes from #2 and move-construct each element into them."),
         expect::no_copies(scope.delta(), "moving into a list with a different allocator")}));
    CHECK(b.get_allocator().id == 2);
    CHECK(blocks_of(2) == 4);
    CHECK(values(b) == std::vector<int>{0, 1, 2, 3});
}

CPPATLAS_TEST("allocator-extended move construction with an EQUAL allocator steals the nodes") {
    forward_list<Tracked, CountingAlloc<Tracked>> a(CountingAlloc<Tracked>(3));
    fill(a, 0, 4);
    CounterScope scope;
    forward_list<Tracked, CountingAlloc<Tracked>> b(std::move(a), CountingAlloc<Tracked>(3));
    VERIFY(expect::no_element_ops(scope.delta(), "move construction with an equal allocator"));
    CHECK(values(b) == std::vector<int>{0, 1, 2, 3});
}

// ---------------------------------------------------------------- move assignment
CPPATLAS_TEST("move assignment, POCMA false, UNEQUAL allocators: element-wise move, no pointer stealing") {
    using A = LedgerAlloc<Tracked, false, false, false>;
    forward_list<Tracked, A> dst(A(1));
    forward_list<Tracked, A> src(A(2));
    fill(src, 0, 3);
    CounterScope scope;
    dst = std::move(src);
    VERIFY(expect::first_failure(
        {expect::ops(scope.delta(), Op::move_construct, 3,
                     "the allocators differ and propagate_on_container_move_assignment is false, so dst must "
                     "keep allocator #1 and may not take src's nodes (they belong to #2): allocate nodes from #1 "
                     "and move-construct each element"),
         expect::no_copies(scope.delta(), "move assignment")}));
    CHECK(dst.get_allocator().id == 1);
    CHECK_MESSAGE(blocks_of(1) == 3, "dst's nodes must come from its own allocator #1");
    CHECK(values(dst) == std::vector<int>{0, 1, 2});
}

CPPATLAS_TEST("move assignment, POCMA false, UNEQUAL allocators, non-empty destination") {
    using A = LedgerAlloc<Tracked, false, false, false>;
    forward_list<Tracked, A> dst(A(1));
    forward_list<Tracked, A> src(A(2));
    fill(dst, 100, 5);
    fill(src, 0, 3);
    CounterScope scope;
    dst = std::move(src);
    VERIFY(expect::no_copies(scope.delta(), "move assignment"));
    CHECK(dst.get_allocator().id == 1);
    CHECK(values(dst) == std::vector<int>{0, 1, 2});
}

CPPATLAS_TEST("move assignment, POCMA true: steal nodes and allocator, no element operations") {
    using A = LedgerAlloc<Tracked, false, true, false>;
    forward_list<Tracked, A> dst(A(1));
    forward_list<Tracked, A> src(A(2));
    fill(dst, 100, 2);
    fill(src, 0, 3);
    const long allocs = ledger::stats().allocations;
    CounterScope scope;
    dst = std::move(src);
    const Counts d = scope.delta();
    CHECK_MESSAGE(d.constructions() == 0,
                  "propagate_on_container_move_assignment is true: dst takes src's allocator, so it can take its "
                  "nodes too; no element may be constructed (saw " << to_string(d) << ")");
    CHECK(ledger::stats().allocations == allocs);
    CHECK(dst.get_allocator().id == 2);
    CHECK(values(dst) == std::vector<int>{0, 1, 2});
}

CPPATLAS_TEST("move assignment with EQUAL allocators steals the nodes") {
    using A = LedgerAlloc<Tracked, false, false, false>;
    forward_list<Tracked, A> dst(A(5));
    forward_list<Tracked, A> src(A(5));
    fill(src, 0, 3);
    const long allocs = ledger::stats().allocations;
    CounterScope scope;
    dst = std::move(src);
    CHECK_MESSAGE(scope.delta().constructions() == 0,
                  "the allocators compare equal, so dst can take src's nodes: no element may be constructed");
    CHECK(ledger::stats().allocations == allocs);
    CHECK(values(dst) == std::vector<int>{0, 1, 2});
}

CPPATLAS_TEST("move assignment is noexcept when the allocator is always equal") {
    CHECK_MESSAGE((std::is_nothrow_move_assignable_v<forward_list<Tracked, allocator<Tracked>>>),
                  "with my::allocator (is_always_equal) move assignment cannot need new nodes, so it can be "
                  "noexcept: noexcept(node_traits::propagate_on_container_move_assignment::value || "
                  "node_traits::is_always_equal::value)");
    forward_list<Tracked, allocator<Tracked>> a;
    forward_list<Tracked, allocator<Tracked>> b;
    fill(a, 0, 3);
    CounterScope scope;
    b = std::move(a);
    VERIFY(expect::no_element_ops(scope.delta(), "move assignment with my::allocator"));
    CHECK(values(b) == std::vector<int>{0, 1, 2});
}

// ---------------------------------------------------------------- swap
CPPATLAS_TEST("swap, POCS true: contents and allocators trade places, no element operations") {
    using A = LedgerAlloc<Tracked, false, false, true>;
    forward_list<Tracked, A> a(A(1));
    forward_list<Tracked, A> b(A(2));
    fill(a, 0, 2);
    fill(b, 10, 3);
    CounterScope scope;
    a.swap(b);
    VERIFY(expect::no_element_ops(scope.delta(), "swap"));
    CHECK(values(a) == std::vector<int>{10, 11, 12});
    CHECK(values(b) == std::vector<int>{0, 1});
    CHECK_MESSAGE(a.get_allocator().id == 2, "propagate_on_container_swap is true: swap the allocators too");
    CHECK(b.get_allocator().id == 1);
}

CPPATLAS_TEST("swap with equal allocators swaps the contents") {
    forward_list<Tracked, CountingAlloc<Tracked>> a(CountingAlloc<Tracked>(1));
    forward_list<Tracked, CountingAlloc<Tracked>> b(CountingAlloc<Tracked>(1));
    fill(a, 0, 1);
    fill(b, 5, 2);
    a.swap(b);
    CHECK(values(a) == std::vector<int>{5, 6});
    CHECK(values(b) == std::vector<int>{0});
}

CPPATLAS_TEST("copies and moves of lists of strings with my::allocator") {
    forward_list<std::string, allocator<std::string>> a;
    a.push_front(std::string(64, 'x'));
    a.push_front(std::string(64, 'y'));
    auto b = a;
    forward_list<std::string, allocator<std::string>> c;
    c = b;
    auto d = std::move(b);
    c = std::move(d);
    REQUIRE_FALSE(c.empty());
    CHECK(c.front() == std::string(64, 'y'));
}
