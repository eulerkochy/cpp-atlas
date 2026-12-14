// my/execution/thread_pool.hpp - static_thread_pool, starts_on, continues_on
// (reference solution, stage 8).
#pragma once

#include <condition_variable>
#include <mutex>
#include <thread>
#include <type_traits>
#include <utility>
#include <vector>

#include "core.hpp"
#include "just.hpp"
#include "let_value.hpp"

namespace my::execution {

class static_thread_pool {
    struct node {
        node* next = nullptr;
        void (*execute)(node*) noexcept = nullptr;
    };

public:
    class scheduler;

    class schedule_sender {
    public:
        using sender_concept = sender_t;
        using completion_signatures = execution::completion_signatures<set_value_t(), set_stopped_t()>;

        template <class R>
        struct operation : node {
            using operation_state_concept = operation_state_t;

            static_thread_pool* pool;
            R rcvr;

            operation(static_thread_pool* p, R&& r) : node{nullptr, &run}, pool(p), rcvr(std::move(r)) {}
            operation(operation&&) = delete;
            operation& operator=(operation&&) = delete;

            void start() & noexcept { pool->push(this); }

            static void run(node* n) noexcept {
                auto* self = static_cast<operation*>(n);
                if (execution::get_stop_token(execution::get_env(self->rcvr)).stop_requested())
                    execution::set_stopped(std::move(self->rcvr));
                else
                    execution::set_value(std::move(self->rcvr));
            }
        };

        template <class R>
        operation<R> connect(R r) const {
            return operation<R>(pool_, std::move(r));
        }

    private:
        friend class scheduler;
        explicit schedule_sender(static_thread_pool* p) noexcept : pool_(p) {}
        static_thread_pool* pool_;
    };

    class scheduler {
    public:
        schedule_sender schedule() const noexcept { return schedule_sender(pool_); }
        friend bool operator==(const scheduler&, const scheduler&) = default;

    private:
        friend class static_thread_pool;
        explicit scheduler(static_thread_pool* p) noexcept : pool_(p) {}
        static_thread_pool* pool_;
    };

    explicit static_thread_pool(unsigned threads) {
        if (threads == 0) threads = 1;
        workers_.reserve(threads);
        for (unsigned i = 0; i < threads; ++i) workers_.emplace_back([this] { work(); });
    }

    // Runs everything already queued, then joins the workers: no completion
    // happens after the destructor returns.
    ~static_thread_pool() {
        {
            std::lock_guard lock(m_);
            stopping_ = true;
        }
        cv_.notify_all();
        for (std::thread& t : workers_) t.join();
    }

    static_thread_pool(const static_thread_pool&) = delete;
    static_thread_pool& operator=(const static_thread_pool&) = delete;

    scheduler get_scheduler() noexcept { return scheduler(this); }

    // The ids of the worker threads (for tests and logging).
    std::vector<std::thread::id> thread_ids() const {
        std::vector<std::thread::id> ids;
        for (const std::thread& t : workers_) ids.push_back(t.get_id());
        return ids;
    }

private:
    void push(node* n) {
        {
            std::lock_guard lock(m_);
            n->next = nullptr;
            if (tail_ == nullptr)
                head_ = n;
            else
                tail_->next = n;
            tail_ = n;
        }
        cv_.notify_one();
    }

    void work() {
        for (;;) {
            node* n = nullptr;
            {
                std::unique_lock lock(m_);
                cv_.wait(lock, [this] { return head_ != nullptr || stopping_; });
                if (head_ == nullptr) return;  // stopping and drained
                n = head_;
                head_ = n->next;
                if (head_ == nullptr) tail_ = nullptr;
            }
            n->execute(n);
        }
    }

    std::mutex m_;
    std::condition_variable cv_;
    node* head_ = nullptr;
    node* tail_ = nullptr;
    bool stopping_ = false;
    std::vector<std::thread> workers_;
};

// starts_on(sch, s): start s on sch's execution context.
struct starts_on_t {
    template <scheduler Sch, sender S>
    auto operator()(Sch&& sch, S&& s) const {
        return let_value(execution::schedule(static_cast<Sch&&>(sch)),
                         [s = std::remove_cvref_t<S>(static_cast<S&&>(s))]() mutable { return std::move(s); });
    }
};
inline constexpr starts_on_t starts_on{};

// continues_on(s, sch): run s, then deliver its values on sch's context.
struct continues_on_t {
    template <sender S, scheduler Sch>
    auto operator()(S&& s, Sch&& sch) const {
        return let_value(static_cast<S&&>(s), [sch = std::remove_cvref_t<Sch>(sch)](auto&... vs) {
            // The values live in the outer let_value's operation state until it completes.
            return let_value(execution::schedule(sch), [&vs...] { return just(std::move(vs)...); });
        });
    }
    template <scheduler Sch>
    auto operator()(Sch&& sch) const {
        return detail::bound_closure<continues_on_t, std::remove_cvref_t<Sch>>{{}, {static_cast<Sch&&>(sch)}};
    }
};
inline constexpr continues_on_t continues_on{};

}  // namespace my::execution
