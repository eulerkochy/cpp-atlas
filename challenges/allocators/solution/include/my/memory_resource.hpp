// my/memory_resource.hpp - reference solution, stages 6-8.
#pragma once

#include <bit>
#include <cstddef>
#include <cstdint>
#include <limits>
#include <memory>
#include <memory_resource>
#include <new>
#include <utility>

namespace my {

// ================================================================ stage 6

namespace mr_detail {

class new_delete_res final : public std::pmr::memory_resource {
    void* do_allocate(std::size_t bytes, std::size_t align) override {
        if (align > __STDCPP_DEFAULT_NEW_ALIGNMENT__) return ::operator new(bytes, std::align_val_t{align});
        return ::operator new(bytes);
    }
    void do_deallocate(void* p, std::size_t bytes, std::size_t align) override {
        if (align > __STDCPP_DEFAULT_NEW_ALIGNMENT__)
            ::operator delete(p, bytes, std::align_val_t{align});
        else
            ::operator delete(p, bytes);
    }
    bool do_is_equal(const std::pmr::memory_resource& other) const noexcept override { return this == &other; }
};

class null_res final : public std::pmr::memory_resource {
    void* do_allocate(std::size_t, std::size_t) override { throw std::bad_alloc(); }
    void do_deallocate(void*, std::size_t, std::size_t) override {}
    bool do_is_equal(const std::pmr::memory_resource& other) const noexcept override { return this == &other; }
};

}  // namespace mr_detail

inline std::pmr::memory_resource* new_delete_resource() noexcept {
    static mr_detail::new_delete_res r;
    return &r;
}

inline std::pmr::memory_resource* null_memory_resource() noexcept {
    static mr_detail::null_res r;
    return &r;
}

template <class T = std::byte>
class polymorphic_allocator {
public:
    using value_type = T;

    polymorphic_allocator() noexcept : r_(std::pmr::get_default_resource()) {}
    polymorphic_allocator(std::pmr::memory_resource* r) noexcept : r_(r) {}  // NOLINT: implicit on purpose
    polymorphic_allocator(const polymorphic_allocator&) = default;
    template <class U>
    polymorphic_allocator(const polymorphic_allocator<U>& other) noexcept : r_(other.resource()) {}
    polymorphic_allocator& operator=(const polymorphic_allocator&) = delete;

    [[nodiscard]] T* allocate(std::size_t n) {
        if (n > std::numeric_limits<std::size_t>::max() / sizeof(T)) throw std::bad_array_new_length();
        return static_cast<T*>(r_->allocate(n * sizeof(T), alignof(T)));
    }
    void deallocate(T* p, std::size_t n) noexcept { r_->deallocate(p, n * sizeof(T), alignof(T)); }

    // Uses-allocator construction: an element that takes an allocator (a
    // string, a pair of strings, a container) gets this resource too.
    template <class U, class... Args>
    void construct(U* p, Args&&... args) {
        std::uninitialized_construct_using_allocator(p, *this, std::forward<Args>(args)...);
    }

    polymorphic_allocator select_on_container_copy_construction() const noexcept { return polymorphic_allocator(); }

    std::pmr::memory_resource* resource() const noexcept { return r_; }

private:
    std::pmr::memory_resource* r_;
};

template <class T, class U>
bool operator==(const polymorphic_allocator<T>& a, const polymorphic_allocator<U>& b) noexcept {
    return *a.resource() == *b.resource();
}

// ================================================================ stage 7

class monotonic_buffer_resource : public std::pmr::memory_resource {
public:
    monotonic_buffer_resource() : monotonic_buffer_resource(std::pmr::get_default_resource()) {}
    explicit monotonic_buffer_resource(std::pmr::memory_resource* upstream) : upstream_(upstream) {}
    explicit monotonic_buffer_resource(std::size_t initial_size)
        : monotonic_buffer_resource(initial_size, std::pmr::get_default_resource()) {}
    monotonic_buffer_resource(std::size_t initial_size, std::pmr::memory_resource* upstream)
        : upstream_(upstream), next_size_(initial_size < kMinBlock ? kMinBlock : initial_size),
          first_size_(next_size_) {}
    monotonic_buffer_resource(void* buffer, std::size_t size)
        : monotonic_buffer_resource(buffer, size, std::pmr::get_default_resource()) {}
    monotonic_buffer_resource(void* buffer, std::size_t size, std::pmr::memory_resource* upstream)
        : upstream_(upstream), initial_(static_cast<char*>(buffer)), initial_size_(size),
          cur_(static_cast<char*>(buffer)), space_(size), next_size_(grow(size)), first_size_(next_size_) {}

    monotonic_buffer_resource(const monotonic_buffer_resource&) = delete;
    monotonic_buffer_resource& operator=(const monotonic_buffer_resource&) = delete;

    ~monotonic_buffer_resource() override { release(); }

    void release() noexcept {
        while (blocks_ != nullptr) {
            header* h = blocks_;
            blocks_ = h->prev;
            upstream_->deallocate(h, h->size, h->align);
        }
        cur_ = initial_;
        space_ = initial_size_;
        next_size_ = first_size_;
    }

    std::pmr::memory_resource* upstream_resource() const noexcept { return upstream_; }

protected:
    void* do_allocate(std::size_t bytes, std::size_t align) override {
        if (void* p = carve(bytes, align)) return p;
        new_block(bytes, align);
        return carve(bytes, align);  // fits by construction
    }
    void do_deallocate(void*, std::size_t, std::size_t) override {}
    bool do_is_equal(const std::pmr::memory_resource& other) const noexcept override { return this == &other; }

private:
    struct header {
        header* prev;
        std::size_t size;
        std::size_t align;
    };
    static constexpr std::size_t kMinBlock = 256;

    static std::size_t grow(std::size_t n) noexcept {
        if (n < kMinBlock) return kMinBlock;
        if (n > std::numeric_limits<std::size_t>::max() / 2) return n;
        return n * 2;
    }

    void* carve(std::size_t bytes, std::size_t align) noexcept {
        if (cur_ == nullptr) return nullptr;
        void* p = cur_;
        if (std::align(align, bytes, p, space_) == nullptr) return nullptr;
        cur_ = static_cast<char*>(p) + bytes;
        space_ -= bytes;
        return p;
    }

    void new_block(std::size_t bytes, std::size_t align) {
        const std::size_t a = align > alignof(header) ? align : alignof(header);
        const std::size_t overhead = sizeof(header) + a;  // header + worst-case padding
        if (bytes > std::numeric_limits<std::size_t>::max() - overhead) throw std::bad_alloc();
        std::size_t size = next_size_;
        if (size < bytes + overhead) size = bytes + overhead;
        void* mem = upstream_->allocate(size, a);
        header* h = ::new (mem) header{blocks_, size, a};
        blocks_ = h;
        cur_ = reinterpret_cast<char*>(h + 1);
        space_ = size - sizeof(header);
        next_size_ = grow(size);
    }

    std::pmr::memory_resource* upstream_;
    char* initial_ = nullptr;
    std::size_t initial_size_ = 0;
    char* cur_ = nullptr;
    std::size_t space_ = 0;
    std::size_t next_size_ = 1024;
    std::size_t first_size_ = 1024;
    header* blocks_ = nullptr;
};

// ================================================================ stage 8

struct pool_options {
    std::size_t max_blocks_per_chunk = 0;
    std::size_t largest_required_pool_block = 0;
};

class unsynchronized_pool_resource : public std::pmr::memory_resource {
public:
    unsynchronized_pool_resource() : unsynchronized_pool_resource(pool_options{}, std::pmr::get_default_resource()) {}
    explicit unsynchronized_pool_resource(std::pmr::memory_resource* upstream)
        : unsynchronized_pool_resource(pool_options{}, upstream) {}
    explicit unsynchronized_pool_resource(const pool_options& opts)
        : unsynchronized_pool_resource(opts, std::pmr::get_default_resource()) {}
    unsynchronized_pool_resource(const pool_options& opts, std::pmr::memory_resource* upstream)
        : upstream_(upstream), opts_(normalize(opts)) {
        npools_ = static_cast<std::size_t>(std::countr_zero(opts_.largest_required_pool_block)) - kMinShift + 1;
    }

    unsynchronized_pool_resource(const unsynchronized_pool_resource&) = delete;
    unsynchronized_pool_resource& operator=(const unsynchronized_pool_resource&) = delete;

    ~unsynchronized_pool_resource() override { release(); }

    void release() {
        for (std::size_t i = 0; i < npools_; ++i) {
            pool& p = pools_[i];
            while (p.chunks != nullptr) {
                chunk* c = p.chunks;
                p.chunks = c->prev;
                upstream_->deallocate(c->base, c->bytes, c->align);
            }
            p = pool{};
        }
        while (big_ != nullptr) {
            big_header* b = big_;
            big_ = b->next;
            upstream_->deallocate(b->base, b->total, b->align);
        }
    }

    std::pmr::memory_resource* upstream_resource() const noexcept { return upstream_; }
    pool_options options() const noexcept { return opts_; }

protected:
    void* do_allocate(std::size_t bytes, std::size_t align) override {
        const std::size_t cls = class_size(bytes, align);
        if (cls > opts_.largest_required_pool_block) return big_allocate(bytes, align);
        pool& p = pools_[index_of(cls)];
        if (p.free == nullptr) refill(p, cls);
        free_block* b = p.free;
        p.free = b->next;
        return b;
    }

    void do_deallocate(void* ptr, std::size_t bytes, std::size_t align) override {
        const std::size_t cls = class_size(bytes, align);
        if (cls > opts_.largest_required_pool_block) {
            big_deallocate(ptr);
            return;
        }
        pool& p = pools_[index_of(cls)];
        p.free = ::new (ptr) free_block{p.free};
    }

    bool do_is_equal(const std::pmr::memory_resource& other) const noexcept override { return this == &other; }

private:
    static constexpr std::size_t kMinShift = 3;  // smallest block: 8 bytes
    static constexpr std::size_t kMinBlock = std::size_t{1} << kMinShift;
    static constexpr std::size_t kMaxLargest = std::size_t{1} << 20;
    static constexpr std::size_t kDefaultLargest = 4096;
    static constexpr std::size_t kMaxBlocksPerChunk = std::size_t{1} << 16;
    static constexpr std::size_t kDefaultBlocksPerChunk = 1024;
    static constexpr std::size_t kFirstBlocksPerChunk = 16;

    struct free_block {
        free_block* next;
    };
    // Bookkeeping for a chunk lives at its end, after the blocks.
    struct chunk {
        chunk* prev;
        void* base;
        std::size_t bytes;
        std::size_t align;
    };
    struct pool {
        free_block* free = nullptr;
        chunk* chunks = nullptr;
        std::size_t next_blocks = 0;
    };
    // Oversized blocks: a header just before the block, in a doubly linked list.
    struct big_header {
        big_header* prev;
        big_header* next;
        void* base;
        std::size_t total;
        std::size_t align;
    };

    static pool_options normalize(pool_options o) noexcept {
        if (o.max_blocks_per_chunk == 0 || o.max_blocks_per_chunk > kMaxBlocksPerChunk)
            o.max_blocks_per_chunk = o.max_blocks_per_chunk == 0 ? kDefaultBlocksPerChunk : kMaxBlocksPerChunk;
        if (o.largest_required_pool_block == 0) o.largest_required_pool_block = kDefaultLargest;
        if (o.largest_required_pool_block < kMinBlock) o.largest_required_pool_block = kMinBlock;
        if (o.largest_required_pool_block > kMaxLargest) o.largest_required_pool_block = kMaxLargest;
        o.largest_required_pool_block = std::bit_ceil(o.largest_required_pool_block);
        return o;
    }

    static std::size_t class_size(std::size_t bytes, std::size_t align) noexcept {
        std::size_t n = bytes > align ? bytes : align;
        if (n < kMinBlock) n = kMinBlock;
        if (n > (std::size_t{1} << (std::numeric_limits<std::size_t>::digits - 1))) return n;  // huge: oversized
        return std::bit_ceil(n);
    }

    static std::size_t index_of(std::size_t cls) noexcept {
        return static_cast<std::size_t>(std::countr_zero(cls)) - kMinShift;
    }

    void refill(pool& p, std::size_t cls) {
        if (p.next_blocks == 0) p.next_blocks = kFirstBlocksPerChunk;
        std::size_t blocks = p.next_blocks;
        if (blocks > opts_.max_blocks_per_chunk) blocks = opts_.max_blocks_per_chunk;
        const std::size_t align = cls > alignof(chunk) ? cls : alignof(chunk);
        const std::size_t bytes = blocks * cls + sizeof(chunk);
        void* base = upstream_->allocate(bytes, align);
        auto* first = static_cast<char*>(base);
        chunk* c = ::new (first + blocks * cls) chunk{p.chunks, base, bytes, align};
        p.chunks = c;
        // Thread the new blocks onto the free list (lowest address first).
        for (std::size_t i = blocks; i-- > 0;) p.free = ::new (first + i * cls) free_block{p.free};
        if (p.next_blocks < opts_.max_blocks_per_chunk) p.next_blocks *= 2;
    }

    void* big_allocate(std::size_t bytes, std::size_t align) {
        const std::size_t a = align > alignof(big_header) ? align : alignof(big_header);
        // The header sits right before the user block; pad so the block keeps alignment `a`.
        const std::size_t pad = (sizeof(big_header) + a - 1) / a * a;
        if (bytes > std::numeric_limits<std::size_t>::max() - pad) throw std::bad_alloc();
        const std::size_t total = bytes + pad;
        void* base = upstream_->allocate(total, a);
        auto* user = static_cast<char*>(base) + pad;
        auto* h = ::new (user - sizeof(big_header)) big_header{nullptr, big_, base, total, a};
        if (big_ != nullptr) big_->prev = h;
        big_ = h;
        return user;
    }

    void big_deallocate(void* ptr) noexcept {
        auto* h = reinterpret_cast<big_header*>(static_cast<char*>(ptr) - sizeof(big_header));
        if (h->prev != nullptr)
            h->prev->next = h->next;
        else
            big_ = h->next;
        if (h->next != nullptr) h->next->prev = h->prev;
        upstream_->deallocate(h->base, h->total, h->align);
    }

    std::pmr::memory_resource* upstream_;
    pool_options opts_;
    std::size_t npools_ = 0;
    pool pools_[std::countr_zero(kMaxLargest) - kMinShift + 1] = {};
    big_header* big_ = nullptr;
};

}  // namespace my
