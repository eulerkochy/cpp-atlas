// my/execution/run_loop.hpp - run_loop, its scheduler, and sync_wait
// (reference solution, stage 4; stop checks in stage 6).
#pragma once

#include <condition_variable>
#include <exception>
#include <mutex>
#include <optional>
#include <tuple>
#include <type_traits>
#include <utility>
#include <variant>

#include "core.hpp"

namespace my::execution {

class run_loop {
    // Every scheduled operation state derives from this node: the queue is
    // intrusive, so scheduling allocates nothing.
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

            run_loop* loop;
            R rcvr;

            operation(run_loop* l, R&& r) : node{nullptr, &run}, loop(l), rcvr(std::move(r)) {}
            operation(operation&&) = delete;
            operation& operator=(operation&&) = delete;

            void start() & noexcept { loop->push(this); }

            // Runs on the thread that is inside run().
            static void run(node* n) noexcept {
                auto* self = static_cast<operation*>(n);
                // Stage 6: a stop requested before the work runs means "stopped".
                if (execution::get_stop_token(execution::get_env(self->rcvr)).stop_requested())
                    execution::set_stopped(std::move(self->rcvr));
                else
                    execution::set_value(std::move(self->rcvr));
            }
        };

        template <class R>
        operation<R> connect(R r) const {
            return operation<R>(loop_, std::move(r));
        }

    private:
        friend class scheduler;
        explicit schedule_sender(run_loop* l) noexcept : loop_(l) {}
        run_loop* loop_;
    };

    class scheduler {
    public:
        schedule_sender schedule() const noexcept { return schedule_sender(loop_); }
        friend bool operator==(const scheduler&, const scheduler&) = default;

    private:
        friend class run_loop;
        explicit scheduler(run_loop* l) noexcept : loop_(l) {}
        run_loop* loop_;
    };

    run_loop() = default;
    run_loop(const run_loop&) = delete;
    run_loop& operator=(const run_loop&) = delete;

    scheduler get_scheduler() noexcept { return scheduler(this); }

    // Runs queued work on the calling thread, in FIFO order, until finish()
    // has been called AND the queue is empty.
    void run() {
        while (node* n = pop()) n->execute(n);
    }

    // Makes run() return once the queue is drained. Safe from any thread.
    void finish() {
        std::lock_guard lock(m_);
        finishing_ = true;
        cv_.notify_all();
    }

private:
    void push(node* n) {
        std::lock_guard lock(m_);
        n->next = nullptr;
        if (tail_ == nullptr)
            head_ = n;
        else
            tail_->next = n;
        tail_ = n;
        cv_.notify_one();
    }

    node* pop() {
        std::unique_lock lock(m_);
        cv_.wait(lock, [this] { return head_ != nullptr || finishing_; });
        if (head_ == nullptr) return nullptr;
        node* n = head_;
        head_ = n->next;
        if (head_ == nullptr) tail_ = nullptr;
        return n;
    }

    std::mutex m_;
    std::condition_variable cv_;
    node* head_ = nullptr;
    node* tail_ = nullptr;
    bool finishing_ = false;
};

// ---------------------------------------------------------------------------
// sync_wait(s): start s, drive a run_loop on this thread until s completes.
//   value   -> std::optional<std::tuple<Ts...>> holding the values
//   error   -> rethrows (an exception_ptr as is; any other error by value)
//   stopped -> std::nullopt
// ---------------------------------------------------------------------------
namespace detail {

template <class Tuple>
struct sync_wait_state {
    std::variant<std::monostate, Tuple, std::exception_ptr, std::nullopt_t> result;
    run_loop loop;
};

template <class Tuple>
struct sync_wait_receiver {
    using receiver_concept = receiver_t;
    sync_wait_state<Tuple>* state;

    template <class... Vs>
    void set_value(Vs&&... vs) && noexcept {
        try {
            state->result.template emplace<1>(static_cast<Vs&&>(vs)...);
        } catch (...) {
            state->result.template emplace<2>(std::current_exception());
        }
        state->loop.finish();
    }
    template <class E>
    void set_error(E&& e) && noexcept {
        state->result.template emplace<2>(as_exception_ptr(static_cast<E&&>(e)));
        state->loop.finish();
    }
    void set_stopped() && noexcept {
        state->result.template emplace<3>(std::nullopt);
        state->loop.finish();
    }
};

}  // namespace detail

struct sync_wait_t {
    template <sender S>
    auto operator()(S&& s) const {
        using tuple_t = detail::value_types_of_t<S, detail::decayed_tuple>;
        detail::sync_wait_state<tuple_t> state;
        auto op = execution::connect(static_cast<S&&>(s), detail::sync_wait_receiver<tuple_t>{&state});
        execution::start(op);
        state.loop.run();
        if (state.result.index() == 2) std::rethrow_exception(std::get<2>(state.result));
        if (state.result.index() == 3) return std::optional<tuple_t>();
        return std::optional<tuple_t>(std::move(std::get<1>(state.result)));
    }
};
inline constexpr sync_wait_t sync_wait{};

}  // namespace my::execution
