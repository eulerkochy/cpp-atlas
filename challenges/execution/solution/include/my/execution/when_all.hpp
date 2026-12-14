// my/execution/when_all.hpp - when_all (reference solution, stage 7).
#pragma once

#include <atomic>
#include <cstddef>
#include <exception>
#include <optional>
#include <stop_token>
#include <tuple>
#include <type_traits>
#include <utility>

#include "core.hpp"

namespace my::execution {

namespace detail {

template <class... Tuples>
using tuple_cat_t = decltype(std::tuple_cat(std::declval<Tuples>()...));

template <class Tuple>
struct value_sig_from_tuple;
template <class... Ts>
struct value_sig_from_tuple<std::tuple<Ts...>> {
    using type = set_value_t(Ts...);
};

template <class R, class... Ss>
struct when_all_operation {
    using operation_state_concept = operation_state_t;
    static constexpr std::size_t N = sizeof...(Ss);

    enum class outcome : int { value = 0, error = 1, stopped = 2 };

    // The stop callback registered on the parent's token: a stop request
    // from downstream is forwarded to every child.
    struct forward_stop {
        std::stop_source* source;
        void operator()() const noexcept { source->request_stop(); }
    };

    template <std::size_t I>
    struct child_receiver {
        using receiver_concept = receiver_t;
        when_all_operation* op;

        template <class... Vs>
        void set_value(Vs&&... vs) && noexcept {
            try {
                std::get<I>(op->values).emplace(static_cast<Vs&&>(vs)...);
            } catch (...) {
                op->fail(std::current_exception());
            }
            op->arrive();
        }
        template <class E>
        void set_error(E&& e) && noexcept {
            op->fail(as_exception_ptr(static_cast<E&&>(e)));
            op->arrive();
        }
        void set_stopped() && noexcept {
            int expected = static_cast<int>(outcome::value);
            if (op->state.compare_exchange_strong(expected, static_cast<int>(outcome::stopped),
                                                  std::memory_order_acq_rel))
                op->stop_source.request_stop();
            op->arrive();
        }
        // Children see the when_all's own stop token.
        stop_token_env get_env() const noexcept { return {op->stop_source.get_token()}; }
    };

    template <class Seq>
    struct ops_for;
    template <std::size_t... Is>
    struct ops_for<std::index_sequence<Is...>> {
        using type = std::tuple<connect_result_t<Ss, child_receiver<Is>>...>;
    };

    R rcvr;
    std::stop_source stop_source;
    std::optional<std::stop_callback<forward_stop>> on_parent_stop;
    std::atomic<std::size_t> remaining{N};
    std::atomic<int> state{static_cast<int>(outcome::value)};
    std::exception_ptr error;  // written by the one child that wins `state`
    std::tuple<std::optional<value_types_of_t<Ss, decayed_tuple>>...> values;
    typename ops_for<std::index_sequence_for<Ss...>>::type ops;

    template <class... S2>
    when_all_operation(R&& r, S2&&... ss) : when_all_operation(std::index_sequence_for<Ss...>{}, std::move(r),
                                                               static_cast<S2&&>(ss)...) {}

    template <std::size_t... Is, class... S2>
    when_all_operation(std::index_sequence<Is...>, R&& r, S2&&... ss)
        : rcvr(std::move(r)),
          ops(emplace_from{[&] { return execution::connect(static_cast<S2&&>(ss), child_receiver<Is>{this}); }}...) {}

    when_all_operation(when_all_operation&&) = delete;
    when_all_operation& operator=(when_all_operation&&) = delete;

    void start() & noexcept {
        std::stop_token parent = execution::get_stop_token(execution::get_env(rcvr));
        if (parent.stop_requested()) {
            execution::set_stopped(std::move(rcvr));
            return;
        }
        on_parent_stop.emplace(parent, forward_stop{&stop_source});
        if constexpr (N == 0) {
            complete();
        } else {
            std::apply([](auto&... op) { (execution::start(op), ...); }, ops);
        }
    }

    void fail(std::exception_ptr e) noexcept {
        int expected = static_cast<int>(outcome::value);
        if (state.compare_exchange_strong(expected, static_cast<int>(outcome::error), std::memory_order_acq_rel)) {
            error = std::move(e);
            stop_source.request_stop();
        } else if (expected == static_cast<int>(outcome::stopped)) {
            // An error beats a stop that came first.
            if (state.compare_exchange_strong(expected, static_cast<int>(outcome::error), std::memory_order_acq_rel)) {
                error = std::move(e);
            }
        }
    }

    void arrive() noexcept {
        if (remaining.fetch_sub(1, std::memory_order_acq_rel) == 1) complete();
    }

    // Runs exactly once, after the LAST child completed.
    void complete() noexcept {
        on_parent_stop.reset();  // deregister before completing downstream
        switch (static_cast<outcome>(state.load(std::memory_order_acquire))) {
        case outcome::value:
            if (stop_source.stop_requested()) {
                execution::set_stopped(std::move(rcvr));
            } else {
                std::apply(
                    [this](auto&... opt) {
                        std::apply([this](auto&&... vs) { execution::set_value(std::move(rcvr), static_cast<decltype(vs)&&>(vs)...); },
                                   std::tuple_cat(std::move(*opt)...));
                    },
                    values);
            }
            break;
        case outcome::error:
            execution::set_error(std::move(rcvr), std::move(error));
            break;
        case outcome::stopped:
            execution::set_stopped(std::move(rcvr));
            break;
        }
    }
};

template <class... Ss>
struct when_all_sender {
    using sender_concept = sender_t;
    using completion_signatures = concat_sigs_t<
        execution::completion_signatures<
            typename value_sig_from_tuple<tuple_cat_t<value_types_of_t<Ss, decayed_tuple>...>>::type,
            set_error_t(std::exception_ptr), set_stopped_t()>>;

    std::tuple<Ss...> children;

    template <class R>
    when_all_operation<R, Ss...> connect(R r) && {
        return std::apply(
            [&](Ss&... ss) { return when_all_operation<R, Ss...>(std::move(r), std::move(ss)...); }, children);
    }
    template <class R>
        requires(std::copy_constructible<Ss> && ...)
    when_all_operation<R, Ss...> connect(R r) const& {
        return std::apply([&](const Ss&... ss) { return when_all_operation<R, Ss...>(std::move(r), ss...); },
                          children);
    }
};

}  // namespace detail

struct when_all_t {
    template <sender... Ss>
    auto operator()(Ss&&... ss) const {
        return detail::when_all_sender<std::remove_cvref_t<Ss>...>{{static_cast<Ss&&>(ss)...}};
    }
};
inline constexpr when_all_t when_all{};

}  // namespace my::execution
