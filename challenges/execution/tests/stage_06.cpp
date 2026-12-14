// Stage 6 - Cancellation: environments, stop tokens, set_stopped.
#include "support/harness.hpp"

#define CPPATLAS_STAGE_NUM 6
#define CPPATLAS_STAGE "stage 6 (cancellation)"
#include "support/exec_preflight.hpp"
CPPATLAS_STAGE_GATE(exec_preflight::all);

using namespace cppatlas;
using test::channel;
using test::recorder;
namespace vocab = ::my::execution;

namespace {

// Did `seen` come from `src`? (A token reports the stop of the source it came from.)
inline bool same_source(const std::stop_token& seen, const std::stop_source& src) {
    return seen == src.get_token();
}

}  // namespace

CPPATLAS_TEST("then forwards the receiver's environment: the child sees the stop token") {
    std::stop_source stop;
    std::stop_token seen;
    recorder<int> rec;
    auto op = ex::connect(test::read_token(&seen) | ex::then([] { return 1; }), rec.receiver(stop.get_token()));
    ex::start(op);
    REQUIRE_VERIFY(expect::completed(rec, channel::value, "read_token | then(f)"));
    CHECK_MESSAGE(same_source(seen, stop),
                  "the sender under then() did not see the downstream receiver's stop token.\n-> give then's receiver "
                  "`auto get_env() const noexcept { return my::execution::get_env(rcvr); }`");
}

CPPATLAS_TEST("upon_error, upon_stopped and pipes forward the environment too") {
    std::stop_source stop;
    std::stop_token a, b, c;
    recorder<> r1, r2, r3;
    auto op1 = ex::connect(test::read_token(&a) | ex::upon_error([](auto) noexcept {}), r1.receiver(stop.get_token()));
    auto op2 = ex::connect(test::read_token(&b) | ex::upon_stopped([]() noexcept {}), r2.receiver(stop.get_token()));
    auto op3 = ex::connect(test::read_token(&c) | ex::then([] {}) | ex::then([] {}) | ex::then([] {}),
                           r3.receiver(stop.get_token()));
    ex::start(op1);
    ex::start(op2);
    ex::start(op3);
    CHECK_MESSAGE(same_source(a, stop), "upon_error's receiver does not forward get_env()");
    CHECK_MESSAGE(same_source(b, stop), "upon_stopped's receiver does not forward get_env()");
    CHECK_MESSAGE(same_source(c, stop), "the token was lost somewhere in read_token | then | then | then");
}

CPPATLAS_TEST("let_value forwards the environment to BOTH senders") {
    std::stop_source stop;
    std::stop_token first, second;
    recorder<> rec;
    auto op = ex::connect(test::read_token(&first) | ex::let_value([&second] { return test::read_token(&second); }),
                          rec.receiver(stop.get_token()));
    ex::start(op);
    REQUIRE_VERIFY(expect::completed(rec, channel::value, "read_token | let_value(-> read_token)"));
    CHECK_MESSAGE(same_source(first, stop), "let_value's first receiver does not forward get_env()");
    CHECK_MESSAGE(same_source(second, stop), "let_value's second receiver does not forward get_env()");
}

CPPATLAS_TEST("without an environment, the token is one that can never be stopped") {
    std::stop_token seen = std::stop_source().get_token();  // something stoppable, to be overwritten
    recorder<> rec;
    auto op = ex::connect(test::read_token(&seen) | ex::then([] {}), rec.receiver());
    ex::start(op);
    CHECK_MESSAGE(!seen.stop_possible(), "with a receiver that has no get_env(), get_stop_token must give an "
                                         "unstoppable std::stop_token{}");
    std::stop_token via_sync;
    (void)ex::sync_wait(test::read_token(&via_sync));
    CHECK(!via_sync.stop_possible());
}

CPPATLAS_TEST("a stop request reaches a cancellable sender under then, and set_stopped comes back out") {
    test::manual<int> src;
    std::stop_source stop;
    recorder<int> rec;
    auto op = ex::connect(src.cancellable_sender() | ex::then([](int x) { return x; }), rec.receiver(stop.get_token()));
    ex::start(op);
    VERIFY(expect::not_completed(rec, "cancellable sender under then, before the stop request"));
    stop.request_stop();
    REQUIRE_VERIFY(expect::completed(rec, channel::stopped, "after stop.request_stop()",
                                     "the cancellable sender completes with set_stopped when its environment's "
                                     "token is stopped; then must pass set_stopped through"));
    CHECK_MESSAGE(!src.set_value(1), "the sender completed twice");
}

CPPATLAS_TEST("upon_stopped turns a cancellation into a value") {
    test::manual<int> src;
    std::stop_source stop;
    recorder<int> rec;
    auto op = ex::connect(src.cancellable_sender() | ex::upon_stopped([] { return -1; }), rec.receiver(stop.get_token()));
    ex::start(op);
    stop.request_stop();
    REQUIRE_VERIFY(expect::completed(rec, channel::value, "cancelled sender | upon_stopped(-> -1)"));
    CHECK(rec.template value<0>() == -1);
}

CPPATLAS_TEST("run_loop: a scheduled operation whose token is stopped before it runs completes with set_stopped") {
    typename ex::run_loop loop;
    std::stop_source stop;
    recorder<> stopped_rec, running_rec;
    auto op1 = ex::connect(ex::schedule(loop.get_scheduler()), stopped_rec.receiver(stop.get_token()));
    auto op2 = ex::connect(ex::schedule(loop.get_scheduler()), running_rec.receiver());
    ex::start(op1);
    ex::start(op2);
    stop.request_stop();
    loop.finish();
    loop.run();
    VERIFY(expect::completed(stopped_rec, channel::stopped, "schedule(run_loop) whose stop token was stopped before run()",
                             "when run() executes an operation, check get_stop_token(get_env(rcvr)).stop_requested() "
                             "and call set_stopped instead of set_value"));
    VERIFY(expect::completed(running_rec, channel::value, "schedule(run_loop) with no stop request"));
}

CPPATLAS_TEST("run_loop schedule sender declares set_stopped_t()") {
    typename ex::run_loop loop;
    using S = decltype(ex::schedule(loop.get_scheduler()));
    CHECK((test::sends<S, vocab::set_value_t()>));
    CHECK_MESSAGE((test::sends<S, vocab::set_stopped_t()>), "schedule() on a run_loop may complete with set_stopped");
}

CPPATLAS_TEST("a stop request from another thread cancels exactly once") {
    constexpr int rounds = 2000;
    int stopped = 0, valued = 0;
    for (int i = 0; i < rounds; ++i) {
        test::manual<int> src;
        std::stop_source stop;
        recorder<int> rec;
        auto op = ex::connect(src.cancellable_sender() | ex::then([](int x) { return x; }) |
                                  ex::let_value([](int& x) { return ex::just(x); }),
                              rec.receiver(stop.get_token()));
        ex::start(op);
        std::latch go(2);
        std::thread t([&] {
            go.arrive_and_wait();
            stop.request_stop();
        });
        go.arrive_and_wait();
        src.set_value(i);  // races with the stop request; exactly one of them wins
        t.join();
        REQUIRE_MESSAGE(rec.completions() == 1, "round " << i << ": the receiver was completed " << rec.completions()
                                                         << " times, expected exactly once");
        if (rec.got_stopped())
            ++stopped;
        else if (rec.got_value())
            ++valued;
    }
    CHECK(stopped + valued == rounds);
}
