# Writing stage tests

One file per stage: `tests/stage_NN.cpp` -> executable `stage_NN`, ctest test
`stage-NN`, label `stage-NN`. CMake picks up any `tests/stage_01.cpp` ..
`tests/stage_08.cpp` that exists; `./cppatlas` re-configures automatically when
a new one appears. Use `stage_03.cpp` (traits) and `stage_05.cpp` (a container)
as the templates.

## The skeleton (copy it)

```cpp
// Stage 4 - node-container
// Spec: https://cppatlas.com/build/allocators/node-container
#include "support/harness.hpp"

using namespace cppatlas;

namespace preflight {
// One check per member the tests in THIS file use - including members from
// earlier stages. The requirement is written against the placeholder `V`,
// which is bound to the subject type named in the third argument.
CPPATLAS_PREFLIGHT(has_push_front,
    "stage 4 (node-container): my::forward_list<T, A> needs `void push_front(const T&)` and "
    "`void push_front(T&&)`.",
    my::forward_list<Tracked, CountingAlloc<Tracked>>,
    requires(V& l, const Tracked& t) { l.push_front(t); });
}  // namespace preflight

CPPATLAS_STAGE_GATE(preflight::has_push_front);

CPPATLAS_TEST("one allocation per element") {
    forward_list<Tracked, CountingAlloc<Tracked>> l;   // NOT my::forward_list - see rule 1
    l.push_front(Tracked(1));
    CHECK(ledger::stats().allocations == 1);
}
```

## How the gating works (why rule 1 matters)

`CPPATLAS_PREFLIGHT` defines a `constexpr bool` and `static_assert`s it with the
message, so a missing member produces exactly one line per missing piece:

```
clang: stage_03.cpp:21:20: error: static assertion failed due to requirement 'has_pointer': stage 3 (allocator-traits): my::allocator_traits<A> needs `using pointer = ...;`.
gcc:   stage_03.cpp:21:20: error: static assertion failed: stage 3 (allocator-traits): my::allocator_traits<A> needs `using pointer = ...;`.
```

`CPPATLAS_TEST(name) { body }` expands to a doctest `TEST_CASE` that calls
`body` as a function template over every name the learner writes:

```cpp
template <template <class...> class allocator, template <class...> class allocator_traits,
          template <class...> class forward_list, template <class...> class polymorphic_allocator,
          class monotonic_buffer_resource, class unsynchronized_pool_resource, class pool_options>
```

bound to the `my::` names. Inside the body those names are *dependent*, so the
compiler does not look at `l.push_front(...)` until the template is
instantiated - and `run_stage_test<cppatlas_stage_ok, Body>` only instantiates
it (`if constexpr`) when every preflight check passed.

`./cppatlas` recognises the `static assertion failed` lines and prints them as
a bullet list ("Your allocator code is missing something this stage needs").

## Rules

1. Inside `CPPATLAS_TEST` bodies always spell the subject names unqualified
   (`allocator<T>`, `allocator_traits<A>`, `forward_list<T, A>`,
   `polymorphic_allocator<T>`, `monotonic_buffer_resource`, ...), never with
   `my::` (non-dependent, compiled eagerly -> error wall). Always write both
   arguments of `forward_list<T, A>`. Helpers that take a subject must be
   templates. `my::new_delete_resource()` and `my::null_memory_resource()` exist
   in the starter (returning nullptr), so they may be called directly;
   `REQUIRE` that they are not null before using them.
2. Preflight every member the file uses, with a message that starts
   `stage N (slug):` and names the exact signature to add. CI checks that a
   starter build of stages 3-8 produces only those messages.
3. A wrong implementation must fail, not crash, hang or trip a sanitizer:
   `REQUIRE` before dereferencing, iterate lists with a bound, never ask for
   absurd sizes (ASan aborts on huge `malloc`s; use `n` values whose byte count
   wraps), check alignment with `is_aligned` before writing through a pointer.
4. Only assert what the standard guarantees - every test must pass with
   `-DUSE_STD=ON` on libstdc++ AND libc++. Block sizes, growth factors, size
   classes, chunk sizes, `pool_options` rounding and the number of upstream
   calls are unspecified: assert bounds ("at most 40 upstream calls for 20000
   allocations"), not values. `pool_options` may be rounded up, never down.
   libstdc++'s pool keeps bookkeeping for oversized blocks in an upstream
   allocation of its own, so count bytes, not calls, there.
   `std::forward_list` move assignment is not noexcept on libc++ unless the
   allocator is `std::allocator`-like; only test noexcept with `allocator<T>`.
5. Every failure explains itself: `CHECK_MESSAGE`, or `VERIFY(expect::...)`.
   End hints with `-> likely cause / fix`. Keep doctest expressions binary
   (`a == b`); compute compound conditions into a `bool` first.
6. Compare tracked elements with ints (`l.front() == 3`), not temporaries.
7. No `<random>` in tests (Homebrew LLVM 21 on the macOS 27 SDK cannot compile
   it); use a small splitmix64 as in `stage_08.cpp`.

## Support API

Headers (all included by `harness.hpp`):

| header | contents |
|---|---|
| `subject.hpp` | `<my/*.hpp>`, or `std::allocator`, `std::allocator_traits`, `std::forward_list` and `std::pmr::*` aliased into `my` under `CPPATLAS_USE_STD`; `cppatlas::testing_std` |
| `tracked.hpp` | instrumented element types, `Counts`, `CounterScope`, `ThrowOn`, `InjectedError`, `Op` |
| `diagnose.hpp` | `Verdict`, `Message`, `cppatlas::expect::*` (element-level), `VERIFY` / `REQUIRE_VERIFY` |
| `alloc_check.hpp` | the replaced global `operator new`/`delete`: leak check, `AllocWindow`, new/delete form matching |
| `alloc_fixtures.hpp` | test allocators and the `ledger` |
| `resource_fixtures.hpp` | `TrackingResource`, `BlockMap`, `DefaultResourceGuard`, `MallocAlloc`, `is_aligned`, `fixture_errors` |
| `verdicts.hpp` | allocator-level verdicts (below) |
| `preflight.hpp` | `CPPATLAS_PREFLIGHT`, `CPPATLAS_STAGE_GATE`, `CPPATLAS_TEST` |
| `trace.hpp` | optional JSON Lines trace (`CPPATLAS_TRACE=path`) |

### Test allocators (`alloc_fixtures.hpp`)

| allocator | what it is for |
|---|---|
| `MinimalAlloc<T>` | only `value_type`, `allocate`, `deallocate`, `==`: every trait takes its default |
| `TaggedAlloc<T, Tag>` | a second template argument that rebinding must keep |
| `ShortDiffAlloc<T>` | declares `difference_type = short` only (size_type must follow it) |
| `PartialAlloc<T>` | declares `size_type = unsigned short` only |
| `FullAlloc<T>` | declares everything: pointer types, short sizes, all propagation traits true, a nested `rebind` to `RebindTarget<U>`, counting `construct`/`destroy` (`full_alloc_counters()`), `max_size() == 42`, `select_on_container_copy_construction` that adds 1000 to `marker` |
| `LedgerAlloc<T, POCCA, POCMA, POCS, Select>` | stateful (`int id`, equal iff ids match), records every block in the ledger, counts `construct`/`destroy`; `Select` makes `select_on_container_copy_construction` return id `kSelectedId` (77) |
| `CountingAlloc<T>` / `SelectAlloc<T>` | `LedgerAlloc<T>` / `LedgerAlloc<T, false, false, false, true>` |

`ledger::stats()` gives `allocations deallocations constructs destroys live
errors`; `ledger::for_each_live(f)` visits each live `Entry` (`ptr n elem_size
type id`). A deallocation through an allocator with another id, with another
`n`, of another type, or of an unknown pointer is an error with a message.
After each test the wrapper reports ledger errors (`expect::ledger_clean`) and,
if nothing else failed, blocks never returned (`expect::ledger_balanced`).

### Test resources (`resource_fixtures.hpp`)

`TrackingResource r("name", limit = -1)` is a `std::pmr::memory_resource` that
takes memory from `posix_memalign` (so it is invisible to the global-allocation
counters) and checks each `deallocate(p, bytes, alignment)` against the
matching `allocate`. `allocations() deallocations() live() live_bytes()
largest_request() last() owns(p) set_limit(n) for_each_live(f)`. A block still
live when it is destroyed is reported (and freed). `is_equal` is identity.

`BlockMap m; m.add(p, bytes)` checks that `[p, p + bytes)` overlaps no live
block and fills it with a pattern; `m.remove(p)` checks the pattern and forgets
it (call it before deallocating); `m.verify_all()`. Problems go to
`fixture_errors`, which the wrapper reports after each test.

`DefaultResourceGuard g(&r)` sets `std::pmr::set_default_resource(&r)` and
restores the old one at scope exit.

### Verdicts (`cppatlas::expect`, use with `VERIFY(...)`)

Element-level (`diagnose.hpp`): `ops`, `no_element_ops`, `no_copies`,
`no_default_constructions`, `all_destroyed`, `live`, `destroyed_exactly_once`,
`lifetime_clean`, `at_most`, `allocations_freed`, `first_failure({...})`.

Allocator-level (`verdicts.hpp`):

| factory | passes when |
|---|---|
| `aligned(p, a, what, hint)` | `p` is a multiple of `a` |
| `no_global_allocations(window, what, hint)` | the `alloc_check::AllocWindow` saw no global `operator new` |
| `ledger_clean()` | no ledger errors (automatic) |
| `ledger_balanced(when)` | every ledger block was deallocated (automatic) |
| `fixtures_clean()` | no `TrackingResource` / `BlockMap` errors (automatic) |
| `new_delete_forms_match()` | every `delete` matched its `new` (automatic) |

## Allocation check

`doctest_main.cpp` replaces every global `operator new` / `operator delete`
(plain, array, nothrow, aligned, sized) with malloc-based versions that record,
on the test thread while a `CPPATLAS_TEST` body runs:

- every pointer allocated and not yet freed (reported when the body returns,
  only if the test otherwise passed);
- a monotonic allocation counter, read through `alloc_check::AllocWindow`
  ("this must make zero global allocations: everything has to come from a
  memory_resource");
- the form of each allocation: a sized `delete` must pass the size `new` was
  given, and an aligned `new` must be released by an aligned `delete` with the
  same alignment (and the other way round). ASan cannot see a mismatch here
  because the operators are replaced, so the harness reports it.

Off switch: `CPPATLAS_NO_ALLOC_CHECK=1` at run time. Inside a test body do not
open your own `alloc_check::Scope`; `selftest.cpp` shows how to test the
mechanism from a plain `TEST_CASE`.

## Trace

`CPPATLAS_TRACE=trace.jsonl ./build/debug/stage_04` (or `=-` for stderr)
writes one JSON object per element event; see the header of `trace.hpp`.

<!-- maintainer:begin -->
## Verifying a new stage file

```sh
CPPATLAS_CMAKE_ARGS=-DUSE_STD=ON ./cppatlas test --preset asan-ubsan            # must pass
CPPATLAS_CMAKE_ARGS=-DCPPATLAS_SOLUTION=ON ./cppatlas test --preset asan-ubsan  # maintainer-only
./cppatlas test --only N                                                       # starter: clean failure
CXX=g++-16 ... / CXX=/opt/homebrew/opt/llvm/bin/clang++ ...                    # libstdc++ and libc++
```

`./ci.sh` does all of this. `ctest --preset debug -L harness` runs the harness
self-test (`tests/support/selftest.cpp`, always against the standard library).
<!-- maintainer:end -->
