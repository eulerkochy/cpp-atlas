// Stage 7 - monotonic-arena
// Spec: https://cppatlas.com/build/allocators/monotonic-arena
//
// my::monotonic_buffer_resource: bump allocation from an optional initial
// buffer, then from ever larger blocks taken from an upstream resource.
// deallocate does nothing; release() (and the destructor) hand every upstream
// block back. Block sizes and the growth factor are up to you: the tests
// check only counts and bounds.
#include <array>
#include <cstring>
#include <string>

#include "support/harness.hpp"

using namespace cppatlas;

namespace preflight {

using M = my::monotonic_buffer_resource;
using R = std::pmr::memory_resource;

CPPATLAS_PREFLIGHT(derives,
                   "stage 7 (monotonic-arena): my::monotonic_buffer_resource must derive publicly from "
                   "std::pmr::memory_resource and override do_allocate, do_deallocate and do_is_equal.",
                   M, std::derived_from<V, R> && !std::is_abstract_v<V>);
CPPATLAS_PREFLIGHT(ctors,
                   "stage 7 (monotonic-arena): my::monotonic_buffer_resource needs the constructors (), "
                   "(std::pmr::memory_resource* upstream), (std::size_t initial_size), (std::size_t initial_size, "
                   "upstream), (void* buffer, std::size_t size) and (void* buffer, std::size_t size, upstream).",
                   M,
                   std::is_default_constructible_v<V> && std::is_constructible_v<V, R*> &&
                       std::is_constructible_v<V, std::size_t> && std::is_constructible_v<V, std::size_t, R*> &&
                       std::is_constructible_v<V, void*, std::size_t> &&
                       std::is_constructible_v<V, void*, std::size_t, R*>);
CPPATLAS_PREFLIGHT(not_copyable,
                   "stage 7 (monotonic-arena): my::monotonic_buffer_resource must not be copyable "
                   "(`= delete` the copy constructor and copy assignment).",
                   M, !std::is_copy_constructible_v<V> && !std::is_copy_assignable_v<V>);
CPPATLAS_PREFLIGHT(has_release, "stage 7 (monotonic-arena): my::monotonic_buffer_resource needs `void release()`.",
                   M, requires(V& m) { m.release(); });
CPPATLAS_PREFLIGHT(has_upstream,
                   "stage 7 (monotonic-arena): my::monotonic_buffer_resource needs "
                   "`std::pmr::memory_resource* upstream_resource() const`.",
                   M,
                   requires(const V& m) {
                       { m.upstream_resource() } -> std::same_as<R*>;
                   });

}  // namespace preflight

CPPATLAS_STAGE_GATE(preflight::derives && preflight::ctors && preflight::not_copyable && preflight::has_release &&
                    preflight::has_upstream);

namespace {

bool inside(const void* p, std::size_t bytes, const void* buf, std::size_t size) {
    const auto* b = static_cast<const unsigned char*>(buf);
    const auto* q = static_cast<const unsigned char*>(p);
    return q >= b && q + bytes <= b + size;
}

}  // namespace

CPPATLAS_TEST("constructors record the upstream resource") {
    TrackingResource up("upstream");
    monotonic_buffer_resource a(&up);
    CHECK(a.upstream_resource() == &up);
    monotonic_buffer_resource b(1024, &up);
    CHECK(b.upstream_resource() == &up);
    alignas(16) std::array<unsigned char, 64> buf{};
    monotonic_buffer_resource c(buf.data(), buf.size(), &up);
    CHECK(c.upstream_resource() == &up);
    {
        DefaultResourceGuard guard(&up);
        monotonic_buffer_resource d;
        CHECK_MESSAGE(d.upstream_resource() == &up,
                      "the default constructor's upstream is std::pmr::get_default_resource()");
        monotonic_buffer_resource e(buf.data(), buf.size());
        CHECK(e.upstream_resource() == &up);
    }
    CHECK_MESSAGE(up.allocations() == 0, "constructing a monotonic_buffer_resource must not allocate yet");
}

CPPATLAS_TEST("the initial buffer is used first, without touching upstream") {
    TrackingResource up("upstream");
    alignas(64) std::array<unsigned char, 1024> buf{};
    monotonic_buffer_resource m(buf.data(), buf.size(), &up);
    for (int i = 0; i < 8; ++i) {
        void* p = m.allocate(64, 8);
        CHECK_MESSAGE(inside(p, 64, buf.data(), buf.size()),
                      "allocation " << i << " (64 bytes) did not come from the 1024-byte initial buffer");
    }
    CHECK_MESSAGE(up.allocations() == 0, "the initial buffer still had room, but upstream was asked "
                                             << up.allocations() << " time(s)");
}

CPPATLAS_TEST("when the buffer is full, the next block comes from upstream") {
    TrackingResource up("upstream");
    alignas(16) std::array<unsigned char, 128> buf{};
    monotonic_buffer_resource m(buf.data(), buf.size(), &up);
    void* a = m.allocate(100, 8);
    CHECK(inside(a, 100, buf.data(), buf.size()));
    void* b = m.allocate(100, 8);
    CHECK_FALSE(inside(b, 1, buf.data(), buf.size()));
    CHECK(up.allocations() == 1);
    CHECK(up.owns(b));
}

CPPATLAS_TEST("every alignment is honoured and no two blocks overlap") {
    TrackingResource up("upstream");
    alignas(8) std::array<unsigned char, 3000> buf{};
    monotonic_buffer_resource m(buf.data() + 1, buf.size() - 1, &up);  // deliberately misaligned buffer
    BlockMap map;
    const std::size_t sizes[] = {1, 3, 8, 13, 64, 100, 255, 1000};
    for (int round = 0; round < 6; ++round)
        for (std::size_t align = 1; align <= 256; align *= 2)
            for (std::size_t bytes : sizes) {
                void* p = m.allocate(bytes, align);
                if (!is_aligned(p, align)) {
                    VERIFY(expect::aligned(p, align,
                                           "allocate(" + std::to_string(bytes) + ", " + std::to_string(align) + ")",
                                           "round the bump pointer up to the alignment (std::align does this)"));
                    return;
                }
                if (!map.add(p, bytes)) return;  // reported automatically
            }
    CHECK(map.verify_all());
}

CPPATLAS_TEST("deallocate does nothing; memory is reclaimed only by release()") {
    TrackingResource up("upstream");
    monotonic_buffer_resource m(&up);
    void* a = m.allocate(32, 8);
    m.deallocate(a, 32, 8);
    void* b = m.allocate(32, 8);
    CHECK_MESSAGE(a != b, "a monotonic resource never reuses memory before release(): deallocate must do nothing");
    CHECK(up.deallocations() == 0);
}

CPPATLAS_TEST("upstream calls grow geometrically: O(log N) of them for N allocations") {
    TrackingResource up("upstream");
    monotonic_buffer_resource m(&up);
    for (int i = 0; i < 20000; ++i) (void)m.allocate(64, 8);
    CHECK_MESSAGE(up.allocations() <= 40,
                  "20000 allocations of 64 bytes took " << up.allocations()
                  << " upstream calls.\n-> each new upstream block should be larger than the last (for example "
                     "twice as large), so N allocations need only O(log N) upstream calls");
    CHECK(up.allocations() >= 1);
}

CPPATLAS_TEST("initial_size: the first upstream block holds at least that much") {
    TrackingResource up("upstream");
    monotonic_buffer_resource m(4096, &up);
    (void)m.allocate(8, 8);
    CHECK(up.allocations() == 1);
    CHECK_MESSAGE(up.largest_request() >= 4096,
                  "with initial_size 4096 the first upstream block was only " << up.largest_request() << " bytes");
    for (int i = 0; i < 40; ++i) (void)m.allocate(64, 8);  // 2560 bytes more: still the first block
    CHECK(up.allocations() == 1);
}

CPPATLAS_TEST("a request larger than any block so far still works") {
    TrackingResource up("upstream");
    monotonic_buffer_resource m(&up);
    (void)m.allocate(16, 8);
    void* big = m.allocate(1 << 20, 4096);
    VERIFY(expect::aligned(big, 4096, "allocate(1 MiB, 4096)"));
    std::memset(big, 0xAB, 1 << 20);
    void* after = m.allocate(16, 8);
    CHECK(after != nullptr);
}

CPPATLAS_TEST("release() returns every upstream block, with the same (bytes, alignment)") {
    TrackingResource up("upstream");
    monotonic_buffer_resource m(&up);
    for (int i = 0; i < 1000; ++i) (void)m.allocate(100, 16);
    (void)m.allocate(5000, 512);
    const long blocks = up.allocations();
    CHECK(blocks >= 2);
    m.release();
    CHECK_MESSAGE(up.live() == 0, "after release(), " << up.live() << " upstream block(s) were still allocated");
    CHECK(up.deallocations() == blocks);
    // The resource is usable again after release().
    void* p = m.allocate(64, 8);
    CHECK(up.owns(p));
}

CPPATLAS_TEST("the destructor releases everything") {
    TrackingResource up("upstream");
    {
        monotonic_buffer_resource m(&up);
        for (int i = 0; i < 300; ++i) (void)m.allocate(200, 8);
    }
    CHECK_MESSAGE(up.live() == 0, "the destructor must call release()");
    CHECK(up.allocations() == up.deallocations());
}

CPPATLAS_TEST("release() makes the initial buffer available again") {
    TrackingResource up("upstream");
    alignas(16) std::array<unsigned char, 256> buf{};
    monotonic_buffer_resource m(buf.data(), buf.size(), &up);
    for (int i = 0; i < 10; ++i) (void)m.allocate(64, 8);
    CHECK(up.allocations() >= 1);
    m.release();
    void* p = m.allocate(64, 8);
    CHECK_MESSAGE(inside(p, 64, buf.data(), buf.size()),
                  "after release() the next allocation must come from the initial buffer again");
}

CPPATLAS_TEST("a buffer over null_memory_resource(): bad_alloc when full, then release() and reuse") {
    alignas(16) std::array<unsigned char, 256> buf{};
    monotonic_buffer_resource m(buf.data(), buf.size(), my::null_memory_resource());
    int served = 0;
    try {
        for (; served < 100; ++served) (void)m.allocate(64, 8);
    } catch (const std::bad_alloc&) {
    }
    CHECK_MESSAGE(served >= 3, "a 256-byte buffer must hold at least three 64-byte blocks (served " << served << ")");
    CHECK_MESSAGE(served < 100, "the buffer cannot hold 100 blocks of 64 bytes: the upstream null resource must "
                                "have thrown std::bad_alloc");
    m.release();
    void* p = m.allocate(64, 8);
    CHECK(inside(p, 64, buf.data(), buf.size()));
}

CPPATLAS_TEST("is_equal is identity") {
    monotonic_buffer_resource a(my::null_memory_resource());
    monotonic_buffer_resource b(my::null_memory_resource());
    CHECK(a.is_equal(a));
    CHECK_FALSE(a.is_equal(b));
}

CPPATLAS_TEST("a list of strings on a stack arena: zero global allocations") {
    using S = std::basic_string<char, std::char_traits<char>, polymorphic_allocator<char>>;
    alignas(std::max_align_t) std::array<unsigned char, 16384> buf{};
    monotonic_buffer_resource arena(buf.data(), buf.size(), my::null_memory_resource());
    alloc_check::AllocWindow window;
    {
        forward_list<S, polymorphic_allocator<S>> l{polymorphic_allocator<S>(&arena)};
        for (int i = 0; i < 50; ++i) l.emplace_front("a string long enough to need its own buffer, please");
        CHECK(l.front().get_allocator().resource() == &arena);
    }
    VERIFY(expect::no_global_allocations(window, "a forward_list of pmr strings on a monotonic arena"));
}
