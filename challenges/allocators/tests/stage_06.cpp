// Stage 6 - polymorphic-allocator
// Spec: https://cppatlas.com/build/allocators/polymorphic-allocator
//
// my::polymorphic_allocator<T> holds a std::pmr::memory_resource* and turns
// allocate(n) into resource->allocate(n * sizeof(T), alignof(T)). Its
// construct() does uses-allocator construction, so a string inside a list
// gets the list's resource too. Plus the two standard resources:
// new_delete_resource() and null_memory_resource().
#include <string>
#include <utility>

#include "support/harness.hpp"

using namespace cppatlas;

namespace preflight {

using PA = my::polymorphic_allocator<int>;
using R = std::pmr::memory_resource;

CPPATLAS_PREFLIGHT(has_value_type,
                   "stage 6 (polymorphic-allocator): my::polymorphic_allocator<T> needs `using value_type = T;`.", PA,
                   std::same_as<typename V::value_type, int>);
CPPATLAS_PREFLIGHT(default_ctor,
                   "stage 6 (polymorphic-allocator): my::polymorphic_allocator<T> needs a noexcept default "
                   "constructor that uses std::pmr::get_default_resource().",
                   PA, std::is_nothrow_default_constructible_v<V>);
CPPATLAS_PREFLIGHT(resource_ctor,
                   "stage 6 (polymorphic-allocator): my::polymorphic_allocator<T> needs an IMPLICIT constructor "
                   "`polymorphic_allocator(std::pmr::memory_resource* r) noexcept`.",
                   PA, std::is_nothrow_convertible_v<R*, V>);
CPPATLAS_PREFLIGHT(converting_ctor,
                   "stage 6 (polymorphic-allocator): my::polymorphic_allocator<T> needs a converting constructor "
                   "`template <class U> polymorphic_allocator(const polymorphic_allocator<U>&) noexcept`.",
                   PA, std::is_nothrow_constructible_v<V, const my::polymorphic_allocator<long>&>);
CPPATLAS_PREFLIGHT(not_assignable,
                   "stage 6 (polymorphic-allocator): my::polymorphic_allocator<T> must be copy constructible but NOT "
                   "copy assignable (`operator=(const polymorphic_allocator&) = delete;`): its resource is fixed "
                   "for life.",
                   PA, std::is_copy_constructible_v<V> && !std::is_copy_assignable_v<V>);
CPPATLAS_PREFLIGHT(has_allocate,
                   "stage 6 (polymorphic-allocator): my::polymorphic_allocator<T> needs `T* allocate(std::size_t n)` "
                   "and `void deallocate(T* p, std::size_t n)`.",
                   PA,
                   requires(V& a, int* p) {
                       { a.allocate(1) } -> std::same_as<int*>;
                       a.deallocate(p, 1);
                   });
CPPATLAS_PREFLIGHT(has_resource,
                   "stage 6 (polymorphic-allocator): my::polymorphic_allocator<T> needs "
                   "`std::pmr::memory_resource* resource() const noexcept`.",
                   PA,
                   requires(const V& a) {
                       { a.resource() } -> std::same_as<R*>;
                   });
CPPATLAS_PREFLIGHT(has_construct,
                   "stage 6 (polymorphic-allocator): my::polymorphic_allocator<T> needs "
                   "`template <class U, class... Args> void construct(U* p, Args&&... args)` (uses-allocator "
                   "construction: std::uninitialized_construct_using_allocator).",
                   PA, requires(V& a, std::string* s) { a.construct(s, 3, 'x'); });
CPPATLAS_PREFLIGHT(has_select,
                   "stage 6 (polymorphic-allocator): my::polymorphic_allocator<T> needs "
                   "`polymorphic_allocator select_on_container_copy_construction() const`.",
                   PA,
                   requires(const V& a) {
                       { a.select_on_container_copy_construction() } -> std::same_as<V>;
                   });
CPPATLAS_PREFLIGHT(has_equality,
                   "stage 6 (polymorphic-allocator): my::polymorphic_allocator needs `==` (and so `!=`) between "
                   "polymorphic_allocator<T> and polymorphic_allocator<U>, comparing *resource().",
                   PA,
                   requires(const V& a, const my::polymorphic_allocator<long>& b) {
                       { a == b } -> std::convertible_to<bool>;
                       { a != b } -> std::convertible_to<bool>;
                   });

}  // namespace preflight

CPPATLAS_STAGE_GATE(preflight::has_value_type && preflight::default_ctor && preflight::resource_ctor &&
                    preflight::converting_ctor && preflight::not_assignable && preflight::has_allocate &&
                    preflight::has_resource && preflight::has_construct && preflight::has_select &&
                    preflight::has_equality);

namespace {
const char* const kLong = "a string long enough to need a heap buffer of its own";
}  // namespace

// ---------------------------------------------------------------- the two standard resources
CPPATLAS_TEST("new_delete_resource(): one shared object that allocates aligned memory") {
    std::pmr::memory_resource* r = my::new_delete_resource();
    REQUIRE_MESSAGE(r != nullptr, "my::new_delete_resource() returned nullptr.\n-> return the address of a "
                                  "function-local static object of a class derived from std::pmr::memory_resource");
    CHECK_MESSAGE(r == my::new_delete_resource(), "new_delete_resource() must return the same object every time");
    void* p = r->allocate(100, 64);
    VERIFY(expect::aligned(p, 64, "new_delete_resource()->allocate(100, 64)",
                           "pass the alignment on: ::operator new(bytes, std::align_val_t{align})"));
    r->deallocate(p, 100, 64);
    void* q = r->allocate(24, alignof(std::max_align_t));
    r->deallocate(q, 24, alignof(std::max_align_t));
    CHECK(r->is_equal(*my::new_delete_resource()));
    // The allocate/deallocate pairs must use matching operator new/delete forms
    // (checked automatically at the end of the test).
}

CPPATLAS_TEST("null_memory_resource(): allocate always throws std::bad_alloc") {
    std::pmr::memory_resource* r = my::null_memory_resource();
    REQUIRE_MESSAGE(r != nullptr, "my::null_memory_resource() returned nullptr.\n-> return the address of a "
                                  "function-local static resource whose do_allocate throws std::bad_alloc");
    CHECK(r == my::null_memory_resource());
    CHECK_THROWS_AS((void)r->allocate(1, 1), std::bad_alloc);
    CHECK_THROWS_AS((void)r->allocate(0, 8), std::bad_alloc);
    CHECK(r->is_equal(*r));
    CHECK_FALSE(r->is_equal(*my::new_delete_resource()));
}

// ---------------------------------------------------------------- polymorphic_allocator basics
CPPATLAS_TEST("allocate(n) asks the resource for n * sizeof(T) bytes aligned to alignof(T)") {
    TrackingResource r("r");
    polymorphic_allocator<Over64> a(&r);
    Over64* p = a.allocate(3);
    CHECK(r.allocations() == 1);
    CHECK_MESSAGE(r.last().bytes == 3 * sizeof(Over64),
                  "asked for " << r.last().bytes << " bytes; allocate(3) of a " << sizeof(Over64)
                               << "-byte type needs 3 * sizeof(T) = " << 3 * sizeof(Over64));
    CHECK_MESSAGE(r.last().align == alignof(Over64),
                  "asked for alignment " << r.last().align << "; pass alignof(T) = " << alignof(Over64));
    VERIFY(expect::aligned(p, 64, "polymorphic_allocator<Over64>::allocate"));
    a.deallocate(p, 3);
    CHECK(r.deallocations() == 1);
    // TrackingResource checks that deallocate passed the same (bytes, alignment).
}

CPPATLAS_TEST("allocate with an overflowing n throws std::bad_array_new_length without asking the resource") {
    TrackingResource r("r");
    polymorphic_allocator<double> a(&r);
    volatile std::size_t huge = std::numeric_limits<std::size_t>::max() / sizeof(double) + 3;
    CHECK_THROWS_AS((void)a.allocate(huge), std::bad_array_new_length);
    CHECK(r.allocations() == 0);
}

CPPATLAS_TEST("the default constructor uses std::pmr::get_default_resource()") {
    TrackingResource r("default");
    DefaultResourceGuard guard(&r);
    polymorphic_allocator<int> a;
    CHECK_MESSAGE(a.resource() == &r, "a default-constructed polymorphic_allocator must use "
                                      "std::pmr::get_default_resource(), read when it is constructed");
    int* p = a.allocate(2);
    CHECK(r.allocations() == 1);
    a.deallocate(p, 2);
}

CPPATLAS_TEST("a resource pointer converts implicitly; rebinding keeps the resource") {
    TrackingResource r("r");
    polymorphic_allocator<int> a = &r;
    polymorphic_allocator<long> b(a);
    CHECK(a.resource() == &r);
    CHECK(b.resource() == &r);
    polymorphic_allocator<int> c(b);
    CHECK(c.resource() == &r);
}

CPPATLAS_TEST("equality compares the resources (with memory_resource::operator==)") {
    TrackingResource r1("r1");
    TrackingResource r2("r2");
    polymorphic_allocator<int> a(&r1);
    polymorphic_allocator<long> b(&r1);
    polymorphic_allocator<int> c(&r2);
    CHECK(a == b);
    CHECK_FALSE(a != b);
    CHECK_FALSE(a == c);
    CHECK(a != c);
    // Two distinct new_delete pointers are the same object, so they are equal.
    CHECK(polymorphic_allocator<int>(my::new_delete_resource()) ==
          polymorphic_allocator<char>(my::new_delete_resource()));
}

CPPATLAS_TEST("select_on_container_copy_construction() returns the DEFAULT resource, not this one") {
    TrackingResource mine("mine");
    TrackingResource dflt("default");
    DefaultResourceGuard guard(&dflt);
    polymorphic_allocator<int> a(&mine);
    CHECK_MESSAGE(a.select_on_container_copy_construction().resource() == &dflt,
                  "a copied container does not inherit the original's resource: "
                  "select_on_container_copy_construction() returns polymorphic_allocator() (the default resource)");
}

// ---------------------------------------------------------------- uses-allocator construction
template <template <class...> class polymorphic_allocator>
using PString = std::basic_string<char, std::char_traits<char>, polymorphic_allocator<char>>;

CPPATLAS_TEST("construct(): a string built through the allocator gets the same resource") {
    using S = PString<polymorphic_allocator>;
    TrackingResource r("r");
    polymorphic_allocator<S> a(&r);
    S* p = a.allocate(1);
    alloc_check::AllocWindow window;
    a.construct(p, kLong);
    VERIFY(expect::no_global_allocations(window, "constructing a long pmr string through the allocator",
                                         "construct() must pass the allocator to the string: use "
                                         "std::uninitialized_construct_using_allocator(p, *this, args...)"));
    CHECK(p->get_allocator().resource() == &r);
    CHECK(*p == kLong);
    CHECK(r.allocations() == 2);  // the string's storage, and its buffer
    std::destroy_at(p);
    a.deallocate(p, 1);
}

CPPATLAS_TEST("construct(): both halves of a pair of strings get the resource") {
    using S = PString<polymorphic_allocator>;
    using P = std::pair<S, S>;
    TrackingResource r("r");
    polymorphic_allocator<P> a(&r);
    P* p = a.allocate(1);
    alloc_check::AllocWindow window;
    a.construct(p, kLong, kLong);
    VERIFY(expect::no_global_allocations(window, "constructing a pair of long pmr strings",
                                         "std::uninitialized_construct_using_allocator handles pairs for you"));
    CHECK(p->first.get_allocator().resource() == &r);
    CHECK(p->second.get_allocator().resource() == &r);
    std::destroy_at(p);
    a.deallocate(p, 1);
}

CPPATLAS_TEST("construct() of a type that does not use allocators just constructs it") {
    TrackingResource r("r");
    polymorphic_allocator<Tracked> a(&r);
    Tracked* p = a.allocate(1);
    CounterScope scope;
    a.construct(p, 7);
    VERIFY(expect::ops(scope.delta(), Op::value_construct, 1));
    CHECK(*p == 7);
    std::destroy_at(p);
    a.deallocate(p, 1);
}

// ---------------------------------------------------------------- in a container
CPPATLAS_TEST("a forward_list of strings on one resource: zero global allocations") {
    using S = PString<polymorphic_allocator>;
    TrackingResource r("r");
    {
        forward_list<S, polymorphic_allocator<S>> l{polymorphic_allocator<S>(&r)};
        alloc_check::AllocWindow window;
        for (int i = 0; i < 10; ++i) l.emplace_front(kLong);
        VERIFY(expect::no_global_allocations(window, "filling a forward_list of pmr strings on a resource",
                                             "every node AND every string buffer must come from the resource"));
        CHECK_MESSAGE(r.allocations() == 20, "expected 10 nodes + 10 string buffers from the resource, saw "
                                                 << r.allocations());
        CHECK(l.front().get_allocator().resource() == &r);
    }
    CHECK(r.live() == 0);
}

CPPATLAS_TEST("copying a forward_list with polymorphic_allocator: the copy uses the default resource") {
    using S = PString<polymorphic_allocator>;
    TrackingResource mine("mine");
    TrackingResource dflt("default");
    DefaultResourceGuard guard(&dflt);
    forward_list<S, polymorphic_allocator<S>> a{polymorphic_allocator<S>(&mine)};
    a.emplace_front(kLong);
    forward_list<S, polymorphic_allocator<S>> b(a);
    CHECK(b.get_allocator().resource() == &dflt);
    CHECK(b.front().get_allocator().resource() == &dflt);
    CHECK(dflt.allocations() == 2);
}

CPPATLAS_TEST("the list works over new_delete_resource()") {
    forward_list<int, polymorphic_allocator<int>> l{polymorphic_allocator<int>(my::new_delete_resource())};
    for (int i = 0; i < 100; ++i) l.push_front(i);
    CHECK(l.front() == 99);
}
