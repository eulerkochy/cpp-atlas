// tests/support/harness.hpp - the only header a stage TU includes.
//
//   #include "support/harness.hpp"
//
// Pulls in: doctest (declarations only; main() lives in doctest_main.cpp, built
// once), subject.hpp (the my:: names), tracked.hpp (instrumented element types,
// counters, exception injection), diagnose.hpp + verdicts.hpp (VERIFY +
// cppatlas::expect), alloc_fixtures.hpp (harness allocators + ledger),
// resource_fixtures.hpp (TrackingResource, BlockMap, DefaultResourceGuard),
// preflight.hpp (CPPATLAS_PREFLIGHT / CPPATLAS_STAGE_GATE / CPPATLAS_TEST),
// trace.hpp (optional JSON trace), alloc_check.hpp (leaked-storage check,
// AllocWindow). See README.md in this directory.
#pragma once

#include <concepts>
#include <cstddef>
#include <iterator>
#include <memory>
#include <memory_resource>
#include <string>
#include <type_traits>
#include <utility>

#include "alloc_check.hpp"
#include "doctest.h"
#include "subject.hpp"
#include "trace.hpp"
#include "tracked.hpp"
#include "diagnose.hpp"
#include "alloc_fixtures.hpp"
#include "resource_fixtures.hpp"
#include "verdicts.hpp"
#include "preflight.hpp"
