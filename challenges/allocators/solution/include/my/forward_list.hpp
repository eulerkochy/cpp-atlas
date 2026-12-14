// my/forward_list.hpp - reference solution, stages 4-5.
#pragma once

#include <cstddef>
#include <iterator>
#include <memory>
#include <type_traits>
#include <utility>

#include <my/allocator.hpp>
#include <my/allocator_traits.hpp>

namespace my {

template <class T, class A = my::allocator<T>>
class forward_list {
    struct node_base {
        node_base* next = nullptr;
    };
    struct node : node_base {
        union {
            T value;  // constructed and destroyed through the allocator, not by node
        };
        node() noexcept {}
        ~node() {}
    };

    using elem_traits = my::allocator_traits<A>;
    using node_alloc = typename elem_traits::template rebind_alloc<node>;
    using node_traits = my::allocator_traits<node_alloc>;

    template <bool Const>
    class iter {
        friend class forward_list;
        friend class iter<!Const>;
        using base_ptr = std::conditional_t<Const, const node_base*, node_base*>;
        base_ptr p_ = nullptr;
        explicit iter(base_ptr p) noexcept : p_(p) {}

    public:
        using iterator_category = std::forward_iterator_tag;
        using value_type = T;
        using difference_type = std::ptrdiff_t;
        using pointer = std::conditional_t<Const, const T*, T*>;
        using reference = std::conditional_t<Const, const T&, T&>;

        iter() noexcept = default;
        template <bool C = Const>
            requires C
        iter(const iter<false>& o) noexcept : p_(o.p_) {}

        reference operator*() const noexcept { return static_cast<std::conditional_t<Const, const node*, node*>>(p_)->value; }
        pointer operator->() const noexcept { return std::addressof(**this); }
        iter& operator++() noexcept {
            p_ = p_->next;
            return *this;
        }
        iter operator++(int) noexcept {
            iter t = *this;
            p_ = p_->next;
            return t;
        }
        friend bool operator==(const iter& a, const iter& b) noexcept { return a.p_ == b.p_; }
    };

public:
    using value_type = T;
    using allocator_type = A;
    using size_type = std::size_t;
    using difference_type = std::ptrdiff_t;
    using reference = T&;
    using const_reference = const T&;
    using pointer = typename elem_traits::pointer;
    using const_pointer = typename elem_traits::const_pointer;
    using iterator = iter<false>;
    using const_iterator = iter<true>;

    // ------------------------------------------------------------ stage 4
    forward_list() noexcept(noexcept(node_alloc())) : alloc_() {}
    explicit forward_list(const A& a) noexcept : alloc_(a) {}
    ~forward_list() { clear(); }

    allocator_type get_allocator() const noexcept { return allocator_type(alloc_); }

    bool empty() const noexcept { return head_.next == nullptr; }

    T& front() { return static_cast<node*>(head_.next)->value; }
    const T& front() const { return static_cast<const node*>(head_.next)->value; }

    void push_front(const T& v) { emplace_front(v); }
    void push_front(T&& v) { emplace_front(std::move(v)); }

    template <class... Args>
    T& emplace_front(Args&&... args) {
        node* n = make_node(std::forward<Args>(args)...);
        n->next = head_.next;
        head_.next = n;
        return n->value;
    }

    void pop_front() {
        node* n = static_cast<node*>(head_.next);
        head_.next = n->next;
        drop_node(n);
    }

    void clear() noexcept {
        node_base* p = head_.next;
        head_.next = nullptr;
        while (p != nullptr) {
            node_base* next = p->next;
            drop_node(static_cast<node*>(p));
            p = next;
        }
    }

    iterator begin() noexcept { return iterator(head_.next); }
    iterator end() noexcept { return iterator(nullptr); }
    const_iterator begin() const noexcept { return const_iterator(head_.next); }
    const_iterator end() const noexcept { return const_iterator(nullptr); }
    const_iterator cbegin() const noexcept { return begin(); }
    const_iterator cend() const noexcept { return end(); }

    // ------------------------------------------------------------ stage 5
    forward_list(const forward_list& other)
        : alloc_(node_traits::select_on_container_copy_construction(other.alloc_)) {
        append_copies(other);
    }

    forward_list(const forward_list& other, const std::type_identity_t<A>& a) : alloc_(a) { append_copies(other); }

    forward_list(forward_list&& other) noexcept : alloc_(std::move(other.alloc_)) {
        head_.next = std::exchange(other.head_.next, nullptr);
    }

    forward_list(forward_list&& other, const std::type_identity_t<A>& a) : alloc_(a) {
        if constexpr (node_traits::is_always_equal::value) {
            head_.next = std::exchange(other.head_.next, nullptr);
        } else if (alloc_ == other.alloc_) {
            head_.next = std::exchange(other.head_.next, nullptr);
        } else {
            append_moves(other);
        }
    }

    forward_list& operator=(const forward_list& other) {
        if (this == &other) return *this;
        if constexpr (node_traits::propagate_on_container_copy_assignment::value) {
            if (alloc_ != other.alloc_) clear();  // old nodes go back to the OLD allocator
            alloc_ = other.alloc_;
        }
        clear();
        append_copies(other);
        return *this;
    }

    forward_list& operator=(forward_list&& other) noexcept(
        node_traits::propagate_on_container_move_assignment::value || node_traits::is_always_equal::value) {
        if (this == &other) return *this;
        clear();
        if constexpr (node_traits::propagate_on_container_move_assignment::value) {
            alloc_ = std::move(other.alloc_);
            head_.next = std::exchange(other.head_.next, nullptr);
        } else if constexpr (node_traits::is_always_equal::value) {
            head_.next = std::exchange(other.head_.next, nullptr);
        } else if (alloc_ == other.alloc_) {
            head_.next = std::exchange(other.head_.next, nullptr);
        } else {
            append_moves(other);  // other keeps its (moved-from) elements and its nodes
        }
        return *this;
    }

    void swap(forward_list& other) noexcept {
        if constexpr (node_traits::propagate_on_container_swap::value) {
            using std::swap;
            swap(alloc_, other.alloc_);
        }
        std::swap(head_.next, other.head_.next);
    }

    friend void swap(forward_list& a, forward_list& b) noexcept { a.swap(b); }

private:
    template <class... Args>
    node* make_node(Args&&... args) {
        node* n = node_traits::allocate(alloc_, 1);
        std::construct_at(n);  // the node shell only; value is not constructed yet
        try {
            node_traits::construct(alloc_, std::addressof(n->value), std::forward<Args>(args)...);
        } catch (...) {
            std::destroy_at(n);
            node_traits::deallocate(alloc_, n, 1);
            throw;
        }
        return n;
    }

    void drop_node(node* n) noexcept {
        node_traits::destroy(alloc_, std::addressof(n->value));
        std::destroy_at(n);
        node_traits::deallocate(alloc_, n, 1);
    }

    // Appends a copy of every element of `other`, in order. On a throw the
    // list is cleared (constructors: nothing leaks; assignment: basic guarantee).
    void append_copies(const forward_list& other) {
        node_base* tail = &head_;
        try {
            for (const T& v : other) {
                tail->next = make_node(v);
                tail = tail->next;
            }
        } catch (...) {
            clear();
            throw;
        }
    }

    void append_moves(forward_list& other) {
        node_base* tail = &head_;
        try {
            for (T& v : other) {
                tail->next = make_node(std::move(v));
                tail = tail->next;
            }
        } catch (...) {
            clear();
            throw;
        }
    }

    [[no_unique_address]] node_alloc alloc_;
    node_base head_;
};

}  // namespace my
