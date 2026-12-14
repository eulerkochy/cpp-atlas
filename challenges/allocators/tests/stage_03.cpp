// Stage 3 - allocator-traits
// Spec: https://cppatlas.com/build/allocators/allocator-traits
//
// my::allocator_traits<A> forwards to A when A has the member and supplies the
// standard default when it does not. Each test pairs an allocator that
// declares a member with one that does not.
#include <cstdint>
#include <limits>
#include <string>

#include "support/harness.hpp"

using namespace cppatlas;

namespace preflight {

CPPATLAS_PREFLIGHT(has_pointer, "stage 3 (allocator-traits): my::allocator_traits<A> needs `using pointer = ...;`.",
                   my::allocator_traits<MinimalAlloc<int>>, requires { typename V::pointer; });
CPPATLAS_PREFLIGHT(has_const_pointer,
                   "stage 3 (allocator-traits): my::allocator_traits<A> needs `using const_pointer = ...;`.",
                   my::allocator_traits<MinimalAlloc<int>>, requires { typename V::const_pointer; });
CPPATLAS_PREFLIGHT(has_difference_type,
                   "stage 3 (allocator-traits): my::allocator_traits<A> needs `using difference_type = ...;`.",
                   my::allocator_traits<MinimalAlloc<int>>, requires { typename V::difference_type; });
CPPATLAS_PREFLIGHT(has_size_type,
                   "stage 3 (allocator-traits): my::allocator_traits<A> needs `using size_type = ...;`.",
                   my::allocator_traits<MinimalAlloc<int>>, requires { typename V::size_type; });
CPPATLAS_PREFLIGHT(has_pocca,
                   "stage 3 (allocator-traits): my::allocator_traits<A> needs "
                   "`using propagate_on_container_copy_assignment = ...;`.",
                   my::allocator_traits<MinimalAlloc<int>>,
                   requires { typename V::propagate_on_container_copy_assignment; });
CPPATLAS_PREFLIGHT(has_pocma,
                   "stage 3 (allocator-traits): my::allocator_traits<A> needs "
                   "`using propagate_on_container_move_assignment = ...;`.",
                   my::allocator_traits<MinimalAlloc<int>>,
                   requires { typename V::propagate_on_container_move_assignment; });
CPPATLAS_PREFLIGHT(has_pocs,
                   "stage 3 (allocator-traits): my::allocator_traits<A> needs "
                   "`using propagate_on_container_swap = ...;`.",
                   my::allocator_traits<MinimalAlloc<int>>, requires { typename V::propagate_on_container_swap; });
CPPATLAS_PREFLIGHT(has_always_equal,
                   "stage 3 (allocator-traits): my::allocator_traits<A> needs `using is_always_equal = ...;`.",
                   my::allocator_traits<MinimalAlloc<int>>, requires { typename V::is_always_equal; });
CPPATLAS_PREFLIGHT(has_rebind_alloc,
                   "stage 3 (allocator-traits): my::allocator_traits<A> needs "
                   "`template <class U> using rebind_alloc = ...;`.",
                   my::allocator_traits<MinimalAlloc<int>>, requires { typename V::template rebind_alloc<long>; });
CPPATLAS_PREFLIGHT(has_rebind_traits,
                   "stage 3 (allocator-traits): my::allocator_traits<A> needs "
                   "`template <class U> using rebind_traits = allocator_traits<rebind_alloc<U>>;`.",
                   my::allocator_traits<MinimalAlloc<int>>, requires { typename V::template rebind_traits<long>; });
CPPATLAS_PREFLIGHT(has_allocate,
                   "stage 3 (allocator-traits): my::allocator_traits<A> needs "
                   "`static pointer allocate(A& a, size_type n)`.",
                   my::allocator_traits<MinimalAlloc<int>>,
                   requires(MinimalAlloc<int>& a) {
                       { V::allocate(a, 1) } -> std::same_as<int*>;
                   });
CPPATLAS_PREFLIGHT(has_deallocate,
                   "stage 3 (allocator-traits): my::allocator_traits<A> needs "
                   "`static void deallocate(A& a, pointer p, size_type n)`.",
                   my::allocator_traits<MinimalAlloc<int>>,
                   requires(MinimalAlloc<int>& a, int* p) { V::deallocate(a, p, 1); });
CPPATLAS_PREFLIGHT(has_construct,
                   "stage 3 (allocator-traits): my::allocator_traits<A> needs "
                   "`template <class T, class... Args> static void construct(A& a, T* p, Args&&... args)`.",
                   my::allocator_traits<MinimalAlloc<int>>,
                   requires(MinimalAlloc<int>& a, int* p, std::string* s) {
                       V::construct(a, p, 1);
                       V::construct(a, s, 3, 'x');
                   });
CPPATLAS_PREFLIGHT(has_destroy,
                   "stage 3 (allocator-traits): my::allocator_traits<A> needs "
                   "`template <class T> static void destroy(A& a, T* p)`.",
                   my::allocator_traits<MinimalAlloc<int>>,
                   requires(MinimalAlloc<int>& a, std::string* s) { V::destroy(a, s); });
CPPATLAS_PREFLIGHT(has_max_size,
                   "stage 3 (allocator-traits): my::allocator_traits<A> needs "
                   "`static size_type max_size(const A& a) noexcept`.",
                   my::allocator_traits<MinimalAlloc<int>>,
                   requires(const MinimalAlloc<int>& a) {
                       { V::max_size(a) } -> std::same_as<typename V::size_type>;
                   });
CPPATLAS_PREFLIGHT(has_select,
                   "stage 3 (allocator-traits): my::allocator_traits<A> needs "
                   "`static A select_on_container_copy_construction(const A& a)`.",
                   my::allocator_traits<MinimalAlloc<int>>,
                   requires(const MinimalAlloc<int>& a) {
                       { V::select_on_container_copy_construction(a) } -> std::same_as<MinimalAlloc<int>>;
                   });

}  // namespace preflight

CPPATLAS_STAGE_GATE(preflight::has_pointer && preflight::has_const_pointer && preflight::has_difference_type &&
                    preflight::has_size_type && preflight::has_pocca && preflight::has_pocma && preflight::has_pocs &&
                    preflight::has_always_equal && preflight::has_rebind_alloc && preflight::has_rebind_traits &&
                    preflight::has_allocate && preflight::has_deallocate && preflight::has_construct &&
                    preflight::has_destroy && preflight::has_max_size && preflight::has_select);

#define CHECK_SAME(msg, ...) CHECK_MESSAGE((std::is_same_v<__VA_ARGS__>), msg)

CPPATLAS_TEST("pointer types: defaults for MinimalAlloc, the declared ones for FullAlloc") {
    using M = allocator_traits<MinimalAlloc<int>>;
    using F = allocator_traits<FullAlloc<int>>;
    CHECK_SAME("allocator_type must be A itself", typename M::allocator_type, MinimalAlloc<int>);
    CHECK_SAME("value_type must be A::value_type", typename M::value_type, int);
    CHECK_SAME("pointer: MinimalAlloc declares none, so the default is value_type*", typename M::pointer, int*);
    CHECK_SAME("const_pointer: the default is pointer_traits<pointer>::rebind<const value_type>, i.e. const int*",
               typename M::const_pointer, const int*);
    CHECK_SAME("pointer: FullAlloc declares `using pointer = T*;`; use A::pointer when it exists", typename F::pointer,
               int*);
    CHECK_SAME("const_pointer: FullAlloc declares it; use A::const_pointer", typename F::const_pointer, const int*);
}

CPPATLAS_TEST("difference_type and size_type: declared, or derived from each other") {
    using M = allocator_traits<MinimalAlloc<int>>;
    using S = allocator_traits<ShortDiffAlloc<int>>;
    using P = allocator_traits<PartialAlloc<int>>;
    using F = allocator_traits<FullAlloc<int>>;
    CHECK_SAME("difference_type default: pointer_traits<pointer>::difference_type (std::ptrdiff_t)",
               typename M::difference_type, std::ptrdiff_t);
    CHECK_SAME("size_type default: std::make_unsigned_t<difference_type> (std::size_t here)", typename M::size_type,
               std::size_t);
    CHECK_SAME("ShortDiffAlloc declares difference_type = short: use it", typename S::difference_type, short);
    CHECK_SAME("ShortDiffAlloc declares no size_type, so it is make_unsigned_t<difference_type> = unsigned short. "
               "-> derive size_type from YOUR difference_type, not from std::ptrdiff_t",
               typename S::size_type, unsigned short);
    CHECK_SAME("PartialAlloc declares size_type = unsigned short: use A::size_type", typename P::size_type,
               unsigned short);
    CHECK_SAME("FullAlloc declares difference_type = short", typename F::difference_type, short);
    CHECK_SAME("FullAlloc declares size_type = unsigned short", typename F::size_type, unsigned short);
}

CPPATLAS_TEST("propagation traits default to false_type and forward the declared ones") {
    using M = allocator_traits<MinimalAlloc<int>>;
    using F = allocator_traits<FullAlloc<int>>;
    using L = allocator_traits<LedgerAlloc<int, true, false, true>>;
    CHECK_SAME("propagate_on_container_copy_assignment default: std::false_type",
               typename M::propagate_on_container_copy_assignment, std::false_type);
    CHECK_SAME("propagate_on_container_move_assignment default: std::false_type",
               typename M::propagate_on_container_move_assignment, std::false_type);
    CHECK_SAME("propagate_on_container_swap default: std::false_type", typename M::propagate_on_container_swap,
               std::false_type);
    CHECK_SAME("FullAlloc declares propagate_on_container_copy_assignment = true_type",
               typename F::propagate_on_container_copy_assignment, std::true_type);
    CHECK_SAME("FullAlloc declares propagate_on_container_move_assignment = true_type",
               typename F::propagate_on_container_move_assignment, std::true_type);
    CHECK_SAME("FullAlloc declares propagate_on_container_swap = true_type", typename F::propagate_on_container_swap,
               std::true_type);
    CHECK_MESSAGE(L::propagate_on_container_copy_assignment::value, "LedgerAlloc<int, POCCA=true, ...>");
    CHECK_MESSAGE(!L::propagate_on_container_move_assignment::value, "LedgerAlloc<int, ..., POCMA=false, ...>");
    CHECK_MESSAGE(L::propagate_on_container_swap::value, "LedgerAlloc<int, ..., POCS=true>");
}

CPPATLAS_TEST("is_always_equal: declared, else std::is_empty<A>") {
    CHECK_MESSAGE(allocator_traits<MinimalAlloc<int>>::is_always_equal::value,
                  "MinimalAlloc is an empty class and declares no is_always_equal: the default is "
                  "std::is_empty<A>::type, which is true_type");
    CHECK_MESSAGE(!allocator_traits<LedgerAlloc<int>>::is_always_equal::value,
                  "LedgerAlloc declares is_always_equal = false_type");
    CHECK_MESSAGE(!allocator_traits<FullAlloc<int>>::is_always_equal::value,
                  "FullAlloc declares is_always_equal = false_type");
    CHECK_SAME("is_always_equal for an empty allocator must be std::true_type itself (std::is_empty<A>::type)",
               typename allocator_traits<MinimalAlloc<int>>::is_always_equal, std::true_type);
}

CPPATLAS_TEST("rebind_alloc: nested rebind<U>::other wins; otherwise the first template argument is replaced") {
    using M = allocator_traits<MinimalAlloc<int>>;
    using T = allocator_traits<TaggedAlloc<int, SomeTag>>;
    using F = allocator_traits<FullAlloc<int>>;
    CHECK_SAME("MinimalAlloc<int> rebound to long: MinimalAlloc<long> (no nested rebind, so replace the first "
               "template argument)",
               typename M::template rebind_alloc<long>, MinimalAlloc<long>);
    CHECK_SAME("TaggedAlloc<int, SomeTag> rebound to long must keep SomeTag: TaggedAlloc<long, SomeTag>. -> match "
               "`Alloc<T, Args...>` and produce `Alloc<U, Args...>`",
               typename T::template rebind_alloc<long>, TaggedAlloc<long, SomeTag>);
    CHECK_SAME("FullAlloc declares `template <class U> struct rebind { using other = RebindTarget<U>; }`: when A has "
               "a nested rebind, rebind_alloc<U> is A::rebind<U>::other",
               typename F::template rebind_alloc<long>, RebindTarget<long>);
    CHECK_SAME("rebind_traits<U> is allocator_traits<rebind_alloc<U>>", typename M::template rebind_traits<long>,
               allocator_traits<MinimalAlloc<long>>);
    CHECK_SAME("LedgerAlloc has non-type template parameters, so only its nested rebind can rebind it",
               typename allocator_traits<LedgerAlloc<int, true>>::template rebind_alloc<char>,
               LedgerAlloc<char, true>);
}

CPPATLAS_TEST("allocate and deallocate forward to the allocator") {
    LedgerAlloc<int> a(4);
    using A = allocator_traits<LedgerAlloc<int>>;
    int* p = A::allocate(a, 6);
    REQUIRE(p != nullptr);
    CHECK(ledger::stats().allocations == 1);
    A::deallocate(a, p, 6);
    CHECK(ledger::stats().deallocations == 1);
}

CPPATLAS_TEST("construct and destroy: A's members when present (FullAlloc counts them)") {
    FullAlloc<Tracked> a;
    using A = allocator_traits<FullAlloc<Tracked>>;
    Tracked* p = A::allocate(a, 1);
    REQUIRE(p != nullptr);
    A::construct(a, p, 42);
    CHECK_MESSAGE(full_alloc_counters().constructs == 1,
                  "FullAlloc has a construct member: allocator_traits::construct must call a.construct(p, args...)");
    CHECK(*p == 42);
    A::destroy(a, p);
    CHECK_MESSAGE(full_alloc_counters().destroys == 1,
                  "FullAlloc has a destroy member: allocator_traits::destroy must call a.destroy(p)");
    A::deallocate(a, p, 1);
}

CPPATLAS_TEST("construct and destroy: std::construct_at / std::destroy_at when A has no members") {
    MinimalAlloc<Tracked> a;
    using A = allocator_traits<MinimalAlloc<Tracked>>;
    Tracked* p = A::allocate(a, 2);
    REQUIRE(p != nullptr);
    CounterScope scope;
    A::construct(a, p, 7);
    A::construct(a, p + 1, p[0]);  // copy
    VERIFY(expect::first_failure({expect::ops(scope.delta(), Op::value_construct, 1),
                                  expect::ops(scope.delta(), Op::copy_construct, 1)}));
    CHECK(p[1] == 7);
    A::destroy(a, p + 1);
    A::destroy(a, p);
    VERIFY(expect::ops(scope.delta(), Op::destroy, 2,
                       "allocator_traits::destroy must run the destructor (std::destroy_at) when A has no destroy"));
    A::deallocate(a, p, 2);
}

CPPATLAS_TEST("construct forwards its arguments perfectly (rvalues stay rvalues)") {
    MinimalAlloc<MoveOnly> a;
    using A = allocator_traits<MinimalAlloc<MoveOnly>>;
    MoveOnly* p = A::allocate(a, 1);
    REQUIRE(p != nullptr);
    MoveOnly src(5);
    CounterScope scope;
    A::construct(a, p, std::move(src));
    VERIFY(expect::ops(scope.delta(), Op::move_construct, 1, "use std::forward<Args>(args)..."));
    CHECK(*p == 5);
    A::destroy(a, p);
    A::deallocate(a, p, 1);
}

CPPATLAS_TEST("max_size: A::max_size() when present, else numeric_limits<size_type>::max() / sizeof(value_type)") {
    CHECK_MESSAGE(allocator_traits<FullAlloc<int>>::max_size(FullAlloc<int>{}) == 42,
                  "FullAlloc::max_size() returns 42: call it when it exists");
    CHECK_MESSAGE(allocator_traits<PartialAlloc<std::uint32_t>>::max_size(PartialAlloc<std::uint32_t>{}) == 65535 / 4,
                  "PartialAlloc has size_type = unsigned short and no max_size(): the default is "
                  "numeric_limits<size_type>::max() / sizeof(value_type) = 65535 / 4");
    CHECK(allocator_traits<MinimalAlloc<double>>::max_size(MinimalAlloc<double>{}) ==
          std::numeric_limits<std::size_t>::max() / sizeof(double));
    CHECK(noexcept(allocator_traits<MinimalAlloc<double>>::max_size(MinimalAlloc<double>{})));
}

CPPATLAS_TEST("select_on_container_copy_construction: A's member when present, else a copy") {
    FullAlloc<int> f(5);
    const FullAlloc<int> sf = allocator_traits<FullAlloc<int>>::select_on_container_copy_construction(f);
    CHECK_MESSAGE(sf.marker == 1005,
                  "FullAlloc::select_on_container_copy_construction() marks its result (marker + 1000): call it "
                  "when it exists");
    LedgerAlloc<int> l(9);
    const LedgerAlloc<int> sl = allocator_traits<LedgerAlloc<int>>::select_on_container_copy_construction(l);
    CHECK(sl.id == 9);
    SelectAlloc<int> s(3);
    CHECK(allocator_traits<SelectAlloc<int>>::select_on_container_copy_construction(s).id == kSelectedId);
}

CPPATLAS_TEST("the traits of my::allocator itself") {
    using A = allocator_traits<allocator<int>>;
    allocator<int> a;
    int* p = A::allocate(a, 3);
    REQUIRE(p != nullptr);
    A::construct(a, p, 1);
    A::destroy(a, p);
    A::deallocate(a, p, 3);
    CHECK_MESSAGE(A::is_always_equal::value, "my::allocator is empty, so is_always_equal is true (by default or "
                                             "because it declares it)");
    CHECK_SAME("rebinding my::allocator<int> gives my::allocator<long>", typename A::template rebind_alloc<long>,
               allocator<long>);
}
