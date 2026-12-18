import type {
  PageTakeaway,
  PageWorkbenchContext,
} from "@/components/StudyWorkbenchContext";

export type CastId =
  | "cas"
  | "guard"
  | "deduce"
  | "tick"
  | "arch"
  | "algo"
  | "clarity"
  | "opti"
  | "pipe"
  | "eval"
  | "policy"
  | "iter"
  | "sync"
  | "link"
  | "folio"
  | "elide"
  | "asm"
  | "coro"
  | "clause"
  | "sum";

export type BeatMood = "explain" | "aha" | "warn" | "cheer";

export interface CastMember {
  id: CastId;
  name: string;
  role: string;
  motto: string;
  image: string;
  domains: readonly string[];
  topicSlug: string;
  topicTitle: string;
  sampleCode: string;
}

export interface AnimatedBeat {
  speakerId: CastId;
  listenerIds: CastId[];
  cue: string;
  speech: string;
  codePill?: string;
  mood: BeatMood;
}

export interface CastStoryboard {
  heading: string;
  castIds: CastId[];
  beats: AnimatedBeat[];
}

export const CPP_CAST: readonly CastMember[] = [
  {
    id: "cas",
    name: "CAS",
    role: "Atomics & Memory Ordering",
    motto: "Happens-before, not cache magic",
    image: "/images/cast/cas.png",
    domains: ["memory-model", "concurrency", "atomic"],
    topicSlug: "atomics-and-memory-ordering",
    topicTitle: "Atomics and memory ordering",
    sampleCode: "ready.store(true, std::memory_order::release);",
  },
  {
    id: "guard",
    name: "Guard",
    role: "Concurrency & Safety",
    motto: "Shield invariants, slay data races",
    image: "/images/cast/guard.png",
    domains: ["memory-model", "concurrency", "errors", "classes", "atomic"],
    topicSlug: "exception-safety-guarantees",
    topicTitle: "Exception safety guarantees",
    sampleCode: "std::lock_guard lock{mtx};",
  },
  {
    id: "deduce",
    name: "Deduce",
    role: "Type Deduction & Idioms",
    motto: "Read the rules before the syntax",
    image: "/images/cast/deduce.png",
    domains: ["value-semantics", "templates", "types-and-initialization", "memory-model"],
    topicSlug: "type-deduction-auto-decltype",
    topicTitle: "Type deduction: auto & decltype",
    sampleCode: "decltype(auto) fwd(auto&& x);",
  },
  {
    id: "tick",
    name: "Tick",
    role: "Constexpr & Zero-Cost",
    motto: "Benchmark at compile time",
    image: "/images/cast/tick.png",
    domains: ["expressions-and-functions", "cpp26", "types-and-initialization"],
    topicSlug: "constant-expressions",
    topicTitle: "Constant expressions",
    sampleCode: "constexpr auto lut = make_table();",
  },
  {
    id: "arch",
    name: "Arch",
    role: "Core Design & RAII",
    motto: "Tie every resource to a scope",
    image: "/images/cast/arch.png",
    domains: ["classes", "program-structure", "errors", "memory-model"],
    topicSlug: "raii-and-resource-management",
    topicTitle: "RAII and resource management",
    sampleCode: "auto file = std::make_unique<Handle>(fd);",
  },
  {
    id: "algo",
    name: "Algo",
    role: "Algorithms & Value Semantics",
    motto: "No raw loops when an algorithm fits",
    image: "/images/cast/algo.png",
    domains: ["algorithms-and-ranges", "value-semantics", "containers"],
    topicSlug: "algorithms",
    topicTitle: "Algorithms",
    sampleCode: "std::ranges::stable_partition(v, is_ready);",
  },
  {
    id: "clarity",
    name: "Clarity",
    role: "Expressive C++ & Intent",
    motto: "Write code for the next reader",
    image: "/images/cast/clarity.png",
    domains: ["classes", "errors", "types-and-initialization", "utilities"],
    topicSlug: "const-volatile-and-qualifiers",
    topicTitle: "const, volatile and qualifiers",
    sampleCode: "std::span<const std::byte> view = buf;",
  },
  {
    id: "opti",
    name: "Opti",
    role: "Compilers & Performance",
    motto: "Respect UB; feed the optimizer",
    image: "/images/cast/opti.png",
    domains: ["memory-model", "program-structure", "expressions-and-functions"],
    topicSlug: "strict-aliasing-and-undefined-behavior",
    topicTitle: "Strict aliasing and UB",
    sampleCode: "auto bits = std::bit_cast<uint32_t>(f);",
  },
  {
    id: "pipe",
    name: "Pipe",
    role: "Ranges & std::execution",
    motto: "Compose lazy pipelines, skip copies",
    image: "/images/cast/pipe.png",
    domains: ["algorithms-and-ranges", "cpp26", "concurrency"],
    topicSlug: "ranges-views-and-niebloids",
    topicTitle: "Ranges, views and niebloids",
    sampleCode: "xs | views::filter(ok) | views::take(8)",
  },
  {
    id: "eval",
    name: "Eval",
    role: "Compile-Time Wizardry",
    motto: "Run it at compile time, catch UB early",
    image: "/images/cast/eval.png",
    domains: ["templates", "cpp26", "expressions-and-functions"],
    topicSlug: "constexpr-in-cpp26",
    topicTitle: "constexpr in C++26",
    sampleCode: "consteval auto parse_schema(std::string_view);",
  },
  {
    id: "policy",
    name: "Policy",
    role: "Templates & Generic Design",
    motto: "Snap orthogonal policies together",
    image: "/images/cast/policy.png",
    domains: ["templates", "memory-model", "utilities"],
    topicSlug: "template-instantiation-and-specialization",
    topicTitle: "Template instantiation",
    sampleCode: "template <Allocator A = std::pmr::polymorphic_allocator<>>",
  },
  {
    id: "iter",
    name: "Iter",
    role: "STL & Algebraic Concepts",
    motto: "Decouple data from algorithms",
    image: "/images/cast/iter.png",
    domains: ["algorithms-and-ranges", "containers", "templates"],
    topicSlug: "iterator-categories-and-concepts",
    topicTitle: "Iterator categories & concepts",
    sampleCode: "static_assert(std::contiguous_iterator<int*>);",
  },
  {
    id: "sync",
    name: "Sync",
    role: "Threads & Synchronization",
    motto: "Coordinate threads without deadlocks",
    image: "/images/cast/sync.png",
    domains: ["concurrency", "memory-model", "atomic", "thread"],
    topicSlug: "threads-jthread-and-locks",
    topicTitle: "Threads, jthread and locks",
    sampleCode: "std::jthread worker([](std::stop_token st){ /*...*/ });",
  },
  {
    id: "link",
    name: "Link",
    role: "Linkage, ODR & Scale",
    motto: "APIs live longer than you think",
    image: "/images/cast/link.png",
    domains: ["program-structure", "utilities", "containers"],
    topicSlug: "translation-units-and-linkage",
    topicTitle: "Translation units and linkage",
    sampleCode: "export module atlas.core;",
  },
  {
    id: "folio",
    name: "Folio",
    role: "Standard Library Guide",
    motto: "Know the library contracts cold",
    image: "/images/cast/folio.png",
    domains: ["containers", "value-semantics", "types-and-initialization", "concurrency"],
    topicSlug: "containers-and-iterator-invalidation",
    topicTitle: "Containers & invalidation",
    sampleCode: "v.reserve(n); // prevent iterator invalidation",
  },
  {
    id: "elide",
    name: "Elide",
    role: "Value Categories & Lifetime",
    motto: "Zero copies beat clever moves",
    image: "/images/cast/elide.png",
    domains: ["value-semantics", "memory-model", "classes", "templates"],
    topicSlug: "copy-elision",
    topicTitle: "Copy elision",
    sampleCode: "NonMovable make() { return NonMovable{}; }",
  },
  {
    id: "asm",
    name: "Asm",
    role: "Assembly & Codegen",
    motto: "Inspect the machine instructions",
    image: "/images/cast/asm.png",
    domains: ["expressions-and-functions", "program-structure", "cpp26"],
    topicSlug: "object-layout-and-alignment",
    topicTitle: "Object layout and alignment",
    sampleCode: "alignas(64) std::atomic<int> counter{0};",
  },
  {
    id: "coro",
    name: "Coro",
    role: "Coroutines & Async",
    motto: "Suspend cleanly, resume without stack",
    image: "/images/cast/coro.png",
    domains: ["concurrency", "cpp26", "coroutine"],
    topicSlug: "coroutines",
    topicTitle: "Coroutines",
    sampleCode: "auto res = co_await async_read(sock);",
  },
  {
    id: "clause",
    name: "Clause",
    role: "ISO Rules & Constraints",
    motto: "Subsumption beats SFINAE",
    image: "/images/cast/clause.png",
    domains: ["templates", "algorithms-and-ranges", "cpp26"],
    topicSlug: "sfinae-and-concepts",
    topicTitle: "SFINAE and concepts",
    sampleCode: "template <std::sortable R> void sort(R& r);",
  },
  {
    id: "sum",
    name: "Sum",
    role: "Types & State Machines",
    motto: "Make illegal states unrepresentable",
    image: "/images/cast/sum.png",
    domains: ["utilities", "expressions-and-functions", "types-and-initialization"],
    topicSlug: "optional-variant-any",
    topicTitle: "optional, variant and any",
    sampleCode: "std::expected<Config, ParseErr> load();",
  },
] as const;

export const CAST_BY_ID: Record<CastId, CastMember> = CPP_CAST.reduce(
  (acc, member) => {
    acc[member.id] = member;
    return acc;
  },
  {} as Record<CastId, CastMember>
);

// ---------------------------------------------------------------------------
// Curated Storyboards for Flagship Topics & Core Routes
// ---------------------------------------------------------------------------

const TOPIC_STORYBOARDS: Record<string, CastStoryboard> = {
  "atomics-and-memory-ordering": {
    heading: "Explained by the Memory Model Crew",
    castIds: ["cas", "guard", "deduce", "tick"],
    beats: [
      {
        speakerId: "cas",
        listenerIds: ["guard", "deduce", "tick"],
        cue: "Release-Acquire",
        speech:
          "Release-acquire does not flush CPU caches! It draws a one-way happens-before bridge: ordinary writes before release cannot sink below it, and reads after acquire cannot hoist above it.",
        codePill: "ready.store(true, release) ──▶ ready.load(acquire)",
        mood: "explain",
      },
      {
        speakerId: "guard",
        listenerIds: ["cas", "deduce", "tick"],
        cue: "Store Buffering",
        speech:
          "Watch out: release + acquire still lets two cores read 0/0 in Store Buffering! Local store buffers let a later acquire load slip ahead of an earlier release store. Reach for seq_cst when you need one global total order.",
        codePill: "std::memory_order::seq_cst",
        mood: "warn",
      },
      {
        speakerId: "deduce",
        listenerIds: ["cas", "guard", "tick"],
        cue: "CAS Weak vs Strong",
        speech:
          "Inside a retry loop, always prefer compare_exchange_weak! On ARM/POWER LL/SC hardware, spurious failures just reload expected and loop again — compare_exchange_strong hides an extra inner loop.",
        codePill: "while (!head.compare_exchange_weak(exp, desired, release, relaxed))",
        mood: "aha",
      },
      {
        speakerId: "tick",
        listenerIds: ["cas", "guard", "deduce"],
        cue: "Preconditions",
        speech:
          "Two quick guardrails: failure memory_order can never be release or acq_rel (UB!), and big structs silently fall back to a mutex shard table unless you static_assert is_always_lock_free.",
        codePill: "static_assert(std::atomic<T>::is_always_lock_free);",
        mood: "cheer",
      },
    ],
  },
  "lock-free-programming-and-aba": {
    heading: "Lock-Free & ABA Panel",
    castIds: ["cas", "sync", "guard", "opti"],
    beats: [
      {
        speakerId: "sync",
        listenerIds: ["cas", "guard", "opti"],
        cue: "The ABA Trap",
        speech:
          "Compare-exchange only checks bit equality of the pointer. If another thread pops A, pushes B, and recycles A at the same address, CAS succeeds even though the list underneath changed!",
        codePill: "head.compare_exchange_weak(old_head, old_head->next)",
        mood: "warn",
      },
      {
        speakerId: "cas",
        listenerIds: ["sync", "guard", "opti"],
        cue: "Tagged Pointers & SMR",
        speech:
          "Defeat ABA with generation counters (packed tagged pointers) or safe memory reclamation like hazard pointers and RCU so a node is never freed while a reader still holds its address.",
        codePill: "struct TaggedPtr { Node* ptr; uint64_t tag; };",
        mood: "explain",
      },
      {
        speakerId: "guard",
        listenerIds: ["cas", "sync", "opti"],
        cue: "Progress Guarantees",
        speech:
          "Remember the hierarchy: wait-free (every thread finishes in bounded steps) > lock-free (system-wide progress) > obstruction-free. Wait-free reads are often all you need.",
        mood: "aha",
      },
      {
        speakerId: "opti",
        listenerIds: ["cas", "sync", "guard"],
        cue: "Hardware Reality",
        speech:
          "Contended atomics bounce entire 64-byte cache lines between cores. Pad independent hot atomics with hardware_destructive_interference_size so threads don't fight over false sharing.",
        codePill: "alignas(std::hardware_destructive_interference_size)",
        mood: "cheer",
      },
    ],
  },
  "value-categories": {
    heading: "Value Categories Roundtable",
    castIds: ["deduce", "elide", "folio", "arch"],
    beats: [
      {
        speakerId: "arch",
        listenerIds: ["deduce", "elide", "folio"],
        cue: "Two Axes",
        speech:
          "Every C++ expression sits on two independent axes: does it have identity (lvalue/xvalue), and can its resources be moved from (xvalue/prvalue)?",
        codePill: "glvalue = lvalue | xvalue  ·  rvalue = prvalue | xvalue",
        mood: "explain",
      },
      {
        speakerId: "deduce",
        listenerIds: ["arch", "elide", "folio"],
        cue: "Named Rvalue Refs",
        speech:
          "Classic trap: an rvalue reference parameter `T&& param` is an lvalue inside the function because it has a name! Forward it with std::move or std::forward.",
        codePill: "void f(Widget&& w) { /* w is an lvalue! */ }",
        mood: "warn",
      },
      {
        speakerId: "elide",
        listenerIds: ["arch", "deduce", "folio"],
        cue: "C++17 Prvalues",
        speech:
          "Since C++17, a prvalue is not a temporary object yet — it is an initialization recipe! Materialization only happens when you bind a reference or need an object.",
        codePill: "Widget w = make_widget(); // zero moves, direct init",
        mood: "aha",
      },
      {
        speakerId: "folio",
        listenerIds: ["arch", "deduce", "elide"],
        cue: "Lifetime Extension",
        speech:
          "Binding a `const T&` or `T&&` directly to a prvalue materializes a temporary and extends its lifetime to the reference — unless a function boundary hides it!",
        mood: "cheer",
      },
    ],
  },
  "copy-and-move": {
    heading: "Move Semantics Clinic",
    castIds: ["deduce", "folio", "elide", "algo"],
    beats: [
      {
        speakerId: "folio",
        listenerIds: ["deduce", "elide", "algo"],
        cue: "Moved-From State",
        speech:
          "std::move does not move a single byte — it is an unconditional cast to an rvalue. After moving, the source is valid-but-unspecified: safe to destroy or reassign.",
        codePill: "static_cast<T&&>(x)",
        mood: "explain",
      },
      {
        speakerId: "deduce",
        listenerIds: ["folio", "elide", "algo"],
        cue: "noexcept Matters",
        speech:
          "Mark move constructors noexcept! Otherwise std::vector::push_back falls back to copying on reallocation so it can uphold the strong exception guarantee.",
        codePill: "Buffer(Buffer&&) noexcept;",
        mood: "warn",
      },
      {
        speakerId: "elide",
        listenerIds: ["folio", "deduce", "algo"],
        cue: "Don't Move Return",
        speech:
          "Never write `return std::move(local);` for a plain local variable — it blocks NRVO! C++20/23 already treats local return values as rvalues implicitly.",
        codePill: "return result; // lets NRVO eliminate the move too",
        mood: "aha",
      },
      {
        speakerId: "algo",
        listenerIds: ["folio", "deduce", "elide"],
        cue: "Sink Parameters",
        speech:
          "When your function unconditionally takes ownership of a movable type, taking by value and moving into the member keeps the API clean with at most one move.",
        mood: "cheer",
      },
    ],
  },
  "copy-elision": {
    heading: "Zero-Copy Mechanics",
    castIds: ["elide", "asm", "deduce", "arch"],
    beats: [
      {
        speakerId: "elide",
        listenerIds: ["asm", "deduce", "arch"],
        cue: "Guaranteed Elision",
        speech:
          "Since C++17, returning a prvalue directly constructs into the caller's target slot — your type does not even need a copy or move constructor!",
        codePill: "NonMovable make() { return NonMovable{}; }",
        mood: "aha",
      },
      {
        speakerId: "asm",
        listenerIds: ["elide", "deduce", "arch"],
        cue: "NRVO",
        speech:
          "Named Return Value Optimization (NRVO) constructs a named local directly in the return slot too, though it remains an optional compiler optimization.",
        mood: "explain",
      },
      {
        speakerId: "deduce",
        listenerIds: ["elide", "asm", "arch"],
        cue: "Watch the Branches",
        speech:
          "Returning different local variables along `if / else` branches often defeats NRVO — keep a single named result object or return prvalues directly.",
        mood: "warn",
      },
    ],
  },
  coroutines: {
    heading: "Coroutines Crew",
    castIds: ["coro", "pipe", "sync", "guard"],
    beats: [
      {
        speakerId: "coro",
        listenerIds: ["pipe", "sync", "guard"],
        cue: "Suspend & Resume",
        speech:
          "A C++20 coroutine is a compiler-rewritten state machine whose local frame lives on the heap (unless HALO elides it) across co_await suspension points.",
        codePill: "co_await expr; // suspend, stash frame, resume later",
        mood: "explain",
      },
      {
        speakerId: "pipe",
        listenerIds: ["coro", "sync", "guard"],
        cue: "Symmetric Transfer",
        speech:
          "Return a std::coroutine_handle<> from await_suspend to tail-call directly into the next coroutine without growing the call stack!",
        codePill: "std::coroutine_handle<> await_suspend(handle h) noexcept",
        mood: "aha",
      },
      {
        speakerId: "guard",
        listenerIds: ["coro", "pipe", "sync"],
        cue: "Reference Lifetime",
        speech:
          "Never pass a temporary by reference into a coroutine and co_await past the caller's full-expression — dangling coroutine parameters are the #1 async footgun!",
        mood: "warn",
      },
    ],
  },
  "senders-and-receivers": {
    heading: "std::execution (C++26) Trio",
    castIds: ["pipe", "coro", "sync", "tick"],
    beats: [
      {
        speakerId: "pipe",
        listenerIds: ["coro", "sync", "tick"],
        cue: "Lazy Work Graphs",
        speech:
          "Senders describe async work lazily without allocating until connected to a receiver and started — zero heap overhead for structured concurrency!",
        codePill: "ex::just(42) | ex::then(fn) | ex::sync_wait()",
        mood: "explain",
      },
      {
        speakerId: "coro",
        listenerIds: ["pipe", "sync", "tick"],
        cue: "Three Channels",
        speech:
          "Every receiver handles three completion signals uniformly: set_value (success), set_error (failure), and set_stopped (cancellation).",
        mood: "aha",
      },
      {
        speakerId: "sync",
        listenerIds: ["pipe", "coro", "tick"],
        cue: "Structured Scopes",
        speech:
          "Because parent scopes wait for child senders to complete before exiting, lifetimes stay lexically scoped across threads.",
        mood: "cheer",
      },
    ],
  },
  "sfinae-and-concepts": {
    heading: "Concepts & Constraints Guild",
    castIds: ["clause", "deduce", "policy", "eval"],
    beats: [
      {
        speakerId: "clause",
        listenerIds: ["deduce", "policy", "eval"],
        cue: "Subsumption",
        speech:
          "Unlike std::enable_if SFINAE hacks, C++20 concepts decompose into atomic constraint conjunctions/disjunctions so the compiler knows which overload is strictly more constrained!",
        codePill: "template <std::bidirectional_iterator It>",
        mood: "explain",
      },
      {
        speakerId: "deduce",
        listenerIds: ["clause", "policy", "eval"],
        cue: "Readable Errors",
        speech:
          "A failed requires-clause stops template substitution right at the call site instead of spewing 200 lines of instantiation backtrace.",
        mood: "aha",
      },
      {
        speakerId: "policy",
        listenerIds: ["clause", "deduce", "eval"],
        cue: "Immediate Context",
        speech:
          "Both SFINAE and requires-expressions only check the immediate signature/constraint expression — errors deep inside a non-template function body are still hard errors.",
        mood: "warn",
      },
    ],
  },
  "forwarding-references-and-perfect-forwarding": {
    heading: "Perfect Forwarding Workshop",
    castIds: ["deduce", "policy", "clause", "folio"],
    beats: [
      {
        speakerId: "deduce",
        listenerIds: ["policy", "clause", "folio"],
        cue: "T&& Needs Deduction",
        speech:
          "`T&&` is a forwarding reference ONLY when `T` is being deduced! `std::vector<T>&&` or `const T&&` are plain rvalue references.",
        codePill: "template <typename T> void emplace(T&& arg);",
        mood: "explain",
      },
      {
        speakerId: "policy",
        listenerIds: ["deduce", "clause", "folio"],
        cue: "Reference Collapsing",
        speech:
          "Passing an lvalue `int` deduces `T = int&`. Reference collapsing turns `int& &&` into `int&`, while an rvalue `int` leaves `T = int` so `T&&` stays `int&&`.",
        codePill: "(& + && -> &) · (&& + && -> &&)",
        mood: "aha",
      },
      {
        speakerId: "folio",
        listenerIds: ["deduce", "policy", "clause"],
        cue: "Greedy Overload",
        speech:
          "Be careful overloading on `template <typename T> Foo(T&&)`: it greedily beats copy constructors for non-const lvalues unless constrained with a concept!",
        mood: "warn",
      },
    ],
  },
  "ranges-views-and-niebloids": {
    heading: "Ranges & Iterators Crew",
    castIds: ["pipe", "iter", "algo", "clause"],
    beats: [
      {
        speakerId: "iter",
        listenerIds: ["pipe", "algo", "clause"],
        cue: "Iterators + Sentinels",
        speech:
          "Algorithms decouple data structures from operations. C++20 ranges generalize end-iterators into sentinels, supporting null-terminated strings and infinite streams cleanly.",
        mood: "explain",
      },
      {
        speakerId: "pipe",
        listenerIds: ["iter", "algo", "clause"],
        cue: "Lazy Views",
        speech:
          "Views compose with `|` in O(1) without allocating intermediate vectors — elements are transformed on demand as you iterate.",
        codePill: "nums | views::filter(even) | views::take(5)",
        mood: "aha",
      },
      {
        speakerId: "clause",
        listenerIds: ["pipe", "iter", "algo"],
        cue: "Niebloids",
        speech:
          "CPOs and niebloids (`std::ranges::sort`) are function objects rather than ADL-prone free functions, preventing accidental hijacking.",
        mood: "cheer",
      },
    ],
  },
  "constant-expressions": {
    heading: "Compile-Time Crew",
    castIds: ["tick", "eval", "asm", "sum"],
    beats: [
      {
        speakerId: "tick",
        listenerIds: ["eval", "asm", "sum"],
        cue: "Zero-Cost Runtime",
        speech:
          "Marking functions constexpr lets the compiler evaluate lookup tables, parsers, and invariants at compile time — shipping pure constants in the binary.",
        codePill: "constexpr auto table = build_lookup();",
        mood: "explain",
      },
      {
        speakerId: "eval",
        listenerIds: ["tick", "asm", "sum"],
        cue: "UB Detector",
        speech:
          "Best secret weapon in C++: constant evaluation rejects undefined behavior as a compile-time error! Test tricky logic inside `static_assert` or `consteval`.",
        codePill: "consteval int checked_parse(std::string_view s);",
        mood: "aha",
      },
      {
        speakerId: "asm",
        listenerIds: ["tick", "eval", "sum"],
        cue: "Inspect the Assembly",
        speech:
          "`constexpr` allows compile-time evaluation; `constinit` guarantees static initialization without the static-init-order fiasco; `consteval` forces compile-time only.",
        mood: "cheer",
      },
    ],
  },
  "raii-and-resource-management": {
    heading: "RAII & Ownership Council",
    castIds: ["arch", "clarity", "guard", "elide"],
    beats: [
      {
        speakerId: "arch",
        listenerIds: ["clarity", "guard", "elide"],
        cue: "Scope = Lifetime",
        speech:
          "Tie every resource (memory, file handle, mutex lock, socket) to an object's scope. Destructors run deterministically on every return or exception unwind.",
        codePill: "std::lock_guard guard{mtx};",
        mood: "explain",
      },
      {
        speakerId: "clarity",
        listenerIds: ["arch", "guard", "elide"],
        cue: "Rule of Zero",
        speech:
          "Prefer the Rule of Zero: compose standard smart pointers and containers so you write zero custom destructors, copy ops, or move ops.",
        mood: "aha",
      },
      {
        speakerId: "guard",
        listenerIds: ["arch", "clarity", "elide"],
        cue: "Single-Owner Default",
        speech:
          "Default to values or `std::unique_ptr` via `std::make_unique`; reach for `std::shared_ptr` only when lifetime is genuinely shared.",
        codePill: "auto p = std::make_unique<Session>(cfg);",
        mood: "cheer",
      },
    ],
  },
};

const ROUTE_STORYBOARDS: Record<string, CastStoryboard> = {
  "/": {
    heading: "Meet the 20 C++ Atlas Guides",
    castIds: ["arch", "cas", "deduce", "tick"],
    beats: [
      {
        speakerId: "arch",
        listenerIds: ["cas", "deduce", "tick"],
        cue: "Mental Models First",
        speech:
          "Welcome to C++ Atlas! Pick any island on the map — from value categories and RAII to lock-free memory ordering — and study with interactive memory visualizers.",
        mood: "cheer",
      },
      {
        speakerId: "cas",
        listenerIds: ["arch", "deduce", "tick"],
        cue: "Zero-Hop Previews",
        speech:
          "Hover any std:: symbol or reference link anywhere in an article for instant syntax + summary popups, or hit ⌘B to dock the full reference right beside your reading.",
        codePill: "⌘B · Reference + Wiki + Ask AI",
        mood: "explain",
      },
      {
        speakerId: "deduce",
        listenerIds: ["arch", "cas", "tick"],
        cue: "Highlight & Ask",
        speech:
          "Stuck comparing two overloads like compare_exchange_weak and compare_exchange_strong? Highlight them in the text and click Ask AI — it attaches your exact selection automatically.",
        mood: "aha",
      },
      {
        speakerId: "tick",
        listenerIds: ["arch", "cas", "deduce"],
        cue: "Verify with Compilers",
        speech:
          "Every tricky quiz snippet is checked against GCC and Clang, with Socratic tutoring and spaced review ready whenever a rule trips you up.",
        mood: "cheer",
      },
    ],
  },
  "/quiz": {
    heading: "Standard-Lawyer Quiz Corner",
    castIds: ["deduce", "opti", "elide", "link"],
    beats: [
      {
        speakerId: "deduce",
        listenerIds: ["opti", "elide", "link"],
        cue: "Predict Before Running",
        speech:
          "Read each snippet like a code reviewer: spot the exact line where lifetime, overload resolution, or memory ordering silently breaks.",
        mood: "explain",
      },
      {
        speakerId: "opti",
        listenerIds: ["deduce", "elide", "link"],
        cue: "UB ≠ Crash",
        speech:
          "Never trust what -O0 happens to print on your machine! Undefined behavior gives the optimizer permission to assume that path never happens.",
        mood: "warn",
      },
      {
        speakerId: "elide",
        listenerIds: ["deduce", "opti", "link"],
        cue: "Dig Deeper",
        speech:
          "Hit 'Walk me through this with AI' on any answer card if you want a step-by-step execution trace tailored to the option you picked.",
        mood: "aha",
      },
    ],
  },
  "/maps": {
    heading: "Curriculum Cartographers",
    castIds: ["arch", "iter", "link", "clarity"],
    beats: [
      {
        speakerId: "arch",
        listenerIds: ["iter", "link", "clarity"],
        cue: "13 Connected Islands",
        speech:
          "Every topic builds on prerequisite foundations — follow the sea routes from object lifetime and evaluation order straight into atomics and C++26 execution.",
        mood: "explain",
      },
      {
        speakerId: "clarity",
        listenerIds: ["arch", "iter", "link"],
        cue: "Pick Your Depth",
        speech:
          "Zoom into any island to inspect prerequisites, unlocked topics, and interactive memory debuggers.",
        mood: "cheer",
      },
    ],
  },
  "/build": {
    heading: "Systems Lab Mentors",
    castIds: ["asm", "opti", "coro", "policy"],
    beats: [
      {
        speakerId: "asm",
        listenerIds: ["opti", "coro", "policy"],
        cue: "Build from Scratch",
        speech:
          "Nothing cements std::vector, allocators, coroutines, or std::execution like writing your own and running it under AddressSanitizer and UBSan.",
        mood: "explain",
      },
      {
        speakerId: "opti",
        listenerIds: ["asm", "coro", "policy"],
        cue: "Sanitizers Don't Lie",
        speech:
          "Test every edge case: self-move, exception mid-reallocation, aligned allocations, and cross-thread cancellation.",
        mood: "warn",
      },
    ],
  },
  "/tutor": {
    heading: "Socratic Coaching Team",
    castIds: ["clarity", "deduce", "cas", "sum"],
    beats: [
      {
        speakerId: "clarity",
        listenerIds: ["deduce", "cas", "sum"],
        cue: "Active Recall",
        speech:
          "Instead of dumping a wall of text, the Socratic tutor probes what you already know, diagnoses gaps, and guides you to derive the rule yourself.",
        mood: "explain",
      },
      {
        speakerId: "sum",
        listenerIds: ["clarity", "deduce", "cas"],
        cue: "Zero-to-Independent",
        speech:
          "Level up each skill bar from diagnostic check to independent mastery across all 115 topics.",
        mood: "cheer",
      },
    ],
  },
  "/w/cpp": {
    heading: "cppreference Offline Librarians",
    castIds: ["folio", "iter", "clause", "link"],
    beats: [
      {
        speakerId: "folio",
        listenerIds: ["iter", "clause", "link"],
        cue: "6,000+ Offline Pages",
        speech:
          "Browse the complete C++ reference offline with restyled declaration panels, revision diffs, and instant hover previews on cross-links.",
        mood: "explain",
      },
      {
        speakerId: "clause",
        listenerIds: ["folio", "iter", "link"],
        cue: "Zero-Hop Reading",
        speech:
          "Press ⌘B anytime to keep a reference card pinned on the right while reading a study topic or solving quizzes on the left.",
        codePill: "⌘B · Pin Reference",
        mood: "aha",
      },
    ],
  },
  "/w/c": {
    heading: "C Standard Reference Desk",
    castIds: ["opti", "asm", "sync", "link"],
    beats: [
      {
        speakerId: "opti",
        listenerIds: ["asm", "sync", "link"],
        cue: "C Foundations",
        speech:
          "C's memory model, strict aliasing, integer promotion rules, and atomics underpin C++'s low-level abstractions — inspect the exact signatures here.",
        mood: "explain",
      },
      {
        speakerId: "asm",
        listenerIds: ["opti", "sync", "link"],
        cue: "Try in Explorer",
        speech:
          "Click Compiler Explorer on any code block to watch how GCC and Clang lower C idioms directly to assembly.",
        mood: "cheer",
      },
    ],
  },
};

const TRACK_CAST_POOLS: Record<string, CastId[]> = {
  "program-structure": ["arch", "link", "opti", "asm"],
  "types-and-initialization": ["deduce", "folio", "sum", "clarity"],
  "value-semantics": ["deduce", "elide", "folio", "algo"],
  "expressions-and-functions": ["tick", "asm", "sum", "opti"],
  classes: ["arch", "clarity", "guard", "elide"],
  templates: ["clause", "policy", "eval", "deduce"],
  errors: ["guard", "arch", "clarity", "sum"],
  "memory-model": ["cas", "guard", "opti", "elide"],
  concurrency: ["sync", "cas", "coro", "guard"],
  containers: ["folio", "iter", "algo", "link"],
  "algorithms-and-ranges": ["pipe", "iter", "algo", "clause"],
  utilities: ["sum", "folio", "clarity", "policy"],
  cpp26: ["eval", "pipe", "clause", "tick"],
};

const CPPRef_DOMAIN_POOLS: Record<string, CastId[]> = {
  atomic: ["cas", "guard", "sync", "tick"],
  thread: ["sync", "cas", "coro", "guard"],
  coroutine: ["coro", "pipe", "sync", "guard"],
  container: ["folio", "iter", "algo", "link"],
  algorithm: ["iter", "algo", "pipe", "clause"],
  ranges: ["pipe", "clause", "iter", "algo"],
  memory: ["arch", "guard", "elide", "policy"],
  language: ["arch", "deduce", "opti", "elide"],
  utility: ["sum", "folio", "tick", "clarity"],
  string: ["folio", "clarity", "link", "sum"],
  concepts: ["clause", "deduce", "eval", "policy"],
  chrono: ["tick", "folio", "sum", "link"],
  numeric: ["iter", "tick", "opti", "sum"],
  io: ["folio", "clarity", "link", "arch"],
  error: ["guard", "clarity", "sum", "arch"],
  header: ["link", "folio", "arch", "asm"],
};

function stableHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickRotatingCast(seed: string): CastId[] {
  const idx = stableHash(seed) % CPP_CAST.length;
  const picks: CastId[] = [];
  for (let offset = 0; offset < 4; offset++) {
    picks.push(CPP_CAST[(idx + offset * 5) % CPP_CAST.length].id);
  }
  return picks;
}

function selectCastForPage(input: {
  pathname: string;
  trackId?: string;
}): CastId[] {
  if (input.trackId && TRACK_CAST_POOLS[input.trackId]) {
    return TRACK_CAST_POOLS[input.trackId];
  }
  if (input.pathname.startsWith("/w/cpp/") || input.pathname.startsWith("/w/c/")) {
    const seg = input.pathname.split("/")[3] ?? "";
    if (CPPRef_DOMAIN_POOLS[seg]) {
      return CPPRef_DOMAIN_POOLS[seg];
    }
  }
  if (input.pathname.startsWith("/build")) {
    return ["asm", "opti", "coro", "policy"];
  }
  if (input.pathname.startsWith("/notes")) {
    return ["link", "clarity", "asm", "pipe"];
  }
  if (input.pathname.startsWith("/standards")) {
    return ["arch", "clause", "eval", "tick"];
  }
  return pickRotatingCast(input.pathname || "/");
}

function trimSentence(raw: string, maxLen = 210): string {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLen) return cleaned;
  const cut = cleaned.slice(0, maxLen - 1);
  const space = cut.lastIndexOf(" ");
  return (space > 80 ? cut.slice(0, space) : cut) + "…";
}

export interface ResolveCastInput {
  pathname: string;
  pageContext?: PageWorkbenchContext | null;
  topicSlug?: string;
  trackId?: string;
  title?: string;
  summary?: string;
  clauses?: string[];
  takeaways?: PageTakeaway[];
}

export function resolveCastStoryboard(input: ResolveCastInput): CastStoryboard {
  const pathname = input.pathname || "/";

  const slug =
    input.topicSlug ??
    (pathname.startsWith("/topics/") && pathname !== "/topics"
      ? pathname.slice("/topics/".length).split("/")[0]
      : undefined);

  if (slug && TOPIC_STORYBOARDS[slug]) {
    return TOPIC_STORYBOARDS[slug];
  }

  if (ROUTE_STORYBOARDS[pathname]) {
    return ROUTE_STORYBOARDS[pathname];
  }

  const aiCtx = input.pageContext?.aiContext;
  const title = input.title || aiCtx?.title || "C++ Atlas";
  const summary = input.summary || aiCtx?.subtitle || "";
  const trackId = input.trackId || aiCtx?.trackId;
  const clauses = input.clauses ?? input.pageContext?.clauses ?? [];
  const takeaways = input.takeaways ?? input.pageContext?.keyTakeaways ?? [];

  const castIds = selectCastForPage({ pathname, trackId });
  const [c0, c1, c2, c3] = castIds;

  const mental = takeaways.find((t) => t.kind === "mental-model");
  const pitfall = takeaways.find((t) => t.kind === "pitfall");
  const remember = takeaways.find((t) => t.kind === "remember");

  const beats: AnimatedBeat[] = [
    {
      speakerId: c0,
      listenerIds: [c1, c2, c3],
      cue: "Core Idea",
      speech: mental
        ? trimSentence(mental.text)
        : summary
          ? trimSentence(`${title}: ${summary}`)
          : `Let's unpack ${title} — focus on the invariants and exact standard guarantees rather than guesses.`,
      codePill: clauses[0],
      mood: "explain",
    },
    {
      speakerId: c1,
      listenerIds: [c0, c2, c3],
      cue: pitfall ? "Watch Out" : "Key Rule",
      speech: pitfall
        ? trimSentence(pitfall.text)
        : remember
          ? trimSentence(remember.text)
          : `Hover any std:: symbol or reference link on this page for instant syntax popups, or press ⌘B to inspect it side-by-side.`,
      mood: pitfall ? "warn" : "aha",
    },
    {
      speakerId: c2,
      listenerIds: [c0, c1, c3],
      cue: "Zero-Hop Study",
      speech: remember && pitfall
        ? trimSentence(remember.text)
        : `Highlight any tricky phrase or code line about ${title} and click Ask AI — it automatically uses your highlighted text!`,
      codePill: clauses[1] ?? "Highlight → Ask AI · ⌘B",
      mood: "cheer",
    },
  ];

  return {
    heading: `Miniature C++ Crew on ${title}`,
    castIds,
    beats,
  };
}

/**
 * Picks a deterministic miniature C++ guide for an inline article callout,
 * recap section, or quiz card. When `slotIndex` is provided, consecutive slots
 * rotate cleanly through distinct members of the topic's cast pool.
 */
export function pickCastMemberForSlot(input: {
  seed: string;
  trackId?: string;
  topicSlug?: string;
  slotIndex?: number;
}): CastMember {
  const poolIds: readonly CastId[] =
    (input.topicSlug && TOPIC_STORYBOARDS[input.topicSlug]?.castIds) ||
    (input.trackId && TRACK_CAST_POOLS[input.trackId]) ||
    CPP_CAST.map((m) => m.id);

  const idx =
    input.slotIndex !== undefined
      ? Math.abs(input.slotIndex) % poolIds.length
      : stableHash(input.seed) % poolIds.length;

  return CAST_BY_ID[poolIds[idx]];
}
