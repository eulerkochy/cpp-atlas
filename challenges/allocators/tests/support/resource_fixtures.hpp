// tests/support/resource_fixtures.hpp - memory resources and checkers for the tests.
//
//   TrackingResource       a std::pmr::memory_resource that hands out blocks
//                          from std::malloc-family memory (so it never shows
//                          up as a global operator new), records every
//                          (pointer, bytes, alignment) triple, and checks each
//                          deallocate against it. Optional limit: after
//                          `limit` successful allocations it throws
//                          std::bad_alloc. A block still outstanding when the
//                          resource is destroyed is reported (and freed).
//   BlockMap               remembers live blocks handed out by the code under
//                          test, checks that a new block overlaps none of
//                          them, fills it with a per-block byte pattern, and
//                          verifies the pattern is intact when the block is
//                          removed (or in verify_all()). Catches two
//                          allocations that share memory.
//   DefaultResourceGuard   RAII std::pmr::set_default_resource.
//   MallocAlloc<T>         a std::malloc allocator for harness bookkeeping.
//
// Errors found by these fixtures are collected in cppatlas::fixture_errors
// and reported automatically when the CPPATLAS_TEST ends.
#pragma once

#include <cstddef>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <functional>
#include <iterator>
#include <map>
#include <memory_resource>
#include <new>
#include <string>
#include <utility>

namespace cppatlas {

// ---------------------------------------------------------------- error sink
namespace fixture_errors {
struct State {
    long count = 0;
    char first[512] = {};
};
inline State& state() noexcept {
    static State s;
    return s;
}
inline void clear() noexcept {
    state().count = 0;
    state().first[0] = '\0';
}
template <class... Args>
void report(const char* fmt, Args... args) noexcept {
    State& s = state();
    if (s.count++ == 0) std::snprintf(s.first, sizeof s.first, fmt, args...);
}
inline long count() noexcept { return state().count; }
inline const char* first() noexcept { return state().first; }
}  // namespace fixture_errors

// ---------------------------------------------------------------- MallocAlloc
template <class T>
struct MallocAlloc {
    using value_type = T;
    MallocAlloc() = default;
    template <class U>
    MallocAlloc(const MallocAlloc<U>&) noexcept {}
    T* allocate(std::size_t n) {
        void* p = std::malloc(n == 0 ? 1 : n * sizeof(T));
        if (!p) throw std::bad_alloc();
        return static_cast<T*>(p);
    }
    void deallocate(T* p, std::size_t) noexcept { std::free(p); }
    template <class U>
    friend bool operator==(const MallocAlloc&, const MallocAlloc<U>&) noexcept {
        return true;
    }
};

inline bool is_aligned(const void* p, std::size_t a) noexcept {
    return a == 0 || reinterpret_cast<std::uintptr_t>(p) % a == 0;
}

// ---------------------------------------------------------------- TrackingResource
class TrackingResource : public std::pmr::memory_resource {
public:
    struct Block {
        void* ptr;
        std::size_t bytes;
        std::size_t align;
        long serial;
    };

    explicit TrackingResource(const char* name = "TrackingResource", long limit = -1) noexcept
        : name_(name), limit_(limit) {}
    TrackingResource(const TrackingResource&) = delete;
    TrackingResource& operator=(const TrackingResource&) = delete;
    ~TrackingResource() override {
        if (!blocks_.empty()) {
            const Block& b = blocks_.begin()->second;
            fixture_errors::report(
                "%s was destroyed with %zu block(s) never deallocated (first: block #%ld, %zu bytes, alignment "
                "%zu).\n-> every block a memory resource takes from its upstream must be returned to it: in "
                "release(), in the destructor, and when a container frees its nodes.",
                name_, blocks_.size(), b.serial, b.bytes, b.align);
            for (auto& [p, blk] : blocks_) std::free(blk.ptr);
        }
    }

    long allocations() const noexcept { return allocations_; }
    long deallocations() const noexcept { return deallocations_; }
    long live() const noexcept { return static_cast<long>(blocks_.size()); }
    std::size_t live_bytes() const noexcept { return live_bytes_; }
    std::size_t largest_request() const noexcept { return largest_; }
    const Block& last() const noexcept { return last_; }
    bool owns(const void* p) const {
        auto it = blocks_.upper_bound(reinterpret_cast<std::uintptr_t>(p));
        if (it == blocks_.begin()) return false;
        --it;
        const auto start = it->first;
        const auto q = reinterpret_cast<std::uintptr_t>(p);
        return q >= start && q < start + (it->second.bytes ? it->second.bytes : 1);
    }
    void set_limit(long limit) noexcept { limit_ = limit; }
    const char* name() const noexcept { return name_; }

    template <class F>
    void for_each_live(F f) const {
        for (const auto& [p, b] : blocks_) f(b);
    }

protected:
    void* do_allocate(std::size_t bytes, std::size_t align) override {
        if (limit_ >= 0 && allocations_ >= limit_) throw std::bad_alloc();
        if (align == 0 || (align & (align - 1)) != 0) {
            fixture_errors::report("%s: allocate(%zu, %zu) with an alignment that is not a power of two.", name_,
                                   bytes, align);
            align = alignof(std::max_align_t);
        }
        void* p = nullptr;
        const std::size_t a = align < sizeof(void*) ? sizeof(void*) : align;
        if (::posix_memalign(&p, a, bytes ? bytes : 1) != 0 || p == nullptr) throw std::bad_alloc();
        ++allocations_;
        live_bytes_ += bytes;
        if (bytes > largest_) largest_ = bytes;
        last_ = Block{p, bytes, align, allocations_};
        blocks_.emplace(reinterpret_cast<std::uintptr_t>(p), last_);
        return p;
    }
    void do_deallocate(void* p, std::size_t bytes, std::size_t align) override {
        ++deallocations_;
        auto it = blocks_.find(reinterpret_cast<std::uintptr_t>(p));
        if (it == blocks_.end()) {
            fixture_errors::report(
                "%s: deallocate(%p, %zu, %zu) for a pointer this resource never handed out (or already took "
                "back).\n-> return each upstream block exactly once, to the resource it came from.",
                name_, p, bytes, align);
            return;
        }
        const Block b = it->second;
        if (b.bytes != bytes || b.align != align)
            fixture_errors::report(
                "%s: block #%ld was allocated as (%zu bytes, alignment %zu) but deallocated as (%zu bytes, "
                "alignment %zu).\n-> deallocate(p, bytes, alignment) must receive exactly the bytes and alignment "
                "that allocate() received. Remember the size of each upstream block (and its alignment).",
                name_, b.serial, b.bytes, b.align, bytes, align);
        live_bytes_ -= b.bytes;
        blocks_.erase(it);
        std::free(p);
    }
    bool do_is_equal(const std::pmr::memory_resource& other) const noexcept override { return this == &other; }

private:
    using Map = std::map<std::uintptr_t, Block, std::less<>, MallocAlloc<std::pair<const std::uintptr_t, Block>>>;
    const char* name_;
    long limit_;
    long allocations_ = 0;
    long deallocations_ = 0;
    std::size_t live_bytes_ = 0;
    std::size_t largest_ = 0;
    Block last_{};
    Map blocks_;
};

// ---------------------------------------------------------------- BlockMap
class BlockMap {
public:
    BlockMap() = default;
    BlockMap(const BlockMap&) = delete;
    BlockMap& operator=(const BlockMap&) = delete;

    // Records [p, p + bytes), checks it overlaps no live block, and fills it.
    // Returns false (and reports) on overlap or a null pointer.
    bool add(void* p, std::size_t bytes) {
        ++serial_;
        if (p == nullptr) {
            fixture_errors::report("allocation #%ld of %zu bytes returned a null pointer.", serial_, bytes);
            return false;
        }
        if (bytes == 0) return true;
        const auto s = reinterpret_cast<std::uintptr_t>(p);
        const auto e = s + bytes;
        auto next = blocks_.lower_bound(s);
        if (next != blocks_.end() && next->first < e) return overlap(next->second, s, bytes);
        if (next != blocks_.begin()) {
            auto prev = std::prev(next);
            if (prev->first + prev->second.bytes > s) return overlap(prev->second, s, bytes);
        }
        const unsigned char pattern = static_cast<unsigned char>(0x11 + (serial_ * 37) % 0xDD);
        std::memset(p, pattern, bytes);
        blocks_.emplace(s, Entry{bytes, pattern, serial_});
        return true;
    }

    // Verifies the block's pattern and forgets it. Call it BEFORE deallocating.
    bool remove(void* p) {
        auto it = blocks_.find(reinterpret_cast<std::uintptr_t>(p));
        if (it == blocks_.end()) return true;  // zero-sized or never added
        const bool ok = intact(it->first, it->second);
        blocks_.erase(it);
        return ok;
    }

    bool verify_all() const {
        for (const auto& [s, e] : blocks_)
            if (!intact(s, e)) return false;
        return true;
    }

    std::size_t size() const noexcept { return blocks_.size(); }
    void clear() noexcept { blocks_.clear(); }

private:
    struct Entry {
        std::size_t bytes;
        unsigned char pattern;
        long serial;
    };

    bool overlap(const Entry& old, std::uintptr_t s, std::size_t bytes) {
        fixture_errors::report(
            "allocation #%ld returned %p (%zu bytes), which overlaps allocation #%ld (%zu bytes) that is still "
            "in use.\n-> two live blocks share memory: check the bump/free-list arithmetic (alignment padding, "
            "block sizes, size classes) so a block is never handed out twice.",
            serial_, reinterpret_cast<void*>(s), bytes, old.serial, old.bytes);
        return false;
    }
    bool intact(std::uintptr_t s, const Entry& e) const {
        const auto* b = reinterpret_cast<const unsigned char*>(s);
        for (std::size_t i = 0; i < e.bytes; ++i)
            if (b[i] != e.pattern) {
                fixture_errors::report(
                    "the contents of allocation #%ld (%zu bytes at %p) changed at byte %zu while it was still in "
                    "use.\n-> the resource wrote into a live block, or handed part of it out again (bookkeeping "
                    "stored inside a block that was not free, or a free list that links a live block).",
                    e.serial, e.bytes, reinterpret_cast<const void*>(s), i);
                return false;
            }
        return true;
    }

    using Map = std::map<std::uintptr_t, Entry, std::less<>, MallocAlloc<std::pair<const std::uintptr_t, Entry>>>;
    Map blocks_;
    long serial_ = 0;
};

// ---------------------------------------------------------------- DefaultResourceGuard
class DefaultResourceGuard {
public:
    explicit DefaultResourceGuard(std::pmr::memory_resource* r) noexcept : old_(std::pmr::set_default_resource(r)) {}
    ~DefaultResourceGuard() { std::pmr::set_default_resource(old_); }
    DefaultResourceGuard(const DefaultResourceGuard&) = delete;
    DefaultResourceGuard& operator=(const DefaultResourceGuard&) = delete;

private:
    std::pmr::memory_resource* old_;
};

}  // namespace cppatlas
