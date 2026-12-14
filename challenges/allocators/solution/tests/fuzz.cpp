// solution/tests/fuzz.cpp - random-traffic fuzzer for the reference solution.
//
// Build (from challenges/allocators), e.g.:
//   g++-16 -std=c++23 -Wall -Wextra -g -fsanitize=address,undefined
//          -I solution/include solution/tests/fuzz.cpp -o fuzz
//   ./fuzz [sequences] [steps-per-sequence] [seed]
//
// Part 1 (lists): random operation sequences on pairs of my::forward_list,
// mirrored on std::forward_list; the contents must agree after every step.
// Lists use either my::allocator or my::polymorphic_allocator over distinct
// pool resources, so assignments and swaps cross unequal allocators.
//
// Part 2 (resources): random allocate/deallocate traffic of mixed sizes and
// alignments on an unsynchronized_pool_resource over a monotonic_buffer_resource
// over a checking upstream. Every live block is filled with a pattern and
// checked before it is freed; no two live blocks may overlap; the upstream
// checks each (pointer, bytes, alignment) triple and must end balanced.
//
// Exit status: 0 if no failure was seen, 1 otherwise. ASan/UBSan catch the rest.
#include <my/allocator.hpp>
#include <my/allocator_traits.hpp>
#include <my/forward_list.hpp>
#include <my/memory_resource.hpp>

#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <forward_list>
#include <iterator>
#include <map>
#include <memory_resource>
#include <new>
#include <string>
#include <vector>

namespace {

long g_failures = 0;
long g_steps = 0;

void fail(const char* what, int seq, int step) {
    if (++g_failures <= 20) std::fprintf(stderr, "FAIL seq=%d step=%d: %s\n", seq, step, what);
}

// splitmix64: no <random>, so the fuzzer builds everywhere.
struct Rng {
    std::uint64_t s;
    std::uint64_t operator()() {
        std::uint64_t z = (s += 0x9E3779B97F4A7C15ull);
        z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ull;
        z = (z ^ (z >> 27)) * 0x94D049BB133111EBull;
        return z ^ (z >> 31);
    }
    std::size_t below(std::size_t n) { return static_cast<std::size_t>((*this)() % n); }
};

// An upstream that checks every deallocate against what it handed out.
class CheckingUpstream : public std::pmr::memory_resource {
public:
    ~CheckingUpstream() override {
        if (!live_.empty()) std::fprintf(stderr, "FAIL: upstream destroyed with %zu live block(s)\n", live_.size());
        for (auto& [p, b] : live_) ::operator delete(p, std::align_val_t{b.second});
        if (!live_.empty()) ++g_failures;
    }
    std::size_t live() const { return live_.size(); }
    long allocations = 0;

private:
    void* do_allocate(std::size_t bytes, std::size_t align) override {
        void* p = ::operator new(bytes ? bytes : 1, std::align_val_t{align});
        live_[p] = {bytes, align};
        ++allocations;
        return p;
    }
    void do_deallocate(void* p, std::size_t bytes, std::size_t align) override {
        auto it = live_.find(p);
        if (it == live_.end() || it->second.first != bytes || it->second.second != align) {
            ++g_failures;
            std::fprintf(stderr, "FAIL: upstream deallocate(%p, %zu, %zu) does not match an allocation\n", p, bytes,
                         align);
            return;
        }
        live_.erase(it);
        ::operator delete(p, std::align_val_t{align});
    }
    bool do_is_equal(const std::pmr::memory_resource& o) const noexcept override { return this == &o; }

    std::map<void*, std::pair<std::size_t, std::size_t>> live_;
};

// ---------------------------------------------------------------- part 1: lists
std::string value(Rng& rng) {
    // Short and long strings, so both SSO and heap buffers show up.
    return std::string(rng.below(3) == 0 ? 30 + rng.below(40) : rng.below(8), static_cast<char>('a' + rng.below(26)));
}

template <class L>
std::vector<std::string> contents(const L& l) {
    std::vector<std::string> out;
    for (auto it = l.begin(); it != l.end() && out.size() < 100000; ++it) out.push_back(*it);
    return out;
}

template <class Mine, class MakeAlloc>
void run_lists(const char* name, Rng rng, int sequences, int steps, MakeAlloc make) {
    long before = g_failures;
    for (int seq = 0; seq < sequences; ++seq) {
        Mine a(make(0));
        Mine b(make(1));
        std::forward_list<std::string> ra;
        std::forward_list<std::string> rb;
        for (int step = 0; step < steps; ++step) {
            ++g_steps;
            const bool on_a = rng.below(2) == 0;
            Mine& m = on_a ? a : b;
            std::forward_list<std::string>& r = on_a ? ra : rb;
            switch (rng.below(12)) {
            case 0:
            case 1:
            case 2: {
                std::string v = value(rng);
                m.push_front(v);
                r.push_front(v);
                break;
            }
            case 3:
            case 4: {
                const std::size_t n = rng.below(60);
                const char c = static_cast<char>('A' + rng.below(26));
                m.emplace_front(n, c);
                r.emplace_front(n, c);
                break;
            }
            case 5:
                if (!r.empty()) {
                    m.pop_front();
                    r.pop_front();
                }
                break;
            case 6:
                if (rng.below(5) == 0) {
                    m.clear();
                    r.clear();
                }
                break;
            case 7:
                a = b;
                ra = rb;
                break;
            case 8:
                b = std::move(a);
                rb = std::move(ra);
                a.clear();  // a moved-from list is valid but unspecified
                ra.clear();
                break;
            case 9:
                a.swap(b);
                ra.swap(rb);
                break;
            case 10: {
                Mine c(m);
                m = std::move(c);
                break;
            }
            case 11: {
                Mine c(std::move(m), make(2));
                m = c;
                break;
            }
            }
            if (contents(a) != std::vector<std::string>(ra.begin(), ra.end()) ||
                contents(b) != std::vector<std::string>(rb.begin(), rb.end())) {
                fail(name, seq, step);
                break;
            }
        }
    }
    std::printf("lists %-28s %s\n", name, g_failures == before ? "ok" : "FAILED");
}

// ---------------------------------------------------------------- part 2: resources
struct Block {
    unsigned char* p;
    std::size_t bytes;
    std::size_t align;
    unsigned char pattern;
};

bool intact(const Block& b) {
    for (std::size_t i = 0; i < b.bytes; ++i)
        if (b.p[i] != b.pattern) return false;
    return true;
}

void run_resources(Rng rng, int sequences, int steps) {
    long before = g_failures;
    for (int seq = 0; seq < sequences; ++seq) {
        CheckingUpstream up;
        {
            my::monotonic_buffer_resource arena(&up);
            my::pool_options opts;
            opts.largest_required_pool_block = std::size_t{1} << (6 + rng.below(6));
            opts.max_blocks_per_chunk = 1 + rng.below(200);
            my::unsynchronized_pool_resource pool(opts, rng.below(2) ? static_cast<std::pmr::memory_resource*>(&arena)
                                                                     : &up);
            std::map<std::uintptr_t, Block> live;
            for (int step = 0; step < steps; ++step) {
                ++g_steps;
                if (live.empty() || rng.below(100) < 55) {
                    std::size_t bytes = 1 + rng.below(rng.below(10) == 0 ? 5000 : 300);
                    const std::size_t align = std::size_t{1} << rng.below(rng.below(10) == 0 ? 8 : 5);
                    auto* p = static_cast<unsigned char*>(pool.allocate(bytes, align));
                    const auto s = reinterpret_cast<std::uintptr_t>(p);
                    if (s % align != 0) {
                        fail("misaligned block", seq, step);
                        return;
                    }
                    auto next = live.lower_bound(s);
                    if ((next != live.end() && next->first < s + bytes) ||
                        (next != live.begin() && std::prev(next)->first + std::prev(next)->second.bytes > s)) {
                        fail("overlapping blocks", seq, step);
                        return;
                    }
                    const auto pattern = static_cast<unsigned char>(1 + rng.below(254));
                    std::memset(p, pattern, bytes);
                    live[s] = Block{p, bytes, align, pattern};
                } else {
                    auto it = live.begin();
                    std::advance(it, static_cast<long>(rng.below(live.size())));
                    if (!intact(it->second)) {
                        fail("block contents changed while live", seq, step);
                        return;
                    }
                    pool.deallocate(it->second.p, it->second.bytes, it->second.align);
                    live.erase(it);
                }
                if (rng.below(2000) == 0) {
                    pool.release();
                    live.clear();
                }
            }
            for (auto& [s, b] : live) {
                if (!intact(b)) fail("block contents changed while live", seq, steps);
                pool.deallocate(b.p, b.bytes, b.align);
            }
        }
        if (up.live() != 0) fail("upstream blocks still live after the resources were destroyed", seq, steps);
    }
    std::printf("resources pool/monotonic           %s\n", g_failures == before ? "ok" : "FAILED");
}

}  // namespace

int main(int argc, char** argv) {
    const int sequences = argc > 1 ? std::atoi(argv[1]) : 200;
    const int steps = argc > 2 ? std::atoi(argv[2]) : 300;
    const std::uint64_t seed = argc > 3 ? std::strtoull(argv[3], nullptr, 10) : 12345u;

    run_lists<my::forward_list<std::string, my::allocator<std::string>>>(
        "my::allocator", Rng{seed}, sequences, steps, [](int) { return my::allocator<std::string>(); });

    // Three pools, so lists end up with unequal allocators.
    CheckingUpstream up;
    {
        my::unsynchronized_pool_resource pools[3] = {my::unsynchronized_pool_resource(&up),
                                                     my::unsynchronized_pool_resource(&up),
                                                     my::unsynchronized_pool_resource(&up)};
        using PA = my::polymorphic_allocator<std::string>;
        run_lists<my::forward_list<std::string, PA>>("polymorphic_allocator", Rng{seed + 1}, sequences, steps,
                                                     [&](int i) { return PA(&pools[i]); });
    }
    if (up.live() != 0) fail("pool upstream blocks still live", -1, -1);

    run_resources(Rng{seed + 2}, sequences / 4 + 1, steps * 10);

    std::printf("steps=%ld failures=%ld\n", g_steps, g_failures);
    return g_failures == 0 ? 0 : 1;
}
