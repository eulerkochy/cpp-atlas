// Stage 1 - minimal-allocator
// Spec: https://cppatlas.com/build/allocators/minimal-allocator
//
// The smallest allocator the standard accepts: value_type, allocate(n),
// deallocate(p, n), a converting constructor and ==. Standard containers
// take it as it is.
//
// ---------------------------------------------------------------------------
// THE STAGE FILE PATTERN (details in tests/support/README.md)
//
//   #include "support/harness.hpp"
//   using namespace cppatlas;
//
//   namespace preflight {            // 1. one check per member the tests use
//   CPPATLAS_PREFLIGHT(has_allocate, "stage 1 (minimal-allocator): ...",
//       my::allocator<int>, requires(V& a, std::size_t n) { a.allocate(n); });
//   }
//   CPPATLAS_STAGE_GATE(preflight::has_allocate && ...);   // 2. AND them all
//
//   CPPATLAS_TEST("allocate returns storage") {            // 3. gated test bodies
//       allocator<int> a;     // `allocator` == my::allocator, but DEPENDENT
//       ...
//   }
// ---------------------------------------------------------------------------
#include <list>
#include <vector>

#include "support/harness.hpp"

using namespace cppatlas;

namespace preflight {

CPPATLAS_PREFLIGHT(has_value_type,
                   "stage 1 (minimal-allocator): my::allocator<T> needs `using value_type = T;`.",
                   my::allocator<int>, std::same_as<typename V::value_type, int>);

CPPATLAS_PREFLIGHT(default_constructible,
                   "stage 1 (minimal-allocator): my::allocator<T> needs a default constructor.",
                   my::allocator<int>, std::default_initializable<V>);

CPPATLAS_PREFLIGHT(has_allocate,
                   "stage 1 (minimal-allocator): my::allocator<T> needs `T* allocate(std::size_t n)`.",
                   my::allocator<int>,
                   requires(V& a, std::size_t n) {
                       { a.allocate(n) } -> std::same_as<int*>;
                   });

CPPATLAS_PREFLIGHT(has_deallocate,
                   "stage 1 (minimal-allocator): my::allocator<T> needs `void deallocate(T* p, std::size_t n)`.",
                   my::allocator<int>, requires(V& a, int* p, std::size_t n) { a.deallocate(p, n); });

CPPATLAS_PREFLIGHT(has_converting_ctor,
                   "stage 1 (minimal-allocator): my::allocator<T> needs a converting constructor "
                   "`template <class U> allocator(const allocator<U>&) noexcept` (containers rebind it).",
                   my::allocator<int>, std::constructible_from<V, const my::allocator<long>&>);

CPPATLAS_PREFLIGHT(has_equality,
                   "stage 1 (minimal-allocator): my::allocator needs `operator==` between my::allocator<T> and "
                   "my::allocator<U>.",
                   my::allocator<int>,
                   requires(const V& a, const my::allocator<long>& b) {
                       { a == b } -> std::convertible_to<bool>;
                       { a != b } -> std::convertible_to<bool>;
                   });

}  // namespace preflight

CPPATLAS_STAGE_GATE(preflight::has_value_type && preflight::default_constructible && preflight::has_allocate &&
                    preflight::has_deallocate && preflight::has_converting_ctor && preflight::has_equality);

CPPATLAS_TEST("allocate(n) returns writable storage for n objects, deallocate gives it back") {
    allocator<int> a;
    int* p = a.allocate(16);
    REQUIRE_MESSAGE(p != nullptr, "allocate(16) returned a null pointer -> return ::operator new(n * sizeof(T))");
    for (int i = 0; i < 16; ++i) p[i] = i * i;  // int is implicit-lifetime: writing is fine
    int sum = 0;
    for (int i = 0; i < 16; ++i) sum += p[i];
    CHECK(sum == 1240);
    a.deallocate(p, 16);
}

CPPATLAS_TEST("allocate constructs nothing and deallocate destroys nothing") {
    allocator<Tracked> a;
    CounterScope scope;
    Tracked* p = a.allocate(8);
    REQUIRE(p != nullptr);
    VERIFY(expect::no_element_ops(scope.delta(), "allocate(8)",
                                  "allocate returns RAW storage: no `new T[n]`, no constructor calls. Constructing "
                                  "elements is the container's job (allocator_traits::construct)."));
    scope.restart();
    a.deallocate(p, 8);
    VERIFY(expect::no_element_ops(scope.delta(), "deallocate(p, 8)",
                                  "deallocate only frees memory; destroying elements is the container's job."));
}

CPPATLAS_TEST("allocate works for a type with no default constructor") {
    // If this does not COMPILE, allocate uses `new T[n]`.
    allocator<NoDefault> a;
    NoDefault* p = a.allocate(3);
    REQUIRE(p != nullptr);
    a.deallocate(p, 3);
}

CPPATLAS_TEST("every allocation is freed: deallocate really releases the memory") {
    // The harness records every global operator new made in this test; a
    // deallocate that does nothing leaves 10 blocks behind and fails here.
    allocator<double> a;
    for (int i = 1; i <= 10; ++i) {
        double* p = a.allocate(static_cast<std::size_t>(i));
        REQUIRE(p != nullptr);
        a.deallocate(p, static_cast<std::size_t>(i));
    }
}

CPPATLAS_TEST("allocate(0) and deallocate(p, 0) are safe") {
    allocator<int> a;
    int* p = a.allocate(0);
    a.deallocate(p, 0);
}

CPPATLAS_TEST("any two my::allocator objects compare equal, even across element types") {
    allocator<int> a;
    allocator<int> b;
    allocator<long> c;
    INFO("my::allocator has no state: memory from one can be freed by any other, so == is always true");
    CHECK(a == b);
    CHECK(a == c);
    CHECK_FALSE(a != c);
}

CPPATLAS_TEST("rebinding: an allocator<long> can be built from an allocator<int>") {
    allocator<int> a;
    allocator<long> b(a);
    long* p = b.allocate(2);
    REQUIRE(p != nullptr);
    p[0] = 1;
    p[1] = 2;
    CHECK(p[0] + p[1] == 3);
    b.deallocate(p, 2);
}

CPPATLAS_TEST("std::vector<T, my::allocator<T>> works") {
    std::vector<Tracked, allocator<Tracked>> v;
    for (int i = 0; i < 50; ++i) v.push_back(Tracked(i));
    REQUIRE(v.size() == 50);
    CHECK(v[0] == 0);
    CHECK(v[49] == 49);
    v.clear();
    v.shrink_to_fit();
}

CPPATLAS_TEST("std::list<T, my::allocator<T>> works (it rebinds the allocator to its node type)") {
    std::list<Tracked, allocator<Tracked>> l;
    for (int i = 0; i < 20; ++i) l.push_back(Tracked(i));
    REQUIRE(l.size() == 20);
    CHECK(l.front() == 0);
    CHECK(l.back() == 19);
    l.pop_front();
    CHECK(l.front() == 1);
}

CPPATLAS_TEST("std::vector<std::string, my::allocator<std::string>> survives growth and copies") {
    std::vector<std::string, allocator<std::string>> v;
    for (int i = 0; i < 100; ++i) v.push_back(std::string(40, static_cast<char>('a' + i % 26)));
    auto copy = v;
    REQUIRE(copy.size() == 100);
    CHECK(copy[27] == std::string(40, 'b'));
}
