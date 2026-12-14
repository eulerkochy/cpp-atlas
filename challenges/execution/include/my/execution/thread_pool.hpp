// my/execution/thread_pool.hpp - stage 8: static_thread_pool, starts_on, continues_on.
//
//   static_thread_pool pool(n);    n worker threads
//   pool.get_scheduler()           a scheduler: schedule() completes on a worker
//   ~static_thread_pool()          runs (or stops) what is queued, joins the
//                                  workers; nothing completes after it returns
//
//   starts_on(sch, s)              s is started on sch's context
//   continues_on(s, sch)           s's values are delivered on sch's context
//   continues_on(sch)              the pipeable form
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

// TODO(stage 8): get_scheduler() and a joining destructor.
class static_thread_pool {
public:
    explicit static_thread_pool(unsigned threads) { (void)threads; }
};

// TODO(stage 8)
struct starts_on_t {};
inline constexpr starts_on_t starts_on{};

// TODO(stage 8)
struct continues_on_t {};
inline constexpr continues_on_t continues_on{};

}  // namespace my::execution
