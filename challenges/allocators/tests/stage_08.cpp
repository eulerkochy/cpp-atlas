// Stage 8 - pool-resource
// Spec: https://cppatlas.com/build/allocators/pool-resource
//
// my::unsynchronized_pool_resource: size classes, each with a free list of
// fixed-size blocks carved from chunks taken from upstream. Freed blocks are
// reused; requests above options().largest_required_pool_block go straight
// upstream. Chunk sizes, class boundaries and growth are up to you: the tests
// check only counts and bounds.
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>

#include "support/harness.hpp"

using namespace cppatlas;

namespace preflight {

using P = my::unsynchronized_pool_resource;
using R = std::pmr::memory_resource;
using O = my::pool_options;

CPPATLAS_PREFLIGHT(options_fields,
                   "stage 8 (pool-resource): my::pool_options needs the members `std::size_t max_blocks_per_chunk` "
                   "and `std::size_t largest_required_pool_block`.",
                   O,
                   requires(V o) {
                       { o.max_blocks_per_chunk } -> std::convertible_to<std::size_t>;
                       { o.largest_required_pool_block } -> std::convertible_to<std::size_t>;
                   });
CPPATLAS_PREFLIGHT(derives,
                   "stage 8 (pool-resource): my::unsynchronized_pool_resource must derive publicly from "
                   "std::pmr::memory_resource and override do_allocate, do_deallocate and do_is_equal.",
                   P, std::derived_from<V, R> && !std::is_abstract_v<V>);
CPPATLAS_PREFLIGHT(ctors,
                   "stage 8 (pool-resource): my::unsynchronized_pool_resource needs the constructors (), "
                   "(std::pmr::memory_resource* upstream), (const pool_options&) and (const pool_options&, upstream).",
                   P,
                   std::is_default_constructible_v<V> && std::is_constructible_v<V, R*> &&
                       std::is_constructible_v<V, const O&> && std::is_constructible_v<V, const O&, R*>);
CPPATLAS_PREFLIGHT(not_copyable,
                   "stage 8 (pool-resource): my::unsynchronized_pool_resource must not be copyable "
                   "(`= delete` the copy constructor and copy assignment).",
                   P, !std::is_copy_constructible_v<V> && !std::is_copy_assignable_v<V>);
CPPATLAS_PREFLIGHT(has_release, "stage 8 (pool-resource): my::unsynchronized_pool_resource needs `void release()`.",
                   P, requires(V& p) { p.release(); });
CPPATLAS_PREFLIGHT(has_upstream,
                   "stage 8 (pool-resource): my::unsynchronized_pool_resource needs "
                   "`std::pmr::memory_resource* upstream_resource() const`.",
                   P,
                   requires(const V& p) {
                       { p.upstream_resource() } -> std::same_as<R*>;
                   });
CPPATLAS_PREFLIGHT(has_options,
                   "stage 8 (pool-resource): my::unsynchronized_pool_resource needs `pool_options options() const`.",
                   P,
                   requires(const V& p) {
                       { p.options() } -> std::same_as<O>;
                   });

}  // namespace preflight

CPPATLAS_STAGE_GATE(preflight::options_fields && preflight::derives && preflight::ctors &&
                    preflight::not_copyable && preflight::has_release && preflight::has_upstream &&
                    preflight::has_options);

CPPATLAS_TEST("constructors record the upstream; options() are usable") {
    TrackingResource up("upstream");
    unsynchronized_pool_resource a(&up);
    CHECK(a.upstream_resource() == &up);
    {
        DefaultResourceGuard guard(&up);
        unsynchronized_pool_resource b;
        CHECK_MESSAGE(b.upstream_resource() == &up,
                      "the default constructor's upstream is std::pmr::get_default_resource()");
    }
    const pool_options o = a.options();
    CHECK_MESSAGE(o.max_blocks_per_chunk > 0, "options() must report the value in use, not 0");
    CHECK_MESSAGE(o.largest_required_pool_block > 0, "options() must report the value in use, not 0");
    pool_options want;
    want.max_blocks_per_chunk = 32;
    want.largest_required_pool_block = 512;
    unsynchronized_pool_resource c(want, &up);
    CHECK_MESSAGE(c.options().largest_required_pool_block >= 512,
                  "asked for pools up to 512 bytes; options() says " << c.options().largest_required_pool_block
                  << ". The value may be rounded UP, never down.");
    CHECK(c.options().max_blocks_per_chunk > 0);
    CHECK(c.upstream_resource() == &up);
}

CPPATLAS_TEST("blocks are aligned and the requested size is usable") {
    TrackingResource up("upstream");
    unsynchronized_pool_resource pool(&up);
    BlockMap map;
    std::vector<std::pair<void*, std::size_t>> live;
    const std::size_t aligns[] = {1, 2, 4, 8, 16};
    for (std::size_t bytes : {1, 7, 8, 24, 48, 100, 128, 500}) {
        for (std::size_t align : aligns) {
            void* p = pool.allocate(bytes, align);
            if (!is_aligned(p, align)) {
                VERIFY(expect::aligned(p, align,
                                       "allocate(" + std::to_string(bytes) + ", " + std::to_string(align) + ")"));
                return;
            }
            if (!map.add(p, bytes)) return;
            live.emplace_back(p, bytes * 100 + align);
        }
    }
    void* p48 = pool.allocate(48, 16);
    VERIFY(expect::aligned(p48, 16, "allocate(48, 16)"));
    void* p64 = pool.allocate(64, 64);
    VERIFY(expect::aligned(p64, 64, "allocate(64, 64)"));
    CHECK(map.verify_all());
    pool.deallocate(p64, 64, 64);
    pool.deallocate(p48, 48, 16);
    for (auto [q, code] : live) {
        CHECK(map.remove(q));
        pool.deallocate(q, code / 100, code % 100);
    }
}

CPPATLAS_TEST("freed blocks are reused: a steady state makes no new upstream calls") {
    TrackingResource up("upstream");
    unsynchronized_pool_resource pool(&up);
    std::vector<void*> blocks(200);
    for (void*& p : blocks) p = pool.allocate(32, 8);
    for (void* p : blocks) pool.deallocate(p, 32, 8);
    const long warm = up.allocations();
    for (int round = 0; round < 50; ++round) {
        for (void*& p : blocks) p = pool.allocate(32, 8);
        for (void* p : blocks) pool.deallocate(p, 32, 8);
    }
    CHECK_MESSAGE(up.allocations() == warm,
                  "after the first round, 50 more rounds of the same 200 allocations made "
                  << up.allocations() - warm
                  << " new upstream calls.\n-> deallocate must push the block onto its size class's free list, and "
                     "allocate must pop from that list before asking upstream for more");
}

CPPATLAS_TEST("10000 small allocations need far fewer than 10000 upstream calls") {
    TrackingResource up("upstream");
    unsynchronized_pool_resource pool(&up);
    std::vector<void*> blocks(10000);
    for (void*& p : blocks) p = pool.allocate(16, 8);
    CHECK_MESSAGE(up.allocations() <= 200,
                  "10000 allocations of 16 bytes made " << up.allocations()
                  << " upstream calls.\n-> carve many blocks from each chunk you take upstream, and let chunks "
                     "grow (up to max_blocks_per_chunk blocks)");
    for (void* p : blocks) pool.deallocate(p, 16, 8);
}

CPPATLAS_TEST("requests above largest_required_pool_block go straight upstream") {
    TrackingResource up("upstream");
    pool_options o;
    o.largest_required_pool_block = 256;
    unsynchronized_pool_resource pool(o, &up);
    const std::size_t big = pool.options().largest_required_pool_block * 4;
    const std::size_t largest_before = up.largest_request();
    void* p = pool.allocate(big, 16);
    const bool went_upstream = largest_before < big && up.largest_request() >= big;
    CHECK_MESSAGE(went_upstream,
                  "a request of " << big << " bytes (above largest_required_pool_block) must be passed to upstream "
                                    "as one request of at least that size");
    VERIFY(expect::aligned(p, 16, "an oversized allocation"));
    std::memset(p, 0x5A, big);
    const std::size_t bytes_before = up.live_bytes();
    pool.deallocate(p, big, 16);
    const std::size_t returned = bytes_before - up.live_bytes();
    CHECK_MESSAGE(returned >= big,
                  "deallocating an oversized block must give it straight back to upstream");
}

CPPATLAS_TEST("release() and the destructor give every chunk back upstream") {
    TrackingResource up("upstream");
    {
        unsynchronized_pool_resource pool(&up);
        for (std::size_t bytes = 8; bytes <= 2048; bytes *= 2)
            for (int i = 0; i < 100; ++i) (void)pool.allocate(bytes, 8);
        (void)pool.allocate(1 << 20, 64);
        CHECK(up.live() > 0);
        pool.release();
        CHECK_MESSAGE(up.live() == 0, "after release(), " << up.live() << " upstream block(s) were still allocated");
        for (int i = 0; i < 100; ++i) (void)pool.allocate(40, 8);  // usable again
        (void)pool.allocate(1 << 20, 64);
    }
    CHECK_MESSAGE(up.live() == 0, "the destructor must call release()");
    CHECK(up.allocations() == up.deallocations());
}

CPPATLAS_TEST("is_equal is identity") {
    TrackingResource up("upstream");
    unsynchronized_pool_resource a(&up);
    unsynchronized_pool_resource b(&up);
    CHECK(a.is_equal(a));
    CHECK_FALSE(a.is_equal(b));
}

CPPATLAS_TEST("stress: 20000 random allocate/deallocate calls, no overlap, contents preserved") {
    TrackingResource up("upstream");
    unsynchronized_pool_resource pool(&up);
    BlockMap map;
    struct Live {
        void* p;
        std::size_t bytes;
        std::size_t align;
    };
    std::vector<Live> live;
    // splitmix64: a fixed, seeded sequence, the same on every platform.
    std::uint64_t state = 20261201;
    auto rng = [&state] {
        std::uint64_t z = (state += 0x9E3779B97F4A7C15ull);
        z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ull;
        z = (z ^ (z >> 27)) * 0x94D049BB133111EBull;
        return z ^ (z >> 31);
    };
    const std::size_t aligns[] = {1, 2, 4, 8, 16};
    for (int step = 0; step < 20000; ++step) {
        const bool alloc = live.empty() || rng() % 100 < 55;
        if (alloc) {
            std::size_t bytes = 1 + rng() % 300;
            if (rng() % 50 == 0) bytes = 1000 + rng() % 9000;  // sometimes past the pools
            const std::size_t align = aligns[rng() % 5];
            void* p = pool.allocate(bytes, align);
            if (!is_aligned(p, align)) {
                VERIFY(expect::aligned(p, align, "a stress allocation"));
                return;
            }
            if (!map.add(p, bytes)) return;  // overlap: reported automatically
            live.push_back({p, bytes, align});
        } else {
            const std::size_t i = rng() % live.size();
            const Live b = live[i];
            live[i] = live.back();
            live.pop_back();
            if (!map.remove(b.p)) return;  // corruption: reported automatically
            pool.deallocate(b.p, b.bytes, b.align);
        }
    }
    CHECK(map.verify_all());
    for (const Live& b : live) {
        map.remove(b.p);
        pool.deallocate(b.p, b.bytes, b.align);
    }
}

CPPATLAS_TEST("capstone: pool over arena over a buffer over null, a list of strings, zero global allocations") {
    using S = std::basic_string<char, std::char_traits<char>, polymorphic_allocator<char>>;
    constexpr std::size_t kBuf = 1 << 20;
    void* buf = std::malloc(kBuf);  // not a global operator new allocation
    REQUIRE(buf != nullptr);
    {
        monotonic_buffer_resource arena(buf, kBuf, my::null_memory_resource());
        unsynchronized_pool_resource pool(&arena);
        alloc_check::AllocWindow window;
        {
            forward_list<S, polymorphic_allocator<S>> l{polymorphic_allocator<S>(&pool)};
            for (int round = 0; round < 20; ++round) {
                for (int i = 0; i < 100; ++i) l.emplace_front(40 + i % 60, static_cast<char>('a' + i % 26));
                for (int i = 0; i < 90; ++i) l.pop_front();
            }
            REQUIRE_FALSE(l.empty());
            CHECK(l.front().get_allocator().resource() == &pool);
            auto copy = forward_list<S, polymorphic_allocator<S>>(l, polymorphic_allocator<S>(&pool));
            CHECK(copy.front() == l.front());
        }
        VERIFY(expect::no_global_allocations(window, "the capstone (pool -> arena -> buffer -> null)",
                                             "every byte must come from the resource chain"));
    }
    std::free(buf);
}
