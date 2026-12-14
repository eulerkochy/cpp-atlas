// tests/support/exec_fixtures.hpp - receivers and senders for testing sender algorithms.
//
// These fixtures speak the protocol the starter header gives you (set_value_t,
// completion_signatures, get_env, get_stop_token, ...), so they work against
// any implementation of the algorithms. Everything is thread-safe where a
// test needs it to be.
//
//   test::recorder<Ts...> rec;      remembers how an operation completed
//       rec.receiver()              a receiver accepting set_value(Ts...),
//                                   set_error(E) and set_stopped()
//       rec.receiver(token)         the same, whose environment carries `token`
//       rec.completions()           how many times it was completed (must be 1)
//       rec.got_value() / got_error() / got_stopped()
//       rec.value<I>()              the I-th value; rec.error() (exception_ptr);
//       rec.boom_code()             the test::Boom code of the error (-1: other)
//       rec.thread()                thread_tag() of the completing thread
//
//   test::manual<Ts...> src;        a sender the TEST completes, later:
//       src.sender()                sends set_value(Ts...), set_error(exception_ptr)
//                                   or set_stopped(), when the test says so
//       src.cancellable_sender()    the same, and it completes with set_stopped
//                                   as soon as its receiver's stop token is stopped
//       src.set_value(vs...) / src.set_error(e) / src.set_stopped()
//                                   complete the started operation (any thread);
//                                   false if no operation was waiting
//       src.started() / src.waiting() / src.connects()
//
//   test::read_token(&tok)          sender: set_value() after storing the stop
//                                   token its receiver's environment carries
//   test::traced_just(tr, v)        sender: set_value(v) inline in start(),
//                                   recording "start-begin" / "start-end" in tr
//   test::sends<S, Sig>             S's completion_signatures contain Sig
//
// Contract violations are recorded as protocol errors (cppatlas::
// record_protocol_error) and fail the test automatically at its end:
//   - a receiver completed twice, or completed after it was destroyed,
//   - a manual operation state destroyed while it was still waiting,
//   - a manual operation started twice.
#pragma once

#include <atomic>
#include <cstdint>
#include <exception>
#include <mutex>
#include <optional>
#include <stop_token>
#include <string>
#include <thread>
#include <tuple>
#include <type_traits>
#include <utility>

#include "coro_fixtures.hpp"
#include "subject.hpp"
#include "tracked.hpp"

namespace cppatlas::test {

namespace vocab = ::my::execution;  // the starter's vocabulary only

// ---------------------------------------------------------------------------
// alive_guard: a member that notices being used after its owner died
// ---------------------------------------------------------------------------
class alive_guard {
public:
    alive_guard() noexcept { store(kLive); }
    alive_guard(const alive_guard&) noexcept { store(kLive); }
    alive_guard(alive_guard&&) noexcept { store(kLive); }
    alive_guard& operator=(const alive_guard&) noexcept { return *this; }
    alive_guard& operator=(alive_guard&&) noexcept { return *this; }
    ~alive_guard() { store(kDead); }

    // Records a protocol error if the owner is already destroyed.
    void check(const char* what) const {
        if (load() != kLive)
            record_protocol_error(std::string(what) +
                                  " was called on a receiver that was already destroyed (the operation "
                                  "kept a reference to a temporary receiver instead of moving it into "
                                  "the operation state?)");
    }

private:
    static constexpr std::uint32_t kLive = 0x5EC1E7EDu;
    static constexpr std::uint32_t kDead = 0xDEADD00Du;
    void store(std::uint32_t v) noexcept { *static_cast<volatile std::uint32_t*>(&magic_) = v; }
    std::uint32_t load() const noexcept { return *static_cast<const volatile std::uint32_t*>(&magic_); }
    std::uint32_t magic_ = 0;
};

// An environment carrying a stop token (what a receiver's get_env() returns).
struct token_env {
    std::stop_token token;
    std::stop_token query(vocab::get_stop_token_t) const noexcept { return token; }
};

enum class channel { none, value, error, stopped };

inline const char* to_string(channel c) noexcept {
    switch (c) {
    case channel::value: return "set_value";
    case channel::error: return "set_error";
    case channel::stopped: return "set_stopped";
    default: return "nothing";
    }
}

// ---------------------------------------------------------------------------
// recorder<Ts...>
// ---------------------------------------------------------------------------
template <class... Ts>
class recorder {
public:
    recorder() = default;
    recorder(const recorder&) = delete;
    recorder& operator=(const recorder&) = delete;

    template <bool WithEnv>
    struct basic_receiver {
        using receiver_concept = vocab::receiver_t;

        recorder* rec;
        std::stop_token token;
        alive_guard guard;

        template <class... Us>
            requires(sizeof...(Us) == sizeof...(Ts)) && (std::constructible_from<Ts, Us> && ...)
        void set_value(Us&&... us) && noexcept {
            guard.check("set_value");
            rec->on_complete(channel::value, [&] { rec->values_.emplace(static_cast<Us&&>(us)...); });
        }
        template <class E>
        void set_error(E&& e) && noexcept {
            guard.check("set_error");
            rec->on_complete(channel::error, [&] {
                if constexpr (std::same_as<std::decay_t<E>, std::exception_ptr>)
                    rec->error_ = e;
                else
                    rec->error_ = std::make_exception_ptr(static_cast<E&&>(e));
            });
        }
        void set_stopped() && noexcept {
            guard.check("set_stopped");
            rec->on_complete(channel::stopped, [] {});
        }

        token_env get_env() const noexcept
            requires WithEnv
        {
            return token_env{token};
        }
    };
    using receiver_type = basic_receiver<false>;
    using stoppable_receiver_type = basic_receiver<true>;

    receiver_type receiver() noexcept { return receiver_type{this, {}, {}}; }
    stoppable_receiver_type receiver(std::stop_token token) noexcept {
        return stoppable_receiver_type{this, std::move(token), {}};
    }

    int completions() const noexcept { return completions_.load(std::memory_order_acquire); }
    // True once the first completion has been fully recorded and the receiver's
    // completion function no longer touches anything but its own stack: from
    // then on the operation state (which holds the receiver) may be destroyed.
    bool done() const noexcept { return settled_.load(std::memory_order_acquire) > 0; }
    channel how() const {
        std::lock_guard lock(m_);
        return channel_;
    }
    bool got_value() const { return how() == channel::value; }
    bool got_error() const { return how() == channel::error; }
    bool got_stopped() const { return how() == channel::stopped; }

    template <std::size_t I>
    decltype(auto) value() {
        std::lock_guard lock(m_);
        REQUIRE_MESSAGE(values_.has_value(), "the receiver did not get set_value (it got " << to_string(channel_)
                                                                                         << "), so there is no value");
        return std::get<I>(*values_);
    }
    std::tuple<Ts...>& values() {
        std::lock_guard lock(m_);
        REQUIRE_MESSAGE(values_.has_value(), "the receiver did not get set_value (it got " << to_string(channel_) << ")");
        return *values_;
    }
    std::exception_ptr error() const {
        std::lock_guard lock(m_);
        return error_;
    }
    // test::Boom's code of the error, -1 for another exception, 0 for none.
    int boom_code() const {
        std::exception_ptr e = error();
        if (!e) return 0;
        try {
            std::rethrow_exception(e);
        } catch (const Boom& b) {
            return b.code;
        } catch (...) {
            return -1;
        }
    }
    std::string thread() const {
        std::lock_guard lock(m_);
        return thread_;
    }
    std::thread::id thread_id() const {
        std::lock_guard lock(m_);
        return thread_id_;
    }

    // "set_value once", for messages.
    std::string describe() const {
        std::lock_guard lock(m_);
        const int n = completions_.load();
        if (n == 0) return "no completion";
        std::string s = to_string(channel_);
        if (n > 1) s += " (completed " + std::to_string(n) + " times)";
        return s;
    }

private:
    template <class Store>
    void on_complete(channel c, Store&& store) noexcept {
        const int n = completions_.fetch_add(1, std::memory_order_acq_rel) + 1;
        if (n > 1) {
            record_protocol_error("a receiver was completed " + std::to_string(n) + " times (the second time with " +
                                  to_string(c) + "); every operation completes its receiver exactly once");
            return;
        }
        std::lock_guard lock(m_);
        channel_ = c;
        thread_ = thread_tag();
        thread_id_ = std::this_thread::get_id();
        try {
            store();
        } catch (...) {
            record_protocol_error("storing a completion value threw");
        }
        settled_.fetch_add(1, std::memory_order_release);
    }

    mutable std::mutex m_;
    std::atomic<int> completions_{0};
    std::atomic<int> settled_{0};
    channel channel_ = channel::none;
    std::optional<std::tuple<Ts...>> values_;
    std::exception_ptr error_;
    std::string thread_;
    std::thread::id thread_id_;
};

// ---------------------------------------------------------------------------
// manual<Ts...>: a sender completed by the test
// ---------------------------------------------------------------------------
template <class... Ts>
class manual {
    struct pending_base {
        void (*value)(pending_base*, std::tuple<Ts...>&&) noexcept;
        void (*error)(pending_base*, std::exception_ptr) noexcept;
        void (*stopped)(pending_base*) noexcept;
        std::atomic<bool> claimed{false};
        bool claim() noexcept { return !claimed.exchange(true, std::memory_order_acq_rel); }
    };

public:
    manual() = default;
    manual(const manual&) = delete;
    manual& operator=(const manual&) = delete;
    ~manual() = default;

    class sender_type {
    public:
        using sender_concept = vocab::sender_t;
        using completion_signatures =
            vocab::completion_signatures<vocab::set_value_t(Ts...), vocab::set_error_t(std::exception_ptr),
                                         vocab::set_stopped_t()>;

        template <class R>
        class operation : pending_base {
        public:
            using operation_state_concept = vocab::operation_state_t;

            operation(manual* src, bool cancellable, R&& r)
                : pending_base{&on_value, &on_error, &on_stopped}, src_(src), cancellable_(cancellable),
                  rcvr_(std::move(r)) {
                src_->connects_.fetch_add(1);
            }
            operation(operation&&) = delete;
            operation& operator=(operation&&) = delete;
            ~operation() {
                stop_cb_.reset();  // waits for a running stop callback
                src_->forget(this);
            }

            void start() & noexcept {
                if (started_) {
                    record_protocol_error("start() was called twice on the same operation state");
                    return;
                }
                started_ = true;
                src_->arm(this);
                if (cancellable_) {
                    std::stop_token token = vocab::get_stop_token(vocab::get_env(rcvr_));
                    if (token.stop_possible()) stop_cb_.emplace(std::move(token), on_stop{this});
                }
            }

        private:
            struct on_stop {
                operation* self;
                void operator()() const noexcept {
                    if (!self->claim()) return;
                    self->src_->disarm(self);
                    vocab::set_stopped(std::move(self->rcvr_));
                }
            };

            static void on_value(pending_base* b, std::tuple<Ts...>&& vs) noexcept {
                auto* self = static_cast<operation*>(b);
                std::apply([self](Ts&... v) { vocab::set_value(std::move(self->rcvr_), std::move(v)...); }, vs);
            }
            static void on_error(pending_base* b, std::exception_ptr e) noexcept {
                vocab::set_error(std::move(static_cast<operation*>(b)->rcvr_), std::move(e));
            }
            static void on_stopped(pending_base* b) noexcept {
                vocab::set_stopped(std::move(static_cast<operation*>(b)->rcvr_));
            }

            friend class manual;
            manual* src_;
            bool cancellable_;
            bool started_ = false;
            R rcvr_;
            std::optional<std::stop_callback<on_stop>> stop_cb_;
        };

        template <class R>
        operation<R> connect(R r) const {
            return operation<R>(src_, cancellable_, std::move(r));
        }

    private:
        friend class manual;
        sender_type(manual* src, bool cancellable) noexcept : src_(src), cancellable_(cancellable) {}
        manual* src_;
        bool cancellable_;
    };

    sender_type sender() noexcept { return sender_type(this, false); }
    sender_type cancellable_sender() noexcept { return sender_type(this, true); }

    // Complete the waiting operation. Returns false (and does nothing) if no
    // operation is waiting: not started yet, or already completed or stopped.
    template <class... Us>
    bool set_value(Us&&... us) {
        pending_base* p = take();
        if (p == nullptr) return false;
        p->value(p, std::tuple<Ts...>(static_cast<Us&&>(us)...));
        return true;
    }
    bool set_error(std::exception_ptr e) {
        pending_base* p = take();
        if (p == nullptr) return false;
        p->error(p, std::move(e));
        return true;
    }
    bool set_stopped() {
        pending_base* p = take();
        if (p == nullptr) return false;
        p->stopped(p);
        return true;
    }

    int connects() const noexcept { return connects_.load(); }
    int started() const noexcept { return starts_.load(); }
    // An operation has been started and not completed yet.
    bool waiting() const {
        std::lock_guard lock(m_);
        return pending_ != nullptr;
    }

private:
    void arm(pending_base* p) {
        starts_.fetch_add(1);
        std::lock_guard lock(m_);
        if (pending_ != nullptr)
            record_protocol_error("two operations of the same test::manual sender are running at once");
        pending_ = p;
    }
    void disarm(pending_base* p) {
        std::lock_guard lock(m_);
        if (pending_ == p) pending_ = nullptr;
    }
    // Takes the waiting operation (if it was not claimed by a stop request).
    pending_base* take() {
        std::lock_guard lock(m_);
        pending_base* p = pending_;
        if (p == nullptr || !p->claim()) return nullptr;
        pending_ = nullptr;
        return p;
    }
    void forget(pending_base* p) {
        std::lock_guard lock(m_);
        if (pending_ == p) {
            pending_ = nullptr;
            record_protocol_error("an operation state was destroyed while its operation was still running (it had "
                                  "been started and had not completed): whoever owns an operation state must keep it "
                                  "alive until its receiver has been completed");
        }
    }

    mutable std::mutex m_;
    pending_base* pending_ = nullptr;
    std::atomic<int> connects_{0};
    std::atomic<int> starts_{0};
};

// ---------------------------------------------------------------------------
// read_token(&out): completes set_value() after storing its receiver's token
// ---------------------------------------------------------------------------
struct read_token_sender {
    using sender_concept = vocab::sender_t;
    using completion_signatures = vocab::completion_signatures<vocab::set_value_t()>;

    std::stop_token* out;

    template <class R>
    struct operation {
        using operation_state_concept = vocab::operation_state_t;
        std::stop_token* out;
        R rcvr;
        operation(std::stop_token* o, R&& r) : out(o), rcvr(std::move(r)) {}
        operation(operation&&) = delete;
        void start() & noexcept {
            *out = vocab::get_stop_token(vocab::get_env(rcvr));
            vocab::set_value(std::move(rcvr));
        }
    };
    template <class R>
    operation<R> connect(R r) const {
        return operation<R>(out, std::move(r));
    }
};
inline read_token_sender read_token(std::stop_token* out) noexcept { return read_token_sender{out}; }

// ---------------------------------------------------------------------------
// traced_just(tr, v): set_value(v) inline, inside start(), with markers
// ---------------------------------------------------------------------------
struct traced_just_sender {
    using sender_concept = vocab::sender_t;
    using completion_signatures = vocab::completion_signatures<vocab::set_value_t(int)>;

    order_trace* tr;
    int v;

    template <class R>
    struct operation {
        using operation_state_concept = vocab::operation_state_t;
        order_trace* tr;
        int v;
        R rcvr;
        operation(order_trace* t, int value, R&& r) : tr(t), v(value), rcvr(std::move(r)) {}
        operation(operation&&) = delete;
        void start() & noexcept {
            order_trace* t = tr;  // `this` may be gone once the receiver has been completed
            (*t)("start-begin");
            vocab::set_value(std::move(rcvr), v);
            (*t)("start-end");
        }
    };
    template <class R>
    operation<R> connect(R r) const {
        return operation<R>(tr, v, std::move(r));
    }
};
inline traced_just_sender traced_just(order_trace& tr, int v) noexcept { return traced_just_sender{&tr, v}; }

// ---------------------------------------------------------------------------
// completes_elsewhere(v): start() completes the receiver with set_value(v) on
// ANOTHER thread and returns only after that completion has finished. It
// waits with a relaxed spin, so it adds no synchronization of its own:
// whatever the receiver's completion writes must be published by the
// receiver's own code (ThreadSanitizer checks exactly that).
// ---------------------------------------------------------------------------
struct completes_elsewhere_sender {
    using sender_concept = vocab::sender_t;
    using completion_signatures = vocab::completion_signatures<vocab::set_value_t(int)>;

    int v;

    template <class R>
    struct operation {
        using operation_state_concept = vocab::operation_state_t;

        int v;
        R rcvr;
        std::thread worker;
        std::atomic<bool> finished{false};

        operation(int value, R&& r) : v(value), rcvr(std::move(r)) {}
        operation(operation&&) = delete;
        operation& operator=(operation&&) = delete;
        ~operation() {
            if (worker.joinable()) worker.join();
        }

        void start() & noexcept {
            worker = std::thread([this] {
                vocab::set_value(std::move(rcvr), v);
                finished.store(true, std::memory_order_relaxed);
            });
            while (!finished.load(std::memory_order_relaxed)) std::this_thread::yield();
        }
    };

    template <class R>
    operation<R> connect(R r) const {
        return operation<R>(v, std::move(r));
    }
};
inline completes_elsewhere_sender completes_elsewhere(int v) noexcept { return completes_elsewhere_sender{v}; }

// ---------------------------------------------------------------------------
// sends<S, Sig>
// ---------------------------------------------------------------------------
namespace detail {
template <class Sigs, class Sig>
inline constexpr bool sigs_contain = false;
template <class... Sigs, class Sig>
inline constexpr bool sigs_contain<vocab::completion_signatures<Sigs...>, Sig> = (std::same_as<Sigs, Sig> || ...);
}  // namespace detail

template <class S, class Sig>
concept sends = requires { typename std::remove_cvref_t<S>::completion_signatures; } &&
                detail::sigs_contain<typename std::remove_cvref_t<S>::completion_signatures, Sig>;

// ---------------------------------------------------------------------------
// misc
// ---------------------------------------------------------------------------
// Waits (yielding) until pred() is true. The watchdog names the test if it never is.
template <class Pred>
void spin_until(Pred pred) {
    while (!pred()) std::this_thread::yield();
}

// A function object that throws test::Boom(code) when called with anything.
struct thrower {
    int code;
    template <class... As>
    int operator()(As&&...) const {
        throw Boom(code);
    }
};

}  // namespace cppatlas::test
