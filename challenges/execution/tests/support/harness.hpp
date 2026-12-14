// tests/support/harness.hpp - the only header a stage TU includes.
//
//   #include "support/harness.hpp"
//
// Pulls in: doctest (declarations only; main() lives in doctest_main.cpp, built
// once), subject.hpp (<my/execution.hpp> and the cppatlas::api facade),
// tracked.hpp (instrumented value types and counters), diagnose.hpp (VERIFY +
// cppatlas::expect), coro_fixtures.hpp (test::run, order_trace, thread_tag,
// Boom), exec_fixtures.hpp (recorder, manual, read_token, traced_just, sends),
// preflight.hpp (CPPATLAS_PREFLIGHT / CPPATLAS_STAGE_GATE / CPPATLAS_TEST),
// trace.hpp (optional JSON trace), alloc_check.hpp (leak check + allocation
// counter), watchdog.hpp (names a hanging test).
// See README.md in this directory.
#pragma once

#include <concepts>
#include <cstddef>
#include <exception>
#include <latch>
#include <optional>
#include <stop_token>
#include <string>
#include <thread>
#include <tuple>
#include <type_traits>
#include <utility>
#include <vector>

#include "alloc_check.hpp"
#include "doctest.h"
#include "subject.hpp"
#include "trace.hpp"
#include "tracked.hpp"
#include "diagnose.hpp"
#include "coro_fixtures.hpp"
#include "exec_fixtures.hpp"
#include "watchdog.hpp"
#include "preflight.hpp"

// Verdicts specific to senders and receivers.
namespace cppatlas::expect {

// The recorder was completed exactly once, through channel `c`.
template <class Rec>
Verdict completed(const Rec& rec, test::channel c, std::string_view what, std::string_view hint = {}) {
    if (rec.completions() == 1 && rec.how() == c) return Verdict::pass();
    Message m;
    m << what << ": expected exactly one " << test::to_string(c) << ", but the receiver got " << rec.describe()
      << ".";
    if (!hint.empty()) m << "\n-> " << hint;
    return Verdict::fail(m);
}

// Nothing has completed the recorder yet.
template <class Rec>
Verdict not_completed(const Rec& rec, std::string_view what, std::string_view hint = {}) {
    if (rec.completions() == 0) return Verdict::pass();
    Message m;
    m << what << ": the receiver must not have been completed yet, but it got " << rec.describe() << ".";
    if (!hint.empty()) m << "\n-> " << hint;
    return Verdict::fail(m);
}

// No allocation through operator new in an AllocWindow.
inline Verdict no_allocations(long count, std::string_view what, std::string_view hint = {}) {
    if (!alloc_check::enabled() || count == 0) return Verdict::pass();
    Message m;
    m << what << " must not allocate, but it called operator new " << count << " time(s).";
    if (!hint.empty()) m << "\n-> " << hint;
    return Verdict::fail(m);
}

}  // namespace cppatlas::expect
