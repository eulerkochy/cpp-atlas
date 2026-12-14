// Stage 4 - node-container
// Spec: https://cppatlas.com/build/allocators/node-container
//
// An allocator-aware singly linked list: it rebinds its allocator to the node
// type, allocates exactly one node per element through
// allocator_traits<NodeAlloc>, constructs and destroys elements through
// allocator_traits, and gives every node back.
#include <algorithm>
#include <iterator>
#include <vector>

#include "support/harness.hpp"

using namespace cppatlas;

namespace preflight {

using L = my::forward_list<Tracked, CountingAlloc<Tracked>>;

CPPATLAS_PREFLIGHT(default_constructible,
                   "stage 4 (node-container): my::forward_list<T, A> needs a default constructor.", L,
                   std::default_initializable<V> && std::destructible<V>);
CPPATLAS_PREFLIGHT(allocator_ctor,
                   "stage 4 (node-container): my::forward_list<T, A> needs `explicit forward_list(const A& a)`.", L,
                   std::constructible_from<V, const CountingAlloc<Tracked>&>);
CPPATLAS_PREFLIGHT(has_allocator_type,
                   "stage 4 (node-container): my::forward_list<T, A> needs `using allocator_type = A;`.", L,
                   std::same_as<typename V::allocator_type, CountingAlloc<Tracked>>);
CPPATLAS_PREFLIGHT(has_get_allocator,
                   "stage 4 (node-container): my::forward_list<T, A> needs `A get_allocator() const`.", L,
                   requires(const V& l) {
                       { l.get_allocator() } -> std::same_as<CountingAlloc<Tracked>>;
                   });
CPPATLAS_PREFLIGHT(has_empty, "stage 4 (node-container): my::forward_list<T, A> needs `bool empty() const`.", L,
                   requires(const V& l) {
                       { l.empty() } -> std::convertible_to<bool>;
                   });
CPPATLAS_PREFLIGHT(has_front,
                   "stage 4 (node-container): my::forward_list<T, A> needs `T& front()` and `const T& front() const`.",
                   L,
                   requires(V& l, const V& cl) {
                       { l.front() } -> std::same_as<Tracked&>;
                       { cl.front() } -> std::same_as<const Tracked&>;
                   });
CPPATLAS_PREFLIGHT(has_push_front,
                   "stage 4 (node-container): my::forward_list<T, A> needs `void push_front(const T&)` and "
                   "`void push_front(T&&)`.",
                   L,
                   requires(V& l, const Tracked& t) {
                       l.push_front(t);
                       l.push_front(Tracked(1));
                   });
CPPATLAS_PREFLIGHT(has_emplace_front,
                   "stage 4 (node-container): my::forward_list<T, A> needs "
                   "`template <class... Args> T& emplace_front(Args&&... args)`.",
                   L,
                   requires(V& l) {
                       { l.emplace_front(1) } -> std::same_as<Tracked&>;
                   });
CPPATLAS_PREFLIGHT(has_pop_front, "stage 4 (node-container): my::forward_list<T, A> needs `void pop_front()`.", L,
                   requires(V& l) { l.pop_front(); });
CPPATLAS_PREFLIGHT(has_clear, "stage 4 (node-container): my::forward_list<T, A> needs `void clear() noexcept`.", L,
                   requires(V& l) { l.clear(); });
CPPATLAS_PREFLIGHT(has_iterators,
                   "stage 4 (node-container): my::forward_list<T, A> needs begin()/end() (and const overloads) "
                   "returning forward iterators (iterator_category, value_type, difference_type, pointer, "
                   "reference, *, ->, ++, ==).",
                   L,
                   requires(V& l, const V& cl) {
                       requires std::forward_iterator<decltype(l.begin())>;
                       requires std::forward_iterator<decltype(cl.begin())>;
                       { l.end() } -> std::same_as<decltype(l.begin())>;
                       { cl.end() } -> std::same_as<decltype(cl.begin())>;
                       { *cl.begin() } -> std::same_as<const Tracked&>;
                   });

}  // namespace preflight

CPPATLAS_STAGE_GATE(preflight::default_constructible && preflight::allocator_ctor && preflight::has_allocator_type &&
                    preflight::has_get_allocator && preflight::has_empty && preflight::has_front &&
                    preflight::has_push_front && preflight::has_emplace_front && preflight::has_pop_front &&
                    preflight::has_clear && preflight::has_iterators);

namespace {
// The values of a list, in iteration order. Stops after `limit` elements so a
// broken (cyclic) list cannot hang the test.
template <class List>
std::vector<int> values(const List& l, std::size_t limit = 100000) {
    std::vector<int> out;
    for (auto it = l.begin(); it != l.end() && out.size() < limit; ++it) out.push_back(it->value());
    return out;
}
}  // namespace

CPPATLAS_TEST("a default-constructed list is empty and allocates nothing") {
    forward_list<Tracked, CountingAlloc<Tracked>> l;
    CHECK(l.empty());
    CHECK(l.begin() == l.end());
    CHECK_MESSAGE(ledger::stats().allocations == 0,
                  "an empty list must not allocate (no sentinel node from the allocator: keep the head pointer, "
                  "or a node_base with only a `next` pointer, inside the list object)");
}

CPPATLAS_TEST("push_front adds to the front; iteration runs front to back") {
    forward_list<Tracked, CountingAlloc<Tracked>> l;
    for (int i = 1; i <= 5; ++i) l.push_front(Tracked(i));
    CHECK_FALSE(l.empty());
    CHECK(l.front() == 5);
    CHECK(values(l) == std::vector<int>{5, 4, 3, 2, 1});
    l.front() = Tracked(50);
    CHECK(l.front() == 50);
}

CPPATLAS_TEST("one allocation per element, through the allocator rebound to the NODE type") {
    forward_list<Tracked, CountingAlloc<Tracked>> l;
    for (int i = 0; i < 10; ++i) l.push_front(Tracked(i));
    CHECK(ledger::stats().allocations == 10);
    long wrong_n = 0, wrong_type = 0;
    std::size_t elem_size = 0;
    ledger::for_each_live([&](const ledger::Entry& e) {
        if (e.n != 1) ++wrong_n;
        if (*e.type == typeid(Tracked) || e.elem_size <= sizeof(Tracked)) ++wrong_type;
        elem_size = e.elem_size;
    });
    CHECK_MESSAGE(wrong_n == 0, wrong_n << " allocation(s) asked for more than one object.\n-> allocate ONE node "
                                           "per element: node_traits::allocate(node_alloc_, 1)");
    CHECK_MESSAGE(wrong_type == 0,
                  "the list allocated through CountingAlloc<Tracked> itself (objects of " << elem_size
                  << " bytes; sizeof(Tracked) is " << sizeof(Tracked)
                  << ").\n-> a node holds the element AND the next pointer. Rebind: `using node_alloc = typename "
                     "my::allocator_traits<A>::template rebind_alloc<node>;` and allocate nodes with it.");
}

CPPATLAS_TEST("elements are constructed and destroyed through allocator_traits") {
    {
        forward_list<Tracked, CountingAlloc<Tracked>> l;
        for (int i = 0; i < 6; ++i) l.emplace_front(i);
        CHECK_MESSAGE(ledger::stats().constructs == 6,
                      "CountingAlloc counts its construct() calls: saw " << ledger::stats().constructs
                      << " for 6 elements.\n-> construct each element with node_traits::construct(alloc_, "
                         "std::addressof(n->value), args...), not with placement new or std::construct_at");
        l.pop_front();
        CHECK(ledger::stats().destroys == 1);
    }
    CHECK_MESSAGE(ledger::stats().destroys == 6,
                  "CountingAlloc counts its destroy() calls: saw " << ledger::stats().destroys
                  << " for 6 elements.\n-> destroy each element with node_traits::destroy(alloc_, "
                     "std::addressof(n->value))");
}

CPPATLAS_TEST("pop_front and clear destroy and deallocate exactly once") {
    forward_list<Tracked, CountingAlloc<Tracked>> l;
    for (int i = 0; i < 4; ++i) l.push_front(Tracked(i));
    CounterScope scope;
    l.pop_front();
    VERIFY(expect::ops(scope.delta(), Op::destroy, 1, "pop_front destroys the front element"));
    CHECK(ledger::stats().live == 3);
    CHECK(l.front() == 2);
    l.clear();
    CHECK(l.empty());
    CHECK(ledger::stats().live == 0);
    VERIFY(expect::all_destroyed("after clear()"));
    l.push_front(Tracked(9));  // still usable after clear
    CHECK(values(l) == std::vector<int>{9});
}

CPPATLAS_TEST("push_front(const T&) copies once, push_front(T&&) moves once") {
    forward_list<Tracked, CountingAlloc<Tracked>> l;
    const Tracked a(1);
    Tracked b(2);
    CounterScope scope;
    l.push_front(a);
    VERIFY(expect::first_failure({expect::ops(scope.delta(), Op::copy_construct, 1), expect::ops(scope.delta(), Op::move_construct, 0)}));
    scope.restart();
    l.push_front(std::move(b));
    VERIFY(expect::first_failure(
        {expect::ops(scope.delta(), Op::move_construct, 1,
                     "push_front(T&&) must forward the rvalue: emplace_front(std::move(value))"),
         expect::no_copies(scope.delta(), "push_front(T&&)")}));
}

CPPATLAS_TEST("emplace_front constructs in place from the arguments and returns the new element") {
    forward_list<MultiArg, CountingAlloc<MultiArg>> l;
    CounterScope scope;
    MultiArg& r = l.emplace_front(1, 2);
    CHECK(&r == &l.front());
    VERIFY(expect::first_failure({expect::ops(scope.delta(), Op::value_construct, 1),
                                  expect::ops(scope.delta(), Op::move_construct, 0),
                                  expect::ops(scope.delta(), Op::copy_construct, 0)}));
}

CPPATLAS_TEST("element types without a default constructor work") {
    forward_list<NoDefault, CountingAlloc<NoDefault>> l;
    l.emplace_front(3);
    l.emplace_front(4);
    CHECK(values(l) == std::vector<int>{4, 3});
}

CPPATLAS_TEST("move-only element types work") {
    forward_list<MoveOnly, CountingAlloc<MoveOnly>> l;
    l.push_front(MoveOnly(1));
    l.emplace_front(2);
    CHECK(values(l) == std::vector<int>{2, 1});
}

CPPATLAS_TEST("a throwing element constructor leaves the list unchanged and frees the node") {
    forward_list<Tracked, CountingAlloc<Tracked>> l;
    l.push_front(Tracked(1));
    l.push_front(Tracked(2));
    const Tracked x(3);
    const long live_blocks = ledger::stats().live;
    {
        ThrowOn arm(Op::copy_construct, 1);
        CHECK_THROWS_AS(l.push_front(x), InjectedError);
        CHECK(arm.fired());
    }
    CHECK_MESSAGE(ledger::stats().live == live_blocks,
                  "the node allocated for the element was not deallocated when constructing the element threw.\n-> "
                  "allocate the node, then try { construct } catch (...) { deallocate the node; throw; }");
    CHECK(values(l) == std::vector<int>{2, 1});
}

CPPATLAS_TEST("the list remembers its allocator: get_allocator(), and every node comes from it") {
    forward_list<Tracked, CountingAlloc<Tracked>> l(CountingAlloc<Tracked>(7));
    CHECK(l.get_allocator().id == 7);
    for (int i = 0; i < 3; ++i) l.push_front(Tracked(i));
    long other_ids = 0;
    ledger::for_each_live([&](const ledger::Entry& e) { other_ids += e.id != 7; });
    CHECK_MESSAGE(other_ids == 0, "nodes were allocated through an allocator other than the one passed to the "
                                  "constructor.\n-> store the allocator (rebound to the node type) in the list and "
                                  "use that stored object for every allocate/deallocate");
}

CPPATLAS_TEST("iterators: forward iteration, const iteration, standard algorithms") {
    forward_list<Tracked, CountingAlloc<Tracked>> l;
    for (int i = 0; i < 5; ++i) l.push_front(Tracked(i));
    const auto& cl = l;
    CHECK(std::distance(cl.begin(), cl.end()) == 5);
    auto it = std::find_if(l.begin(), l.end(), [](const Tracked& t) { return t == 2; });
    REQUIRE(it != l.end());
    *it = Tracked(20);
    CHECK(values(l) == std::vector<int>{4, 3, 20, 1, 0});
    auto copy = it;
    ++it;
    CHECK(copy != it);
    CHECK(*it == 1);
    int sum = 0;
    for (const Tracked& t : cl) sum += t.value();
    CHECK(sum == 28);
}

CPPATLAS_TEST("works with an allocator without construct/destroy members (MinimalAlloc)") {
    forward_list<std::string, MinimalAlloc<std::string>> l;
    l.push_front(std::string(50, 'a'));
    l.emplace_front(30, 'b');
    REQUIRE_FALSE(l.empty());
    CHECK(l.front() == std::string(30, 'b'));
}

CPPATLAS_TEST("works with my::allocator") {
    forward_list<Tracked, allocator<Tracked>> l;
    for (int i = 0; i < 100; ++i) l.push_front(Tracked(i));
    CHECK(l.front() == 99);
    l.clear();
    CHECK(l.empty());
}

CPPATLAS_TEST("a long list is destroyed completely") {
    {
        forward_list<int, CountingAlloc<int>> l;
        for (int i = 0; i < 20000; ++i) l.push_front(i);
        CHECK(ledger::stats().live == 20000);
    }
    CHECK(ledger::stats().live == 0);
}
