// my/execution/run_loop.hpp - stage 4: run_loop, its scheduler, and sync_wait.
//
//   run_loop loop;
//   auto sch = loop.get_scheduler();     // copyable, ==; sch.schedule() is a sender
//   ...start operations on sch...        // each start() queues work, nothing runs yet
//   loop.finish();                       // (from any thread) let run() return when idle
//   loop.run();                          // runs queued work on THIS thread, FIFO,
//                                        // until finish() was called and the queue is empty
//
//   sync_wait(s)  starts s and drives a run_loop on the calling thread until s
//                 completes:  set_value(vs...) -> std::optional<std::tuple<decay_t<Vs>...>>
//                             set_error(e)     -> throws (rethrows an exception_ptr; any
//                                                 other error is thrown by value)
//                             set_stopped()    -> std::nullopt
//
// schedule() must allocate nothing: make the queue intrusive (each operation
// state is a node with a `next` pointer).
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

// TODO(stage 4): get_scheduler(), run(), finish(); a scheduler whose
// schedule() returns a sender with
// completion_signatures<set_value_t(), set_stopped_t()>.
class run_loop {};

// TODO(stage 4): `auto operator()(S&& s) const`.
struct sync_wait_t {};
inline constexpr sync_wait_t sync_wait{};

}  // namespace my::execution
