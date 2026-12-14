// tests/support/alloc_fixtures.hpp - harness allocators with a shared ledger.
//
// These are the allocators the TESTS plug into the learner's allocator_traits
// and forward_list (and into std containers, to prove the tests are fair).
//
//   MinimalAlloc<T>        only what the standard requires: value_type,
//                          allocate, deallocate, a converting constructor and
//                          ==. allocator_traits must supply every default.
//   TaggedAlloc<T, Tag>    like MinimalAlloc with a second template parameter:
//                          default rebinding must keep `Tag`.
//   ShortDiffAlloc<T>      declares only difference_type = short, so the
//                          default size_type must be unsigned short.
//   PartialAlloc<T>        declares size_type = unsigned short and no
//                          max_size(): the default max_size() is
//                          65535 / sizeof(T).
//   FullAlloc<T>           declares (and customises) everything: nested
//                          rebind (to RebindTarget<U> for U != T), a counting
//                          construct/destroy, max_size() == 42, the three
//                          propagation traits, is_always_equal == false and a
//                          select_on_container_copy_construction that marks
//                          its result.
//   LedgerAlloc<T, POCCA, POCMA, POCS>
//                          a stateful allocator with an id. Every allocate is
//                          recorded in the ledger (pointer, count, element
//                          size and type, allocator id); every deallocate is
//                          checked against it: unknown pointer, wrong count,
//                          wrong element type, or freed through an allocator
//                          with a different id. construct/destroy are counted.
//                          Allocators compare equal iff their ids are equal.
//   CountingAlloc<T>       = LedgerAlloc<T> (no propagation).
//   SelectAlloc<T>         a ledger allocator whose
//                          select_on_container_copy_construction() returns
//                          an allocator with id kSelectedId.
//   Over64                 an alignas(64) element type.
//
// The ledger lives in static storage and never allocates. It is cleared at the
// start of every CPPATLAS_TEST, and the wrapper reports ledger errors (and
// blocks still outstanding) at the end of the test automatically.
#pragma once

#include <cstddef>
#include <cstdint>
#include <cstdio>
#include <limits>
#include <memory>
#include <new>
#include <type_traits>
#include <typeinfo>

namespace cppatlas {

// ---------------------------------------------------------------- ledger
namespace ledger {

struct Entry {
    void* ptr = nullptr;
    std::size_t n = 0;
    std::size_t elem_size = 0;
    const std::type_info* type = nullptr;
    int id = 0;
    long serial = 0;  // 1-based allocation number since the last clear
};

struct Stats {
    long allocations = 0;
    long deallocations = 0;
    long constructs = 0;  // LedgerAlloc::construct calls
    long destroys = 0;    // LedgerAlloc::destroy calls
    long live = 0;        // allocations not deallocated yet
    long errors = 0;
};

namespace detail {
inline constexpr std::size_t kSlots = std::size_t{1} << 16;
inline void* const kTomb = reinterpret_cast<void*>(std::uintptr_t{1});

struct State {
    Stats stats;
    long serial = 0;
    char first_error[512] = {};
    std::size_t used = 0;
    bool overflow = false;
    Entry table[kSlots] = {};
};

inline State& state() noexcept {
    static State s;
    return s;
}

inline std::size_t hash(const void* p) noexcept {
    const auto v = static_cast<std::uint64_t>(reinterpret_cast<std::uintptr_t>(p));
    return static_cast<std::size_t>((v >> 4) * 0x9E3779B97F4A7C15ull) & (kSlots - 1);
}

inline const char* type_label(const std::type_info* t) noexcept { return t ? t->name() : "?"; }

template <class... Args>
void error(const char* fmt, Args... args) noexcept {
    State& s = state();
    if (s.stats.errors++ == 0) std::snprintf(s.first_error, sizeof s.first_error, fmt, args...);
}
}  // namespace detail

inline void clear() noexcept {
    detail::State& s = detail::state();
    if (s.used != 0)
        for (Entry& e : s.table) e = Entry{};
    s.used = 0;
    s.overflow = false;
    s.stats = Stats{};
    s.serial = 0;
    s.first_error[0] = '\0';
}

inline const Stats& stats() noexcept { return detail::state().stats; }
inline const char* first_error() noexcept { return detail::state().first_error; }

inline void record_alloc(void* p, std::size_t n, std::size_t elem_size, const std::type_info& type, int id) noexcept {
    detail::State& s = detail::state();
    ++s.stats.allocations;
    ++s.stats.live;
    ++s.serial;
    if (s.used >= detail::kSlots / 2) {
        s.overflow = true;
        return;
    }
    for (std::size_t i = detail::hash(p);; i = (i + 1) & (detail::kSlots - 1)) {
        Entry& e = s.table[i];
        if (e.ptr == nullptr || e.ptr == detail::kTomb) {
            if (e.ptr == nullptr) ++s.used;
            e = Entry{p, n, elem_size, &type, id, s.serial};
            return;
        }
    }
}

inline void record_dealloc(void* p, std::size_t n, std::size_t elem_size, const std::type_info& type, int id) noexcept {
    detail::State& s = detail::state();
    ++s.stats.deallocations;
    --s.stats.live;
    if (s.overflow) return;
    for (std::size_t i = detail::hash(p);; i = (i + 1) & (detail::kSlots - 1)) {
        Entry& e = s.table[i];
        if (e.ptr == nullptr) {
            detail::error("deallocate(%p, %zu) through allocator #%d: this pointer was never returned by a harness "
                          "allocator's allocate() (or it was already deallocated).\n-> deallocate each block exactly "
                          "once, with the pointer allocate() returned.",
                          p, n, id);
            return;
        }
        if (e.ptr != p) continue;
        if (e.id != id)
            detail::error("block #%ld (allocated by allocator #%d) was deallocated through allocator #%d, which "
                          "compares unequal to it.\n-> memory must be returned to an allocator that compares equal "
                          "to the one that allocated it. When allocators differ and do not propagate, a container "
                          "may not steal the other container's nodes: move (or copy) the elements one by one into "
                          "nodes from its own allocator.",
                          e.serial, e.id, id);
        else if (e.n != n)
            detail::error("block #%ld was allocated with allocate(%zu) but deallocated with deallocate(p, %zu).\n-> "
                          "deallocate(p, n) must receive the same n that allocate(n) received.",
                          e.serial, e.n, n);
        else if (*e.type != type || e.elem_size != elem_size)
            detail::error("block #%ld was allocated as %zu x %s (%zu bytes each) but deallocated as %zu x %s (%zu "
                          "bytes each).\n-> deallocate through an allocator rebound to the same type that allocated "
                          "the block.",
                          e.serial, e.n, detail::type_label(e.type), e.elem_size, n, detail::type_label(&type),
                          elem_size);
        e = Entry{detail::kTomb, 0, 0, nullptr, 0, 0};
        return;
    }
}

// Calls f(const Entry&) for every live recorded block.
template <class F>
void for_each_live(F f) {
    const detail::State& s = detail::state();
    for (const Entry& e : s.table)
        if (e.ptr != nullptr && e.ptr != detail::kTomb) f(e);
}

inline bool reliable() noexcept { return !detail::state().overflow; }

}  // namespace ledger

// ---------------------------------------------------------------- helpers
namespace detail {
template <class T>
T* raw_allocate(std::size_t n) {
    if (n > std::numeric_limits<std::size_t>::max() / sizeof(T)) throw std::bad_array_new_length();
    if constexpr (alignof(T) > __STDCPP_DEFAULT_NEW_ALIGNMENT__)
        return static_cast<T*>(::operator new(n * sizeof(T), std::align_val_t{alignof(T)}));
    else
        return static_cast<T*>(::operator new(n * sizeof(T)));
}
template <class T>
void raw_deallocate(T* p, std::size_t n) noexcept {
    if constexpr (alignof(T) > __STDCPP_DEFAULT_NEW_ALIGNMENT__)
        ::operator delete(p, n * sizeof(T), std::align_val_t{alignof(T)});
    else
        ::operator delete(p, n * sizeof(T));
}
}  // namespace detail

// ---------------------------------------------------------------- MinimalAlloc
template <class T>
struct MinimalAlloc {
    using value_type = T;
    MinimalAlloc() = default;
    template <class U>
    MinimalAlloc(const MinimalAlloc<U>&) noexcept {}
    T* allocate(std::size_t n) { return detail::raw_allocate<T>(n); }
    void deallocate(T* p, std::size_t n) noexcept { detail::raw_deallocate(p, n); }
    template <class U>
    friend bool operator==(const MinimalAlloc&, const MinimalAlloc<U>&) noexcept {
        return true;
    }
};

template <class T, class Tag>
struct TaggedAlloc {
    using value_type = T;
    TaggedAlloc() = default;
    template <class U>
    TaggedAlloc(const TaggedAlloc<U, Tag>&) noexcept {}
    T* allocate(std::size_t n) { return detail::raw_allocate<T>(n); }
    void deallocate(T* p, std::size_t n) noexcept { detail::raw_deallocate(p, n); }
    template <class U>
    friend bool operator==(const TaggedAlloc&, const TaggedAlloc<U, Tag>&) noexcept {
        return true;
    }
};
struct SomeTag {};

template <class T>
struct ShortDiffAlloc {
    using value_type = T;
    using difference_type = short;
    ShortDiffAlloc() = default;
    template <class U>
    ShortDiffAlloc(const ShortDiffAlloc<U>&) noexcept {}
    T* allocate(std::size_t n) { return detail::raw_allocate<T>(n); }
    void deallocate(T* p, std::size_t n) noexcept { detail::raw_deallocate(p, n); }
    template <class U>
    friend bool operator==(const ShortDiffAlloc&, const ShortDiffAlloc<U>&) noexcept {
        return true;
    }
};

template <class T>
struct PartialAlloc {
    using value_type = T;
    using size_type = unsigned short;
    PartialAlloc() = default;
    template <class U>
    PartialAlloc(const PartialAlloc<U>&) noexcept {}
    T* allocate(std::size_t n) { return detail::raw_allocate<T>(n); }
    void deallocate(T* p, std::size_t n) noexcept { detail::raw_deallocate(p, n); }
    template <class U>
    friend bool operator==(const PartialAlloc&, const PartialAlloc<U>&) noexcept {
        return true;
    }
};

// ---------------------------------------------------------------- FullAlloc
struct FullAllocCounters {
    long constructs = 0;
    long destroys = 0;
    long hinted_allocates = 0;
};
inline FullAllocCounters& full_alloc_counters() noexcept {
    static FullAllocCounters c;
    return c;
}

template <class T>
struct RebindTarget;

template <class T>
struct FullAlloc {
    using value_type = T;
    using pointer = T*;
    using const_pointer = const T*;
    using size_type = unsigned short;
    using difference_type = short;
    using propagate_on_container_copy_assignment = std::true_type;
    using propagate_on_container_move_assignment = std::true_type;
    using propagate_on_container_swap = std::true_type;
    using is_always_equal = std::false_type;
    // Rebinding to another type gives RebindTarget<U>, which the default
    // Alloc<U, Args...> rule would never produce. Rebinding to T itself must
    // give FullAlloc<T> back (an allocator requirement libstdc++ asserts).
    template <class U>
    struct rebind {
        using other = std::conditional_t<std::is_same_v<U, T>, FullAlloc<T>, RebindTarget<U>>;
    };

    int marker = 0;

    FullAlloc() = default;
    explicit FullAlloc(int m) noexcept : marker(m) {}
    template <class U>
    FullAlloc(const FullAlloc<U>& o) noexcept : marker(o.marker) {}

    T* allocate(size_type n) { return detail::raw_allocate<T>(n); }
    void deallocate(T* p, size_type n) noexcept { detail::raw_deallocate(p, n); }
    template <class U, class... Args>
    void construct(U* p, Args&&... args) {
        ++full_alloc_counters().constructs;
        ::new (static_cast<void*>(p)) U(std::forward<Args>(args)...);
    }
    template <class U>
    void destroy(U* p) {
        ++full_alloc_counters().destroys;
        p->~U();
    }
    size_type max_size() const noexcept { return 42; }
    FullAlloc select_on_container_copy_construction() const { return FullAlloc(marker + 1000); }
    template <class U>
    friend bool operator==(const FullAlloc& a, const FullAlloc<U>& b) noexcept {
        return a.marker == b.marker;
    }
};

template <class T>
struct RebindTarget {
    using value_type = T;
    RebindTarget() = default;
    template <class U>
    RebindTarget(const FullAlloc<U>&) noexcept {}
    T* allocate(std::size_t n) { return detail::raw_allocate<T>(n); }
    void deallocate(T* p, std::size_t n) noexcept { detail::raw_deallocate(p, n); }
    friend bool operator==(const RebindTarget&, const RebindTarget&) noexcept { return true; }
};

// ---------------------------------------------------------------- LedgerAlloc
inline constexpr int kSelectedId = 77;

template <class T, bool POCCA = false, bool POCMA = false, bool POCS = false, bool Select = false>
struct LedgerAlloc {
    using value_type = T;
    using propagate_on_container_copy_assignment = std::bool_constant<POCCA>;
    using propagate_on_container_move_assignment = std::bool_constant<POCMA>;
    using propagate_on_container_swap = std::bool_constant<POCS>;
    using is_always_equal = std::false_type;
    // Needed: the non-type parameters defeat the default Alloc<U, Args...> rebinding.
    template <class U>
    struct rebind {
        using other = LedgerAlloc<U, POCCA, POCMA, POCS, Select>;
    };

    int id = 1;

    LedgerAlloc() noexcept = default;
    explicit LedgerAlloc(int i) noexcept : id(i) {}
    template <class U>
    LedgerAlloc(const LedgerAlloc<U, POCCA, POCMA, POCS, Select>& o) noexcept : id(o.id) {}

    T* allocate(std::size_t n) {
        T* p = detail::raw_allocate<T>(n);
        ledger::record_alloc(p, n, sizeof(T), typeid(T), id);
        return p;
    }
    void deallocate(T* p, std::size_t n) noexcept {
        ledger::record_dealloc(p, n, sizeof(T), typeid(T), id);
        detail::raw_deallocate(p, n);
    }
    template <class U, class... Args>
    void construct(U* p, Args&&... args) {
        ::new (static_cast<void*>(p)) U(std::forward<Args>(args)...);
        ++ledger::detail::state().stats.constructs;  // counted only once the element exists
    }
    template <class U>
    void destroy(U* p) {
        ++ledger::detail::state().stats.destroys;
        p->~U();
    }
    LedgerAlloc select_on_container_copy_construction() const {
        if constexpr (Select)
            return LedgerAlloc(kSelectedId);
        else
            return *this;
    }
    template <class U>
    friend bool operator==(const LedgerAlloc& a, const LedgerAlloc<U, POCCA, POCMA, POCS, Select>& b) noexcept {
        return a.id == b.id;
    }
};

template <class T>
using CountingAlloc = LedgerAlloc<T>;
template <class T>
using SelectAlloc = LedgerAlloc<T, false, false, false, true>;

struct alignas(64) Over64 {
    int value = 0;
    unsigned char pad[60] = {};
};

}  // namespace cppatlas
