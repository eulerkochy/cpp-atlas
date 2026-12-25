import type { QuizQuestion } from "@/types/cpp";

export type HftPatternId =
  | "move-and-noexcept"
  | "memory-ordering"
  | "cache-line-geometry"
  | "lock-free-and-aba"
  | "wire-parsing-and-aliasing"
  | "static-dispatch"
  | "zero-allocation-arenas"
  | "forwarding-and-abi"
  | "flat-containers-and-invalidation"
  | "dangling-views-and-lifetimes"
  | "compile-time-and-consteval"
  | "error-handling-zero-exception"
  | "bitwise-and-simd"
  | "time-tsc-and-determinism"
  | "spinlocks-and-os-bypass"
  | "lambdas-coroutines-and-captures";

export type HftInterviewStage = "Phone Screen" | "Onsite Loop" | "Desk Lead";

export interface HftSignalItem {
  cue: string;
  probe: string;
}

export interface HftSchematicStep {
  label: string;
  detail: string;
  tag?: string;
}

export interface HftSchematicLane {
  title: string;
  subtitle: string;
  latencyLabel: string;
  tone: "trap" | "hft";
  steps: HftSchematicStep[];
}

export interface HftSchematicData {
  title: string;
  archBadge: string;
  lanes: [HftSchematicLane, HftSchematicLane];
  invariant: string;
}

export interface HftCostRow {
  dimension: string;
  naive: string;
  pattern: string;
  impact: string;
}

export interface HftRelatedTopic {
  slug: string;
  title: string;
}

export interface HftCppRefLink {
  path: string;
  label: string;
}

export interface HftSignalCheatRow {
  id: string;
  promptCue: string;
  symptom: string;
  patternId: HftPatternId;
  patternNumber: number;
  patternShortTitle: string;
  quickRule: string;
}

export interface HftInterviewPattern {
  id: HftPatternId;
  number: number;
  partTitle: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  domain: string;
  minutes: number;
  clauses: string[];
  signals: HftSignalItem[];
  mentalModel: string[];
  schematic: HftSchematicData;
  blueprint: {
    caption: string;
    code: string;
    invariants: string[];
  };
  costProfile: HftCostRow[];
  studyTopics: HftRelatedTopic[];
  cpprefLinks: HftCppRefLink[];
  drills: QuizQuestion[];
}

export const HFT_INTERVIEW_PATTERNS: HftInterviewPattern[] = [
  {
    id: "move-and-noexcept",
    number: 1,
    partTitle: "Core memory model & concurrency",
    title: "Move Semantics, Value Categories & noexcept Contracts",
    shortTitle: "Move & noexcept",
    subtitle:
      "When std::move silently deep-copies, why missing noexcept destroys vector reallocation latency, and how manual moves sabotage NRVO.",
    domain: "Value Semantics",
    minutes: 12,
    clauses: [
      "[class.copy.ctor]",
      "[class.copy.elision]",
      "[vector.modifiers]",
      "[basic.lval]",
    ],
    signals: [
      {
        cue: "Interviewer writes a custom buffer, order payload, or container wrapper and asks what happens during `std::vector::push_back` growth.",
        probe:
          "Checking whether you know `std::move_if_noexcept` inspects `std::is_nothrow_move_constructible_v<T>` to uphold the strong exception guarantee.",
      },
      {
        cue: "Code mixes `const` locals, `std::move`, or `return std::move(local);` inside a latency-sensitive factory or message builder.",
        probe:
          "Testing whether you separate expression value category from type qualifiers and know when `std::move` disables NRVO.",
      },
      {
        cue: "A class defines a destructor or copy constructor to log/audit resources, then gets stored inside standard containers.",
        probe:
          "Probing implicit move suppression rules and why defaulted vs user-declared special members change both copies and ABI.",
      },
    ],
    mentalModel: [
      "`std::move` never moves a single byte at runtime. It is an unconditional compile-time cast (`static_cast<std::remove_reference_t<T>&&>(x)`) that turns an expression into an xvalue. If the object is `const`, the result is `const T&&`, which binds cleanly to `const T&` and silently invokes the copy constructor with zero compiler diagnostics.",
      "When `std::vector` grows its backing array, it must satisfy the strong exception guarantee: if moving element `k` throws halfway through, the original buffer must remain intact. Rather than risking a half-gutted source array, libstdc++ and libc++ call `std::move_if_noexcept`, which chooses a copy constructor whenever the move constructor is not `noexcept` (and a copy constructor exists).",
      "On return statements, Named Return Value Optimization (NRVO) applies only when the operand is an id-expression naming an automatic local object of compatible type. Writing `return std::move(ticket);` turns the operand into a function-call xvalue expression, legally forbidding NRVO and forcing a move constructor call where `return ticket;` could construct directly in the caller's slot.",
    ],
    schematic: {
      title: "vector-growth-dispatch.svg",
      archBadge: "ISO C++23 / Strong Exception Guarantee",
      lanes: [
        {
          title: "Trap: Move constructor omits noexcept",
          subtitle: "Fallback triggered inside std::move_if_noexcept",
          latencyLabel: "O(N) heap copies",
          tone: "trap",
          steps: [
            {
              label: "push_back triggers reallocation",
              detail: "New 2x buffer allocated; existing N elements must transfer.",
            },
            {
              label: "is_nothrow_move_constructible_v<T> == false",
              detail: "Copy ctor exists, so library cannot risk throwing mid-move.",
              tag: "fallback",
            },
            {
              label: "Copy constructor runs N times",
              detail: "Fresh malloc + memcpy per payload; p99 tail latency spikes.",
            },
          ],
        },
        {
          title: "HFT Pattern: noexcept move + NRVO",
          subtitle: "Pointer transfer without allocations or copy elision",
          latencyLabel: "O(N) ptr steals / 0 on NRVO",
          tone: "hft",
          steps: [
            {
              label: "Move ctor/assign marked noexcept",
              detail: "std::exchange transfers ownership and nulls source handle.",
              tag: "noexcept",
            },
            {
              label: "static_assert verified at compile time",
              detail: "Prevents regressions when future fields are added to struct.",
            },
            {
              label: "Vector steals buffers; return ticket elides",
              detail: "Zero deep copies on growth and zero moves on factory return.",
            },
          ],
        },
      ],
      invariant:
        "Invariant: noexcept on move operations is a library-level dispatch contract, not just a codegen hint. Return local objects bare so NRVO and C++23 implicit move both work.",
    },
    blueprint: {
      caption: "order_payload.hpp",
      code: `#include <cstddef>
#include <type_traits>
#include <utility>

class OrderPayload {
public:
    explicit OrderPayload(std::size_t n = 0)
        : data_(n ? new std::byte[n] : nullptr), size_(n) {}

    ~OrderPayload() { delete[] data_; }

    OrderPayload(const OrderPayload& other)
        : data_(other.size_ ? new std::byte[other.size_] : nullptr),
          size_(other.size_) {
        for (std::size_t i = 0; i < size_; ++i) data_[i] = other.data_[i];
    }

    OrderPayload& operator=(const OrderPayload& other) {
        if (this != &other) {
            OrderPayload tmp(other);
            swap(tmp);
        }
        return *this;
    }

    OrderPayload(OrderPayload&& other) noexcept
        : data_(std::exchange(other.data_, nullptr)),
          size_(std::exchange(other.size_, 0)) {}

    OrderPayload& operator=(OrderPayload&& other) noexcept {
        if (this != &other) {
            delete[] data_;
            data_ = std::exchange(other.data_, nullptr);
            size_ = std::exchange(other.size_, 0);
        }
        return *this;
    }

    void swap(OrderPayload& other) noexcept {
        std::swap(data_, other.data_);
        std::swap(size_, other.size_);
    }

    // Ref-qualifiers let rvalue callers steal the raw buffer safely.
    const std::byte* data() const& noexcept { return data_; }
    std::byte* release() && noexcept {
        size_ = 0;
        return std::exchange(data_, nullptr);
    }

private:
    std::byte* data_ = nullptr;
    std::size_t size_ = 0;
};

static_assert(std::is_nothrow_move_constructible_v<OrderPayload>);
static_assert(std::is_nothrow_move_assignable_v<OrderPayload>);

inline OrderPayload make_payload(std::size_t n) {
    OrderPayload p(n);
    return p; // Eligible for NRVO; implicit move if elision is skipped.
}`,
      invariants: [
        "Pair every owning move constructor and move assignment operator with `noexcept` and guard it with `static_assert`.",
        "Use `std::exchange` to leave the moved-from object in a valid, destructible empty state.",
        "Never wrap a local return value in `std::move(p)`; return `p` directly so NRVO can construct in the caller's stack frame.",
        "Avoid marking local owning values `const` if you intend to move from them later in the same scope.",
      ],
    },
    costProfile: [
      {
        dimension: "std::vector reallocation (10k elements)",
        naive: "10k deep copies if move is not noexcept",
        pattern: "10k pointer swaps via noexcept move",
        impact: "Eliminates malloc burst on book resize",
      },
      {
        dimension: "Returning a local builder object",
        naive: "return std::move(x) forces move ctor",
        pattern: "return x enables NRVO (0 moves/copies)",
        impact: "Removes constructor + destructor call pair",
      },
      {
        dimension: "Moving from a const object",
        naive: "std::move(const_obj) silently copies",
        pattern: "Non-const local or pass-by-value sink",
        impact: "Prevents silent O(N) copy in hot path",
      },
    ],
    studyTopics: [
      { slug: "value-categories", title: "Value categories" },
      { slug: "copy-and-move", title: "Copy and move" },
      { slug: "copy-elision", title: "Copy elision" },
      { slug: "noexcept", title: "noexcept" },
    ],
    cpprefLinks: [
      { path: "utility/move", label: "std::move" },
      { path: "utility/move_if_noexcept", label: "std::move_if_noexcept" },
      { path: "language/value_category", label: "Value categories" },
      { path: "language/copy_elision", label: "Copy elision" },
    ],
    drills: [
      {
        id: "hft-move-const-trap",
        companionId: "move-and-forwarding",
        canonicalPath: "utility/move",
        topicSlug: "copy-and-move",
        topicTitle: "Copy and move",
        trapLevel: "subtle",
        difficultyLabel: "Phone Screen",
        standardClause: "[class.copy.ctor]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=move-and-noexcept#trap-hft-move-const-trap",
        linkLabel: "Pattern 1 · Move & noexcept",
        prompt:
          "You profile a trade-capture service and see a heap allocation on `auto queued = std::move(order);`. No compiler warning was emitted. Which overload actually runs?",
        code: `#include <cstddef>
#include <utility>

struct Order {
    std::byte* buf = nullptr;
    Order() = default;
    Order(const Order&) { /* deep copy */ }
    Order(Order&& other) noexcept : buf(std::exchange(other.buf, nullptr)) {}
};

Order submit() {
    const Order order{};
    auto queued = std::move(order);
    return queued;
}`,
        options: [
          "The move constructor `Order(Order&&)` runs because `std::move` casts away `const`",
          "The copy constructor `Order(const Order&)` runs because `std::move(order)` yields `const Order&&`, which cannot bind to `Order&&`",
          "The snippet is ill-formed because `std::move` rejects `const` objects",
          "NRVO elides both copy and move for `queued`",
        ],
        correctIndex: 1,
        explanation:
          "`std::move` preserves cv-qualifiers and returns `const Order&&`. An rvalue reference to non-const (`Order&&`) cannot bind to a `const` xvalue, so overload resolution silently selects `Order(const Order&)` which accepts `const Order&&`. Drop `const` on `order` if you intend to transfer ownership out of it.",
      },
      {
        id: "hft-move-noexcept-vector",
        companionId: "move-and-forwarding",
        canonicalPath: "utility/move_if_noexcept",
        topicSlug: "noexcept",
        topicTitle: "noexcept",
        trapLevel: "standard-lawyer",
        difficultyLabel: "Onsite Loop",
        standardClause: "[vector.modifiers]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=move-and-noexcept#trap-hft-move-noexcept-vector",
        linkLabel: "Pattern 1 · Move & noexcept",
        prompt:
          "A `std::vector<BookLevel>` doubles its capacity during `push_back`. `BookLevel` has a user-declared move constructor that never throws in practice, plus a copy constructor. What happens during reallocation?",
        code: `#include <cstddef>
#include <utility>
#include <vector>

struct BookLevel {
    std::size_t id = 0;
    int copies = 0;
    BookLevel() = default;
    BookLevel(const BookLevel& o) : id(o.id), copies(o.copies + 1) {}
    BookLevel(BookLevel&& o) : id(std::exchange(o.id, 0)), copies(o.copies) {}
};

void grow(std::vector<BookLevel>& levels) {
    levels.push_back(BookLevel{});
}`,
        options: [
          "The compiler proves the move body cannot throw and calls `BookLevel(BookLevel&&)`",
          "`std::vector` calls the move constructor unconditionally in C++23",
          "`std::vector` falls back to `BookLevel(const BookLevel&)` via `std::move_if_noexcept` to preserve the strong exception guarantee",
          "Reallocation becomes ill-formed because the move constructor lacks `noexcept`",
        ],
        correctIndex: 2,
        explanation:
          "Standard library containers do not inspect the body of a move constructor; they check the `noexcept` trait `std::is_nothrow_move_constructible_v<BookLevel>`. Because `BookLevel(BookLevel&&)` is potentially throwing and a copy constructor is available, `std::move_if_noexcept` returns a `const BookLevel&`, forcing an O(N) deep-copy fallback on every reallocation. Mark move constructors `noexcept` (and assert it).",
      },
      {
        id: "hft-move-nrvo-sabotage",
        companionId: "value-categories",
        canonicalPath: "language/copy_elision",
        topicSlug: "copy-elision",
        topicTitle: "Copy elision",
        trapLevel: "cppcon-stage",
        difficultyLabel: "Desk Lead",
        standardClause: "[class.copy.elision]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=move-and-noexcept#trap-hft-move-nrvo-sabotage",
        linkLabel: "Pattern 1 · Move & noexcept",
        prompt:
          "A reviewer suggests changing `return ticket;` to `return std::move(ticket);` to guarantee a move instead of a copy. In C++23, what is the actual effect?",
        code: `#include <array>
#include <utility>

struct Ticket {
    std::array<double, 16> legs{};
    Ticket() = default;
    Ticket(const Ticket&) = default;
    Ticket(Ticket&&) noexcept = default;
};

Ticket build_ticket() {
    Ticket ticket{};
    return std::move(ticket); // vs: return ticket;
}`,
        options: [
          "It guarantees zero-cost construction directly in the caller's stack frame",
          "It prevents NRVO because `std::move(ticket)` is a function-call expression, not the name of a local variable, forcing a move where `return ticket;` could elide it completely",
          "It is identical to `return ticket;` in C++23 because compilers always elide `std::move` on return",
          "It makes the function ill-formed under `-std=c++23`",
        ],
        correctIndex: 1,
        explanation:
          "Under `[class.copy.elision]/1`, NRVO is permitted only when the `return` operand is the name of a non-volatile automatic local object (not a call expression). `return std::move(ticket);` turns the operand into an xvalue call result, banning NRVO and forcing a 128-byte move. With bare `return ticket;`, the compiler can construct `ticket` directly in the caller's slot—and if NRVO is not applied, C++23 implicit move still selects the move constructor automatically.",
      },
      {
        id: "hft-move-dtor-suppresses-move",
        companionId: "move-and-forwarding",
        canonicalPath: "utility/move",
        topicSlug: "copy-and-move",
        topicTitle: "Copy and move",
        trapLevel: "cppcon-stage",
        difficultyLabel: "Desk Lead",
        standardClause: "[class.copy.ctor]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=move-and-noexcept#trap-hft-move-dtor-suppresses-move",
        linkLabel: "Pattern 1 · Move & noexcept",
        prompt:
          "A colleague adds an empty destructor `~OrderSlot() = default;` to `OrderSlot` for logging/auditing, then calls `std::move(slot)`. What silently changes?",
        code: `#include <utility>
#include <vector>

struct OrderSlot {
    std::vector<int> fills;
    ~OrderSlot() = default; // user-declared destructor!
};

OrderSlot transfer(OrderSlot slot) {
    OrderSlot next = std::move(slot);
    return next;
}`,
        options: [
          "Nothing: `= default` on a destructor preserves implicit move constructor generation",
          "The user-declared destructor suppresses implicit generation of both move constructor and move assignment (`[class.copy.ctor]/8`), while the deprecated implicit copy constructor remains—so `std::move(slot)` compiles cleanly and silently deep-copies `fills`",
          "The snippet becomes ill-formed because `std::move` requires a user-declared move constructor",
          "`fills` is moved via `memcpy` regardless of special member declarations",
        ],
        correctIndex: 1,
        explanation:
          "Under `[class.copy.ctor]/8`, declaring a destructor (even `= default;`) prevents the compiler from implicitly declaring a move constructor or move assignment operator. Because a copy constructor is still implicitly declared, `std::move(slot)` binds to `OrderSlot(const OrderSlot&)` and silently allocates a fresh `std::vector` buffer. Follow the Rule of Zero (omit the destructor) or explicitly declare `OrderSlot(OrderSlot&&) = default;`.",
      },
    ],
  },
  {
    id: "memory-ordering",
    number: 2,
    partTitle: "Core memory model & concurrency",
    title: "Memory Ordering, Store Buffers & Acquire-Release",
    shortTitle: "Memory ordering",
    subtitle:
      "Why relaxed flags pass x86 tests while causing UB, why acquire-release fails Dekker store-buffering on x86-TSO, and conditional fence wins on ARM64.",
    domain: "Concurrency & Atomics",
    minutes: 15,
    clauses: ["[intro.races]", "[atomics.order]", "[atomics.fences]"],
    signals: [
      {
        cue: "Two threads share a payload plus a boolean/sequence counter, and the candidate chooses `memory_order_relaxed` or says 'x86 handles it'.",
        probe:
          "Testing happens-before edges under the ISO C++ memory model, compiler reordering at `-O3`, and weak ARM64 execution.",
      },
      {
        cue: "A classic two-variable litmus test (`x = 1; r1 = y;` || `y = 1; r2 = x;`) appears on the whiteboard.",
        probe:
          "Probing whether you know x86-TSO still allows StoreLoad reordering via private CPU store buffers unless `seq_cst` or an `mfence`/locked instruction drains them.",
      },
      {
        cue: "Interviewer asks for a single-writer, multi-reader market-data snapshot (Seqlock) without mutexes.",
        probe:
          "Checking whether you avoid ISO C++ data races on reader payload loads during torn writes (using atomic word loads + acquire fence).",
      },
    ],
    mentalModel: [
      "The C++ memory model is a contract between you, the optimizer, and the silicon. Even on strongly ordered x86-64, `std::memory_order_relaxed` provides zero ordering constraints to the *compiler*: GCC and Clang are free to hoist a relaxed loop load into a register or sink payload writes past a relaxed flag store.",
      "Acquire-release creates a pairwise happens-before bridge when an `acquire` load observes a value written by a `release` store (or a later store in its release sequence). On x86-TSO, both `load(acquire)` and `store(release)` compile to plain `mov` instructions because hardware preserves LoadLoad, LoadStore, and StoreStore order—only the compiler barrier matters.",
      "What x86-TSO does *not* preserve is **StoreLoad** order. Every CPU core writes to a private FIFO store buffer while forwarding reads locally and fetching remote lines from L1 cache. Two cores can execute `store(release)` then `load(acquire)` on different variables and *both* read `0`. Only `memory_order_seq_cst` (emitted as `xchg`/`lock` or `mfence`) drains the store buffer to establish a single global total order.",
    ],
    schematic: {
      title: "x86-tso-store-buffer.svg",
      archBadge: "x86-64 TSO vs ARM64 Weak",
      lanes: [
        {
          title: "Trap: Acquire/Release on StoreLoad (or Relaxed)",
          subtitle: "Private store buffers hide pending writes from sibling cores",
          latencyLabel: "r1=0, r2=0 possible",
          tone: "trap",
          steps: [
            {
              label: "Core 0: x.store(1, release)",
              detail: "Queued in Core 0 store buffer; plain mov on x86-TSO.",
              tag: "buffered",
            },
            {
              label: "Core 1: y.store(1, release)",
              detail: "Queued in Core 1 store buffer; invisible to Core 0.",
              tag: "buffered",
            },
            {
              label: "Core 0 reads y==0; Core 1 reads x==0",
              detail: "Both loads hit stale L1 cache lines before buffers drain.",
            },
          ],
        },
        {
          title: "HFT Pattern: Pairwise Rel-Acq / Conditional Fence",
          subtitle: "Use release/acquire for publication; seq_cst only for StoreLoad",
          latencyLabel: "0 fence ops on x86 pub",
          tone: "hft",
          steps: [
            {
              label: "Writer publishes payload -> seq.store(release)",
              detail: "Prevents compiler & ARM64 StoreStore reordering before flag.",
              tag: "stlr / mov",
            },
            {
              label: "Poller spins on load(relaxed) inside loop",
              detail: "Avoids unnecessary ldar barriers on every empty poll on ARM64.",
            },
            {
              label: "Fence(acquire) executes only on match",
              detail: "Establishes happens-before with release store ([atomics.fences]).",
              tag: "taken path",
            },
          ],
        },
      ],
      invariant:
        "Invariant: Use release/acquire to publish data from one writer to readers. Reserve seq_cst exclusively for StoreLoad mutual exclusion / Dekker-style visibility.",
    },
    blueprint: {
      caption: "seqlock_quote.hpp",
      code: `#include <atomic>
#include <cstdint>

struct QuoteSnapshot {
    std::uint64_t bid_price;
    std::uint64_t ask_price;
    std::uint64_t seq_num;
};

// Single-writer, multi-reader seqlock with atomic word transfers so
// torn reads during concurrent writes remain free of ISO C++ data races.
class QuoteSeqLock {
public:
    void write(const QuoteSnapshot& q) noexcept {
        const std::uint64_t s = seq_.load(std::memory_order_relaxed);
        seq_.store(s + 1, std::memory_order_relaxed); // odd: write in progress
        std::atomic_thread_fence(std::memory_order_release);

        bid_.store(q.bid_price, std::memory_order_relaxed);
        ask_.store(q.ask_price, std::memory_order_relaxed);
        num_.store(q.seq_num, std::memory_order_relaxed);

        seq_.store(s + 2, std::memory_order_release); // even: published
    }

    QuoteSnapshot read() const noexcept {
        QuoteSnapshot out{};
        while (true) {
            const std::uint64_t s1 = seq_.load(std::memory_order_acquire);
            if ((s1 & 1u) != 0u) continue; // writer active

            out.bid_price = bid_.load(std::memory_order_relaxed);
            out.ask_price = ask_.load(std::memory_order_relaxed);
            out.seq_num = num_.load(std::memory_order_relaxed);

            std::atomic_thread_fence(std::memory_order_acquire);
            const std::uint64_t s2 = seq_.load(std::memory_order_relaxed);
            if (s1 == s2) return out;
        }
    }

private:
    alignas(64) std::atomic<std::uint64_t> seq_{0};
    std::atomic<std::uint64_t> bid_{0};
    std::atomic<std::uint64_t> ask_{0};
    std::atomic<std::uint64_t> num_{0};
};`,
      invariants: [
        "Store payload words as `std::atomic<uint64_t>` with `relaxed` order rather than plain `memcpy`, avoiding `[intro.races]` UB on torn reader retries.",
        "Emit `std::atomic_thread_fence(std::memory_order_release)` after setting the odd sequence counter so payload writes cannot float above it.",
        "Emit `std::atomic_thread_fence(std::memory_order_acquire)` before the closing `s2` load so payload reads cannot sink past `s2`.",
        "Odd sequence number means write-in-progress; even means stable snapshot.",
      ],
    },
    costProfile: [
      {
        dimension: "Writer publication on x86-64",
        naive: "std::mutex or seq_cst xchg (~15–40 ns)",
        pattern: "Seqlock release store (plain mov, ~1 ns)",
        impact: "Zero blocking on reader cores",
      },
      {
        dimension: "Empty spin-poll on ARM64",
        naive: "Unconditional load(acquire) emits ldar",
        pattern: "load(relaxed) + acquire fence on hit",
        impact: "Lighter pipeline stall during idle polling",
      },
      {
        dimension: "Reader payload tearing check",
        naive: "memcpy inside seqlock (UB data race)",
        pattern: "Relaxed atomic word loads + fence",
        impact: "Same mov asm, TSan/standard compliant",
      },
    ],
    studyTopics: [
      {
        slug: "atomics-and-memory-ordering",
        title: "Atomics and memory ordering",
      },
      {
        slug: "const-volatile-and-qualifiers",
        title: "const, volatile and qualifiers",
      },
    ],
    cpprefLinks: [
      { path: "atomic/memory_order", label: "std::memory_order" },
      { path: "atomic/atomic", label: "std::atomic" },
      { path: "atomic/atomic_thread_fence", label: "std::atomic_thread_fence" },
    ],
    drills: [
      {
        id: "hft-memorder-relaxed-publish",
        companionId: "memory-model",
        canonicalPath: "atomic/memory_order",
        topicSlug: "atomics-and-memory-ordering",
        topicTitle: "Atomics and memory ordering",
        trapLevel: "subtle",
        difficultyLabel: "Phone Screen",
        standardClause: "[intro.races]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=memory-ordering#trap-hft-memorder-relaxed-publish",
        linkLabel: "Pattern 2 · Memory ordering",
        prompt:
          "This market-data publisher passed all unit tests on x86-64. Why is it fundamentally broken even on x86-64?",
        code: `#include <atomic>

double g_price = 0.0;
std::atomic<bool> g_ready{false};

void producer(double p) {
    g_price = p;
    g_ready.store(true, std::memory_order_relaxed);
}

double consumer() {
    while (!g_ready.load(std::memory_order_relaxed)) {}
    return g_price;
}`,
        options: [
          "It is safe on x86-64 because x86 hardware preserves StoreStore and LoadLoad ordering",
          "It is undefined behavior (a data race) under ISO C++: `relaxed` establishes no happens-before edge, so the compiler at `-O3` can reorder `g_price = p` after `g_ready.store` or hoist `g_price` before the spin loop—and ARM64 hardware can reorder it too",
          "The only bug is that `g_price` should be declared `volatile double`",
          "It only breaks if `g_ready` is read by more than one consumer thread",
        ],
        correctIndex: 1,
        explanation:
          "Hardware TSO does not save you from compiler reordering or `[intro.races]` UB. Without a `release` store paired with an `acquire` load, there is no synchronizes-with relation: the non-atomic write and read of `g_price` race, and an optimizer may legally reorder them or hoist the load. Making `g_price` `volatile` still does not create synchronization with `g_ready`.",
      },
      {
        id: "hft-memorder-storeload-dekker",
        companionId: "memory-model",
        canonicalPath: "atomic/memory_order",
        topicSlug: "atomics-and-memory-ordering",
        topicTitle: "Atomics and memory ordering",
        trapLevel: "standard-lawyer",
        difficultyLabel: "Onsite Loop",
        standardClause: "[atomics.order]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=memory-ordering#trap-hft-memorder-storeload-dekker",
        linkLabel: "Pattern 2 · Memory ordering",
        prompt:
          "Two threads start with `x == 0`, `y == 0` and execute concurrently on an **x86-64** server. Can the run end with `r1 == 0 && r2 == 0`?",
        code: `#include <atomic>

std::atomic<int> x{0}, y{0};

void thread_a(int& r1) {
    x.store(1, std::memory_order_release);
    r1 = y.load(std::memory_order_acquire);
}

void thread_b(int& r2) {
    y.store(1, std::memory_order_release);
    r2 = x.load(std::memory_order_acquire);
}`,
        options: [
          "No: `release` + `acquire` enforces a single global total order across all atomic objects",
          "No on x86-64, yes only on ARM64 and POWER",
          "Yes, even on x86-64: `store(release)` and `load(acquire)` lower to plain `mov`, so each core can buffer its store in its private store buffer and read `0` from L1 (StoreLoad reordering)",
          "Only if `x` and `y` share the same 64-byte cache line",
        ],
        correctIndex: 2,
        explanation:
          "Acquire-release synchronizes pairs of operations on the *same* atomic variable; it forbids neither thread from reordering its own earlier store after its later load to a *different* variable. On x86-TSO, StoreLoad reordering happens constantly due to per-core store buffers. Preventing `r1 == 0 && r2 == 0` requires `memory_order_seq_cst` on both stores and loads (or an `atomic_thread_fence(seq_cst)` between store and load).",
      },
      {
        id: "hft-memorder-fence-vs-load",
        companionId: "memory-model",
        canonicalPath: "atomic/atomic_thread_fence",
        topicSlug: "atomics-and-memory-ordering",
        topicTitle: "Atomics and memory ordering",
        trapLevel: "cppcon-stage",
        difficultyLabel: "Desk Lead",
        standardClause: "[atomics.fences]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=memory-ordering#trap-hft-memorder-fence-vs-load",
        linkLabel: "Pattern 2 · Memory ordering",
        prompt:
          "A polling loop scans `N` incoming ring flags; 99.9% of iterations see `false`. Is replacing the unconditional `load(acquire)` with a relaxed load plus an acquire fence inside the `if` branch valid?",
        code: `#include <atomic>

struct Slot {
    int payload = 0;
    std::atomic<bool> ready{false};
};

void publish(Slot& s, int v) {
    s.payload = v;
    s.ready.store(true, std::memory_order_release);
}

bool try_consume(Slot& s, int& out) {
    if (s.ready.load(std::memory_order_relaxed)) {
        std::atomic_thread_fence(std::memory_order_acquire);
        out = s.payload;
        return true;
    }
    return false;
}`,
        options: [
          "Invalid: an acquire fence only orders against a matching release fence, never a release store",
          "Valid: when the relaxed load observes the value stored by `store(release)`, the subsequent `atomic_thread_fence(acquire)` synchronizes with that release store ([atomics.fences]/4), avoiding acquire barrier overhead on empty polls",
          "Invalid: `out = s.payload` can still be hoisted above the `if` branch by the compiler",
          "Valid only if `s.ready` is loaded with `memory_order_consume`",
        ],
        correctIndex: 1,
        explanation:
          "By `[atomics.fences]/4`, a release operation *A* on atomic object *M* synchronizes with an acquire fence *F* in another thread if an atomic load *X* of *M* sequenced before *F* reads a value written by *A* (or its release sequence). On ARM64, the empty-poll fast path executes a plain `ldrb` instead of `ldar`, paying the acquire barrier only when a message actually arrives.",
      },
      {
        id: "hft-memorder-release-sequence-rmw",
        companionId: "memory-model",
        canonicalPath: "atomic/memory_order",
        topicSlug: "atomics-and-memory-ordering",
        topicTitle: "Atomics and memory ordering",
        trapLevel: "cppcon-stage",
        difficultyLabel: "Desk Lead",
        standardClause: "[atomics.order]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=memory-ordering#trap-hft-memorder-release-sequence-rmw",
        linkLabel: "Pattern 2 · Memory ordering",
        prompt:
          "Producer publishes `batch` via `remaining.store(N, release)`. Worker A decrements with `relaxed` RMW, then Worker B decrements with `acquire` and reads `batch`. Is Worker B's read race-free in C++23?",
        code: `#include <atomic>

int g_batch[4]{};
std::atomic<int> g_remaining{0};

void producer() {
    g_batch[0] = 42;
    g_remaining.store(2, std::memory_order_release);
}

int worker_a() {
    return g_remaining.fetch_sub(1, std::memory_order_relaxed);
}

int worker_b() {
    if (g_remaining.fetch_sub(1, std::memory_order_acquire) == 1) {
        return g_batch[0];
    }
    return 0;
}`,
        options: [
          "No: Worker A's `relaxed` `fetch_sub` breaks the release chain so Worker B has a data race on `g_batch[0]`",
          "Yes: atomic read-modify-write operations (`fetch_sub`) continue a release sequence regardless of their own memory order (`[atomics.order]/5`), so Worker B's `acquire` still synchronizes with Producer's `release`—unlike a non-RMW `store(relaxed)` which breaks it in C++20+",
          "Yes, but only on x86-64 hardware",
          "No: release sequences were completely removed in C++20",
        ],
        correctIndex: 1,
        explanation:
          "C++20 (P0982) trimmed *same-thread* relaxed stores out of release sequences, but kept atomic read-modify-write operations (like `fetch_sub`, `fetch_add`, `exchange`, `compare_exchange`). Because `worker_a` performs an RMW on `g_remaining`, it extends the release sequence headed by `producer()`'s `store(release)`, so `worker_b`'s `fetch_sub(acquire)` observing that value still synchronizes-with `producer()`.",
      },
    ],
  },
  {
    id: "cache-line-geometry",
    number: 3,
    partTitle: "Core memory model & concurrency",
    title: "Cache-Line Geometry, False Sharing & Prefetchers",
    shortTitle: "Cache & false sharing",
    subtitle:
      "Struct padding calculations, MESI invalidation ping-pong, local shadow cursors to stop true sharing, and Intel's 128-byte spatial prefetcher trap.",
    domain: "Hardware Sympathy",
    minutes: 12,
    clauses: ["[class.mem.general]", "[hardware.interference]"],
    signals: [
      {
        cue: "Thread scaling drops when independent counters, flags, or ring-buffer cursors sit in adjacent array elements or struct members.",
        probe:
          "Checking whether you immediately recognize false sharing across 64-byte cache lines and MESI Read-For-Ownership (RFO) bouncing.",
      },
      {
        cue: "Interviewer hands you a struct with mixed `char`, `int32_t`, `double`, and `uint64_t` fields and asks for `sizeof`.",
        probe:
          "Testing LP64 member alignment, internal padding, trailing tail padding, and hot/cold field splitting.",
      },
      {
        cue: "`head_` and `tail_` are already `alignas(64)`, yet `perf c2c` still shows cross-core HITM cache misses on every enqueue.",
        probe:
          "Distinguishing false sharing from unnecessary *true* sharing caused by polling the remote core's atomic index on every fast-path call.",
      },
    ],
    mentalModel: [
      "CPUs do not transfer single bytes between cores—coherency protocols (MESI/MOESI) operate on **64-byte cache lines**. When Core 0 increments `counters[0]` and Core 1 increments `counters[1]` inside the same 64B line, every write issues an RFO invalidating the neighbor's cache copy. The cores bounce the line through L3/interconnect at ~40–80 ns per hit instead of ~1 ns in private L1.",
      "Separating fields with `alignas(64)` fixes false sharing, but watch out for **two subtler traps**. First, **Intel's L2 adjacent-line spatial prefetcher** fetches aligned **128-byte pairs**, so two adjacent 64B slots can still trigger false-sharing-like coherence traffic under heavy write contention unless padded to `alignas(128)` (where GCC/Clang define `hardware_destructive_interference_size` appropriately or you explicitly double it).",
      "Second, **true sharing** happens when a producer checks `head_ - tail_.load(acquire) == Capacity` on every push even when the ring is mostly empty. Every time the consumer updates `tail_`, the producer suffers an L1 miss just to learn there are still thousands of free slots. Keep a non-atomic `cached_tail_` on the producer's cache line and refresh it from `tail_` only when the ring appears full.",
    ],
    schematic: {
      title: "cache-line-mesi-pingpong.svg",
      archBadge: "64B Line / 128B Xeon Pair",
      lanes: [
        {
          title: "Trap: Adjacent atomics on one 64B line",
          subtitle: "Bytes [0..7] Core 0 head_  |  Bytes [8..15] Core 1 tail_",
          latencyLabel: "~55 ns RFO stall",
          tone: "trap",
          steps: [
            {
              label: "Core 0 writes head_ (line -> Modified)",
              detail: "Broadcasts invalidation; Core 1 copy drops to Invalid.",
              tag: "M -> I",
            },
            {
              label: "Core 1 writes tail_ (RFO stall)",
              detail: "Must fetch dirty line over interconnect from Core 0.",
              tag: "HITM",
            },
            {
              label: "Throughput collapses as cores scale",
              detail: "Every logical update serializes on one physical line.",
            },
          ],
        },
        {
          title: "HFT Pattern: alignas(64/128) + Shadow Cursor",
          subtitle: "Producer line isolated  |  Consumer line isolated",
          latencyLabel: "~1 ns L1 hit",
          tone: "hft",
          steps: [
            {
              label: "Producer owns head_ + cached_tail_",
              detail: "Both sit on the same private cache line in Modified state.",
              tag: "L1 local",
            },
            {
              label: "Consumer owns tail_ + cached_head_",
              detail: "Reload remote atomic only when local cached bound fills.",
            },
            {
              label: "Cross-core traffic drops ~99%",
              detail: "Optional alignas(128) also blocks adjacent-line prefetch ping-pong.",
              tag: "128B pad",
            },
          ],
        },
      ],
      invariant:
        "Invariant: Isolate cross-core write targets by cache-line size (or 128B on Xeon), and cache remote queue cursors locally to eliminate true-sharing loads.",
    },
    blueprint: {
      caption: "cache_friendly_metrics.hpp",
      code: `#include <atomic>
#include <cstdint>
#include <new>

// Sort fields from largest to smallest alignment to eliminate internal padding.
struct CompactTick {
    std::uint64_t ts_ns;  // offset 0,  size 8
    double price;         // offset 8,  size 8
    std::int32_t qty;     // offset 16, size 4
    char side;            // offset 20, size 1
    char venue;           // offset 21, size 1
    // 2 bytes trailing padding -> sizeof == 24 (down from 32)
};
static_assert(sizeof(CompactTick) == 24);

#ifdef __cpp_lib_hardware_interference_size
inline constexpr std::size_t kCacheLine =
    std::hardware_destructive_interference_size;
#else
inline constexpr std::size_t kCacheLine = 64;
#endif

// Multiply by 2 on Xeon servers where the L2 spatial prefetcher fetches 128B pairs.
inline constexpr std::size_t kIsolationAlign = kCacheLine * 2;

struct alignas(kIsolationAlign) CoreCounter {
    std::atomic<std::uint64_t> fills{0};
    std::atomic<std::uint64_t> rejects{0};
};`,
      invariants: [
        "Order hot struct fields by descending alignment (`uint64_t`/`double` -> `int32_t` -> `uint16_t` -> `char`) and assert `sizeof`.",
        "Keep cold diagnostic fields (strings, timestamps, error messages) in a separate parallel array so hot scans stay L1-resident.",
        "Use `alignas(128)` for heavily contended per-core counter arrays on x86-64 servers with adjacent-line spatial prefetching enabled.",
        "In SPSC queues, keep non-atomic `cached_tail_` next to `head_` (and `cached_head_` next to `tail_`) to eliminate per-op remote loads.",
      ],
    },
    costProfile: [
      {
        dimension: "Per-core atomic counter increment",
        naive: "Contiguous uint64_t[N] (~55 ns HITM)",
        pattern: "alignas(64/128) slot (~1–3 ns L1)",
        impact: "Linear multi-core throughput scaling",
      },
      {
        dimension: "1M ticks linear scan footprint",
        naive: "32 bytes/tick (32 MB, L3/DRAM spill)",
        pattern: "24 bytes/tick (24 MB, 33% denser)",
        impact: "Higher L1/L2 hit rate per cache line",
      },
      {
        dimension: "SPSC queue push() checking space",
        naive: "tail_.load(acquire) on every push",
        pattern: "Check cached_tail_, reload only when full",
        impact: "Cuts coherence misses ~100x in steady state",
      },
    ],
    studyTopics: [
      {
        slug: "object-layout-and-alignment",
        title: "Object layout and alignment",
      },
      {
        slug: "atomics-and-memory-ordering",
        title: "Atomics and memory ordering",
      },
    ],
    cpprefLinks: [
      {
        path: "thread/hardware_destructive_interference_size",
        label: "hardware_destructive_interference_size",
      },
      { path: "language/alignas", label: "alignas specifier" },
      {
        path: "language/attributes/no_unique_address",
        label: "[[no_unique_address]]",
      },
    ],
    drills: [
      {
        id: "hft-cache-struct-padding",
        companionId: "vtable-layout",
        canonicalPath: "language/alignas",
        topicSlug: "object-layout-and-alignment",
        topicTitle: "Object layout and alignment",
        trapLevel: "subtle",
        difficultyLabel: "Phone Screen",
        standardClause: "[class.mem.general]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=cache-line-geometry#trap-hft-cache-struct-padding",
        linkLabel: "Pattern 3 · Cache & false sharing",
        prompt:
          "On x86-64 LP64 (8-byte `double` and `uint64_t`, 4-byte `int32_t`), what is `sizeof(Tick)` as written, and what is the minimum size after reordering members?",
        code: `#include <cstdint>

struct Tick {
    char side;
    double price;
    std::int32_t qty;
    char venue;
    std::uint64_t ts_ns;
};`,
        options: [
          "22 bytes as written; 22 bytes after reordering",
          "32 bytes as written; 24 bytes after reordering",
          "24 bytes as written; 16 bytes after reordering",
          "40 bytes as written; 24 bytes after reordering",
        ],
        correctIndex: 1,
        explanation:
          "Raw field sizes sum to 1 + 8 + 4 + 1 + 8 = 22 bytes. As written: `side` (0), 7B pad, `price` (8..15), `qty` (16..19), `venue` (20), 3B pad, `ts_ns` (24..31) -> `sizeof == 32`. Reordering largest-to-smallest (`ts_ns`, `price`, `qty`, `side`, `venue`) packs into offsets 0..21 plus 2B tail padding for 8-byte alignment -> `sizeof == 24`, fitting 33% more ticks per cache line.",
      },
      {
        id: "hft-cache-true-sharing-shadow",
        companionId: "memory-model",
        canonicalPath: "thread/hardware_destructive_interference_size",
        topicSlug: "object-layout-and-alignment",
        topicTitle: "Object layout and alignment",
        trapLevel: "standard-lawyer",
        difficultyLabel: "Onsite Loop",
        standardClause: "[hardware.interference]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=cache-line-geometry#trap-hft-cache-true-sharing-shadow",
        linkLabel: "Pattern 3 · Cache & false sharing",
        prompt:
          "In your SPSC ring buffer, `head_` and `tail_` are already separated onto different `alignas(64)` cache lines, yet `perf` shows frequent cross-core L1 misses on `push()`. What fixes it?",
        code: `#include <atomic>
#include <cstddef>

template <std::size_t Cap>
struct SpscHead {
    alignas(64) std::atomic<std::size_t> head{0};
    alignas(64) std::atomic<std::size_t> tail{0};

    bool can_push() const noexcept {
        const auto h = head.load(std::memory_order_relaxed);
        return (h - tail.load(std::memory_order_acquire)) < Cap;
    }
};`,
        options: [
          "Change `tail.load(acquire)` to `tail.load(seq_cst)` so the store buffer stays warm",
          "Cache a non-atomic `cached_tail_` on the producer's cache line and reload `tail` only when `head - cached_tail_ == Cap`",
          "Put `head` and `tail` on the same cache line so both transfer together in a single miss",
          "Mark `head` and `tail` `volatile` instead of `std::atomic`",
        ],
        correctIndex: 1,
        explanation:
          "Padding eliminates *false* sharing, not *true* sharing. Loading `tail` on every `push()` pulls the consumer's dirty cache line across cores whenever the consumer advances `tail`. Storing a producer-private `cached_tail_` beside `head` means the fast path only hits L1 locally, refreshing from the atomic `tail` only when the cached view says the buffer is full.",
      },
      {
        id: "hft-cache-128b-spatial-prefetch",
        companionId: "memory-model",
        canonicalPath: "thread/hardware_destructive_interference_size",
        topicSlug: "object-layout-and-alignment",
        topicTitle: "Object layout and alignment",
        trapLevel: "cppcon-stage",
        difficultyLabel: "Desk Lead",
        standardClause: "[hardware.interference]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=cache-line-geometry#trap-hft-cache-128b-spatial-prefetch",
        linkLabel: "Pattern 3 · Cache & false sharing",
        prompt:
          "Per-thread counters are padded with `alignas(64)` in a contiguous array on an Intel Xeon server, yet threads `2k` and `2k+1` still show heavy cross-core coherence traffic. What is the most likely hardware cause?",
        code: `#include <atomic>
#include <cstdint>

struct alignas(64) WorkerSlot {
    std::atomic<std::uint64_t> orders_sent{0};
};

WorkerSlot g_slots[8]; // threads 0 & 1 still contend`,
        options: [
          "x86-64 L1 cache lines are always 256 bytes wide",
          "Intel's L2 adjacent-line spatial prefetcher fetches aligned 128-byte pairs, pulling the partner thread's 64B line into the same core's cache; padding to `alignas(128)` eliminates pair interference",
          "Global arrays of atomics are forced into a single 64B page by the linker",
          "Relaxed `fetch_add` broadcasts globally even when cache lines are unshared",
        ],
        correctIndex: 1,
        explanation:
          "Even though L1 cache lines are 64 bytes on Intel Xeon, the L2 spatial prefetcher eagerly fetches the companion line in every aligned 128-byte pair. When threads `2k` and `2k+1` write constantly to adjacent 64B slots, the prefetcher induces false-sharing-style invalidations. Padding contended write slots to `alignas(128)` (or disabling the spatial prefetcher in BIOS) resolves it.",
      },
      {
        id: "hft-cache-atomic-ref-split-lock",
        companionId: "memory-model",
        canonicalPath: "atomic/atomic_ref",
        topicSlug: "object-layout-and-alignment",
        topicTitle: "Object layout and alignment",
        trapLevel: "cppcon-stage",
        difficultyLabel: "Desk Lead",
        standardClause: "[atomics.ref.generic]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=cache-line-geometry#trap-hft-cache-atomic-ref-split-lock",
        linkLabel: "Pattern 3 · Cache & false sharing",
        prompt:
          "A shared-memory IPC header packs a `uint64_t` sequence counter at byte offset `60`. An engineer wraps it with `std::atomic_ref<std::uint64_t>` to increment atomically. What goes wrong?",
        code: `#include <atomic>
#include <cstddef>
#include <cstdint>

void bump(std::byte* raw_header) {
    // Byte offset 60 straddles a 64B cache-line boundary (bytes 60..67)!
    auto* seq = reinterpret_cast<std::uint64_t*>(raw_header + 60);
    std::atomic_ref<std::uint64_t>(*seq).fetch_add(1, std::memory_order_relaxed);
}`,
        options: [
          "`std::atomic_ref` automatically pads `seq` to 64 bytes at runtime",
          "It violates `std::atomic_ref<T>::required_alignment` (UB under `[atomics.ref.generic]`), and on x86-64 an atomic RMW crossing a 64B cache-line boundary triggers a bus **split-lock** stalling all cores (~1,000+ cycles) or `#AC` trap",
          "It is well-defined and single-cycle on modern Intel CPUs",
          "It only fails on big-endian architectures",
        ],
        correctIndex: 1,
        explanation:
          "`std::atomic_ref<T>` requires the referenced object to be aligned to at least `std::atomic_ref<T>::required_alignment` (8 bytes for `uint64_t`). Byte offset 60 is only 4-byte aligned *and* spans bytes 60..67 across two cache lines. On x86-64, a locked instruction crossing a cache-line boundary forces a global memory-bus split-lock (catastrophic tail latency or SIGBUS when Linux split-lock detection is enabled).",
      },
    ],
  },
  {
    id: "lock-free-and-aba",
    number: 4,
    partTitle: "Core memory model & concurrency",
    title: "Lock-Free Queues, CAS Loops & The ABA Problem",
    shortTitle: "Lock-free & ABA",
    subtitle:
      "Why volatile is UB, the silent Treiber-stack CAS loop bug, wait-free SPSC rings, and when 16-byte std::atomic silently takes a spinlock.",
    domain: "Lock-Free Systems",
    minutes: 14,
    clauses: [
      "[dcl.type.cv]",
      "[atomics.types.operations]",
      "[atomics.types.generic]",
    ],
    signals: [
      {
        cue: "Interviewer asks you to write a lock-free stack push/pop or MPMC queue using `compare_exchange_weak`.",
        probe:
          "Watching for stale-pointer updates outside the CAS loop, weak-vs-strong spurious failures, and ABA reclamation bugs.",
      },
      {
        cue: "A candidate proposes a 128-bit `TaggedPtr { Node* ptr; uint64_t tag; }` inside `std::atomic` to prevent ABA.",
        probe:
          "Checking whether you verify `is_always_lock_free` and know `-mcx16` (`cmpxchg16b`) / `libatomic` mutex fallback traps.",
      },
      {
        cue: "Legacy code uses `volatile` flags or counters to avoid mutexes in a ring buffer.",
        probe:
          "Confirming you know `volatile` gives zero atomicity and zero cross-thread ordering under ISO C++.",
      },
    ],
    mentalModel: [
      "Lock-free means *system-wide progress*: even if threads are preempted, at least one thread finishes in a finite number of steps. Wait-free (like a bounded SPSC ring buffer) is strictly stronger: *every* operation completes in bounded steps with zero CAS retries.",
      "Whenever you use a CAS loop (`compare_exchange_weak`), remember that **failed CAS overwrites the `expected` reference argument with the current atomic value**. Any dependent field derived from `expected`—such as `new_node->next = old_head`—must be refreshed *inside* the loop body before retrying.",
      "The **ABA problem** breaks pointer-based CAS structures when a node is popped, freed, reallocated at the same address, and pushed back while another thread is paused mid-CAS. Standard fixes are epoch-based reclamation / hazard pointers, or tagged pointers—but verify `static_assert(std::atomic<TaggedPtr>::is_always_lock_free)`! Without `-mcx16` on x86-64, a 16-byte `std::atomic` silently calls `libatomic` and acquires a global spinlock.",
    ],
    schematic: {
      title: "treiber-stack-aba.svg",
      archBadge: "Lock-Free CAS vs Wait-Free SPSC",
      lanes: [
        {
          title: "Trap: Treiber Stack ABA + Stale Link",
          subtitle: "Head matches address A, topology changed underneath",
          latencyLabel: "Use-after-free",
          tone: "trap",
          steps: [
            {
              label: "T1 reads head = A (next = B) and stalls",
              detail: "Stack is currently A -> B -> C.",
            },
            {
              label: "T2 pops A, pops/frees B, pushes reused A -> C",
              detail: "Allocator hands back the same address A.",
              tag: "ABA",
            },
            {
              label: "T1 CAS(head, A, B) succeeds!",
              detail: "Stack head is corrupted to freed node B.",
            },
          ],
        },
        {
          title: "HFT Pattern: Power-of-2 Wait-Free SPSC Ring",
          subtitle: "Pre-allocated array, no CAS, no heap, no ABA",
          latencyLabel: "O(1) wait-free",
          tone: "hft",
          steps: [
            {
              label: "Check head_ - cached_tail_ < Capacity",
              detail: "Monotonic unsigned wrap-around arithmetic handles overflow.",
            },
            {
              label: "Write slot[head_ & (Cap - 1)]",
              detail: "Single bitwise AND replaces integer modulo division.",
              tag: "mask",
            },
            {
              label: "head_.store(h + 1, release)",
              detail: "Publishes slot cleanly; zero locks, zero CAS retries.",
            },
          ],
        },
      ],
      invariant:
        "Invariant: Prefer wait-free SPSC rings between pinned threads before reaching for MPMC CAS structures; always assert is_always_lock_free on custom atomic structs.",
    },
    blueprint: {
      caption: "spsc_ring.hpp",
      code: `#include <array>
#include <atomic>
#include <cstddef>
#include <type_traits>

template <typename T, std::size_t Capacity>
    requires (Capacity >= 2 && (Capacity & (Capacity - 1)) == 0 &&
              std::is_nothrow_move_assignable_v<T>)
class SpscRing {
public:
    bool try_push(T item) noexcept {
        const std::size_t h = head_.load(std::memory_order_relaxed);
        if (h - cached_tail_ == Capacity) {
            cached_tail_ = tail_.load(std::memory_order_acquire);
            if (h - cached_tail_ == Capacity) return false;
        }
        buffer_[h & kMask] = std::move(item);
        head_.store(h + 1, std::memory_order_release);
        return true;
    }

    bool try_pop(T& out) noexcept {
        const std::size_t t = tail_.load(std::memory_order_relaxed);
        if (t == cached_head_) {
            cached_head_ = head_.load(std::memory_order_acquire);
            if (t == cached_head_) return false;
        }
        out = std::move(buffer_[t & kMask]);
        tail_.store(t + 1, std::memory_order_release);
        return true;
    }

private:
    static constexpr std::size_t kMask = Capacity - 1;

    alignas(64) std::atomic<std::size_t> head_{0};
    std::size_t cached_tail_{0};

    alignas(64) std::atomic<std::size_t> tail_{0};
    std::size_t cached_head_{0};

    alignas(64) std::array<T, Capacity> buffer_{};
};`,
      invariants: [
        "Constrained to power-of-two capacity so indexing compiles to a single `and` instruction (`h & (Capacity - 1)`).",
        "Uses full 64-bit monotonic counters so all `Capacity` slots are usable (no wasted sentinel slot) and wrap-around subtraction stays well-defined.",
        "Producer mutates `head_` and `cached_tail_` only; consumer mutates `tail_` and `cached_head_` only.",
        "Zero heap allocations after construction; guaranteed wait-free on x86-64 and ARM64.",
      ],
    },
    costProfile: [
      {
        dimension: "Queue slot indexing",
        naive: "index % Capacity (idiv ~15–30 cycles)",
        pattern: "index & (Capacity - 1) (1 cycle)",
        impact: "Saves pipeline latency every message",
      },
      {
        dimension: "16-byte std::atomic without -mcx16",
        naive: "Silently calls libatomic mutex table",
        pattern: "static_assert(is_always_lock_free)",
        impact: "Turns hidden lock regression into build error",
      },
      {
        dimension: "Single-producer to single-consumer",
        naive: "MPMC CAS loop with retry contention",
        pattern: "Wait-free SPSC with shadow indices",
        impact: "Deterministic sub-50 ns thread hop",
      },
    ],
    studyTopics: [
      {
        slug: "lock-free-programming-and-aba",
        title: "Lock-free programming and ABA",
      },
      { slug: "hazard-pointers-and-rcu", title: "Hazard pointers and RCU" },
    ],
    cpprefLinks: [
      {
        path: "atomic/atomic/compare_exchange",
        label: "compare_exchange_weak / strong",
      },
      { path: "atomic/atomic_ref", label: "std::atomic_ref" },
    ],
    drills: [
      {
        id: "hft-lockfree-volatile-ub",
        companionId: "memory-model",
        canonicalPath: "atomic/atomic",
        topicSlug: "lock-free-programming-and-aba",
        topicTitle: "Lock-free programming and ABA",
        trapLevel: "subtle",
        difficultyLabel: "Phone Screen",
        standardClause: "[dcl.type.cv]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=lock-free-and-aba#trap-hft-lockfree-volatile-ub",
        linkLabel: "Pattern 4 · Lock-free & ABA",
        prompt:
          "A candidate replaces `std::atomic<std::size_t>` with `volatile std::size_t` for a single-writer, single-reader ring buffer cursor, arguing x86 aligned 64-bit reads/writes are atomic. What is wrong?",
        code: `#include <cstddef>

struct BadRing {
    volatile std::size_t head = 0;
    volatile std::size_t tail = 0;
    int slot = 0;

    void publish(int v) {
        slot = v;
        head = head + 1;
    }
};`,
        options: [
          "Nothing: `volatile` guarantees sequential consistency on x86-64",
          "`volatile` in C++ is for MMIO/signal handlers—it confers no inter-thread atomicity, no happens-before edge, and does not stop CPU or compiler reordering relative to non-volatile `slot`, so this is a data race (UB)",
          "It is only broken because `slot` is `int` instead of `long`",
          "It works cleanly under `-O2` as long as `-fno-strict-aliasing` is passed",
        ],
        correctIndex: 1,
        explanation:
          "In ISO C++, `volatile` tells the compiler not to elide or cache accesses to that *specific* object (designed for memory-mapped hardware registers). It carries zero concurrency semantics: the compiler can reorder `slot = v` across `head = head + 1`, the CPU can reorder stores/loads on weak architectures, and concurrent read/write is a `[intro.races]` data race (UB). Always use `std::atomic`.",
      },
      {
        id: "hft-lockfree-cas-stale-next",
        companionId: "memory-model",
        canonicalPath: "atomic/atomic/compare_exchange",
        topicSlug: "lock-free-programming-and-aba",
        topicTitle: "Lock-free programming and ABA",
        trapLevel: "standard-lawyer",
        difficultyLabel: "Onsite Loop",
        standardClause: "[atomics.types.operations]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=lock-free-and-aba#trap-hft-lockfree-cas-stale-next",
        linkLabel: "Pattern 4 · Lock-free & ABA",
        prompt:
          "Spot the silent data-loss bug in this Treiber stack `push()` implementation:",
        code: `#include <atomic>

struct Node {
    int value;
    Node* next;
};

void push(std::atomic<Node*>& head, Node* n) {
    Node* old_head = head.load(std::memory_order_relaxed);
    n->next = old_head;
    while (!head.compare_exchange_weak(
        old_head, n, std::memory_order_release, std::memory_order_relaxed)) {
        // retry
    }
}`,
        options: [
          "`compare_exchange_weak` must be replaced by `compare_exchange_strong` or it infinite-loops",
          "On failure, `compare_exchange_weak` updates `old_head`, leaving `n->next` pointing to the *stale* head; when the retry succeeds, concurrently pushed nodes are silently amputated",
          "The initial `load` must be `memory_order_seq_cst`",
          "The failure memory order cannot be weaker than the success order in C++23",
        ],
        correctIndex: 1,
        explanation:
          "When `compare_exchange_weak` fails, it writes the latest value of `head` into `old_head`. Because `n->next = old_head;` sits *outside* the loop, the next attempt publishes `n` with `n->next` pointing at the old, superseded node—silently dropping every node pushed by other threads in between. Move `n->next = old_head;` inside a `do { ... } while` loop.",
      },
      {
        id: "hft-lockfree-16b-lockfree-trap",
        companionId: "memory-model",
        canonicalPath: "atomic/atomic",
        topicSlug: "lock-free-programming-and-aba",
        topicTitle: "Lock-free programming and ABA",
        trapLevel: "cppcon-stage",
        difficultyLabel: "Desk Lead",
        standardClause: "[atomics.types.generic]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=lock-free-and-aba#trap-hft-lockfree-16b-lockfree-trap",
        linkLabel: "Pattern 4 · Lock-free & ABA",
        prompt:
          "To prevent ABA on Linux x86-64, a team packs a pointer and 64-bit version counter into `std::atomic<TaggedPtr>`. On a default `-march=x86-64` build (without `-mcx16`), what typically happens at runtime?",
        code: `#include <atomic>
#include <cstdint>

struct Node;

struct alignas(16) TaggedPtr {
    Node* ptr;
    std::uint64_t tag;
};

std::atomic<TaggedPtr> g_head{};`,
        options: [
          "Compilation fails because `std::atomic` only accepts integral and pointer types",
          "The compiler always emits `lock cmpxchg16b` even on baseline x86-64",
          "`is_always_lock_free` is `false` on baseline x86-64 without `-mcx16`, so operations silently delegate to a global spinlock hash table in `libatomic` unless guarded by `static_assert`",
          "The CPU automatically truncates `tag` to 16 bits to fit inside 8 bytes",
        ],
        correctIndex: 2,
        explanation:
          "Early x86-64 CPUs lacked `cmpxchg16b`, so default `-march=x86-64` targets treat 16-byte atomics as non-lock-free (`is_always_lock_free == false`) and emit calls into `libatomic` backed by an internal mutex table. Always add `static_assert(std::atomic<T>::is_always_lock_free)`, compile with `-mcx16` / target microarchitecture, or pack a 16-bit tag into unused upper bits of 48-bit canonical virtual pointers.",
      },
      {
        id: "hft-lockfree-cas-weak-oneshot",
        companionId: "memory-model",
        canonicalPath: "atomic/atomic/compare_exchange",
        topicSlug: "lock-free-programming-and-aba",
        topicTitle: "Lock-free programming and ABA",
        trapLevel: "cppcon-stage",
        difficultyLabel: "Desk Lead",
        standardClause: "[atomics.types.operations]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=lock-free-and-aba#trap-hft-lockfree-cas-weak-oneshot",
        linkLabel: "Pattern 4 · Lock-free & ABA",
        prompt:
          "Why can `try_claim()` below return `false` on ARM64 even when `claimed_` starts `false` and no other thread touches it?",
        code: `#include <atomic>

class OneShotFlag {
public:
    bool try_claim() noexcept {
        bool expected = false;
        return claimed_.compare_exchange_weak(
            expected, true, std::memory_order_acquire, std::memory_order_relaxed);
    }

private:
    std::atomic<bool> claimed_{false};
};`,
        options: [
          "`expected` is passed by value instead of pointer",
          "`compare_exchange_weak` is allowed to fail **spuriously** even when `*this == expected` (e.g. an interrupt or cache snoop clears the LL/SC exclusive monitor on ARM64); single-shot non-looping claims must use `compare_exchange_strong`",
          "The failure memory order must be `memory_order_acquire`",
          "`std::atomic<bool>` does not support `compare_exchange_weak`",
        ],
        correctIndex: 1,
        explanation:
          "On Load-Linked / Store-Conditional architectures like ARM64 and POWER, an OS interrupt or unrelated cache-line snoop can clear the CPU's exclusive reservation between `ldaxr` and `stlxr`, causing `compare_exchange_weak` to return `false` while `expected` remains `false`. Use `compare_exchange_weak` inside retry loops (tighter asm), and always use `compare_exchange_strong` for one-shot `if (...)` checks.",
      },
    ],
  },
  {
    id: "wire-parsing-and-aliasing",
    number: 5,
    partTitle: "Wire protocols, dispatch, arenas & ABI",
    title: "Zero-Copy Wire Parsing, Object Lifetime & Strict Aliasing",
    shortTitle: "Wire parsing & UB",
    subtitle:
      "Decoding NIC ring buffers safely with C++23 std::start_lifetime_as, std::bit_cast vs pointer punning, alignment traps, and std::launder preconditions.",
    domain: "Lifetime & Aliasing",
    minutes: 13,
    clauses: ["[basic.lval]", "[obj.lifetime]", "[ptr.launder]"],
    signals: [
      {
        cue: "You receive a raw `const std::byte*` or `char*` frame from DPDK/ef_vi/Solarflare and need to parse a binary ITCH/OUCH message without copying.",
        probe:
          "Testing strict aliasing (`[basic.lval]/11`), implicit-lifetime types (P0593R6), alignment checks, and C++23 `std::start_lifetime_as`.",
      },
      {
        cue: "Code casts `&float_val` to `uint32_t*` or reads an inactive `union` member to inspect bit patterns.",
        probe:
          "Checking whether you reach for C++20 `std::bit_cast` instead of UB type punning.",
      },
      {
        cue: "A candidate drops `std::launder(reinterpret_cast<Header*>(buf))` onto raw uninitialized bytes.",
        probe:
          "Probing the exact difference between laundering an *already-live* object and *starting* an object's lifetime.",
      },
    ],
    mentalModel: [
      "Casting a raw network byte buffer straight to `const ItchMsg*` via `reinterpret_cast` fails on two separate rules: **alignment** (an unaligned pointer dereference is instant UB) and **object lifetime / strict aliasing** (without an `ItchMsg` object within its lifetime at that address, type-based alias analysis may assume reads never alias byte writes).",
      "For value-level bit punning (such as inspecting IEEE-754 float bits), never use `*reinterpret_cast<const uint32_t*>(&f)` or inactive union reads—both violate ISO C++ strict aliasing and active-member rules. Use C++20 **`std::bit_cast<uint32_t>(f)`**, which is `constexpr`, strictly defined, and lowers to a single `movd` register move.",
      "For in-place parsing of aligned binary buffers, C++23 provides **`std::start_lifetime_as<T>(ptr)`** for implicit-lifetime types (aggregates of scalars, trivially copyable structs without user-provided constructors/destructors). Unlike **`std::launder`**—which *requires* an object of type `T` to already exist at that address—`std::start_lifetime_as` actually creates the object representation from the existing bytes without copying or overwriting them.",
    ],
    schematic: {
      title: "wire-frame-lifetime-gate.svg",
      archBadge: "Kernel-Bypass RX -> C++23",
      lanes: [
        {
          title: "Trap: Blind reinterpret_cast / std::launder",
          subtitle: "No object alive, possible misaligned SIMD load fault",
          latencyLabel: "TBAA / SIGBUS risk",
          tone: "trap",
          steps: [
            {
              label: "RX buffer holds raw std::byte stream",
              detail: "TCP payloads frequently start at arbitrary offsets (e.g. +37).",
            },
            {
              label: "std::launder(reinterpret_cast<Msg*>(p))",
              detail: "Precondition violated: no Msg object is alive at p yet.",
              tag: "UB",
            },
            {
              label: "Compiler emits aligned movdqa or drops writes",
              detail: "Crashes under -O3 vectorization or UBSan alignment check.",
            },
          ],
        },
        {
          title: "HFT Pattern: Gate + start_lifetime_as / memcpy",
          subtitle: "Zero-copy when aligned; register-load fallback otherwise",
          latencyLabel: "0-copy / UB-free",
          tone: "hft",
          steps: [
            {
              label: "Verify span.size() >= sizeof(Msg)",
              detail: "Single bounds check prevents buffer over-read on short frames.",
            },
            {
              label: "Branch on uintptr_t % alignof(Msg) == 0",
              detail: "Fixed-frame NIC rings are usually aligned; TCP may not be.",
              tag: "align gate",
            },
            {
              label: "start_lifetime_as (aligned) or memcpy (unaligned)",
              detail: "Follow with std::byteswap for network big-endian fields.",
            },
          ],
        },
      ],
      invariant:
        "Invariant: std::launder never starts an object's lifetime. Use std::bit_cast for value punning, std::start_lifetime_as for aligned implicit-lifetime wire frames, and std::memcpy when alignment is not guaranteed.",
    },
    blueprint: {
      caption: "wire_decoder.hpp",
      code: `#include <bit>
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <memory>
#include <span>
#include <type_traits>

struct WireQuote {
    std::uint64_t ts_ns_be;
    std::uint32_t price_be;
    std::uint32_t qty_be;
};

static_assert(std::is_trivially_copyable_v<WireQuote>);
static_assert(std::is_implicit_lifetime_v<WireQuote>);

struct DecodedQuote {
    std::uint64_t ts_ns;
    std::uint32_t price;
    std::uint32_t qty;
};

inline bool decode_quote(std::span<const std::byte> frame, DecodedQuote& out) noexcept {
    if (frame.size() < sizeof(WireQuote)) return false;

    const auto addr = std::bit_cast<std::uintptr_t>(frame.data());
    WireQuote tmp{};
    const WireQuote* msg = nullptr;

    if ((addr % alignof(WireQuote)) == 0) {
        // C++23: begins lifetime in place without copying or modifying bytes.
        // The const void* overload returns const WireQuote* directly.
        msg = std::start_lifetime_as<WireQuote>(frame.data());
    } else {
        // Portable, UB-free unaligned register load fallback.
        std::memcpy(&tmp, frame.data(), sizeof(WireQuote));
        msg = &tmp;
    }

    if constexpr (std::endian::native == std::endian::little) {
        out.ts_ns = std::byteswap(msg->ts_ns_be);
        out.price = std::byteswap(msg->price_be);
        out.qty = std::byteswap(msg->qty_be);
    } else {
        out.ts_ns = msg->ts_ns_be;
        out.price = msg->price_be;
        out.qty = msg->qty_be;
    }
    return true;
}`,
      invariants: [
        "Assert `std::is_trivially_copyable_v<T>` and `std::is_implicit_lifetime_v<T>` on every wire struct.",
        "Always check `frame.size() >= sizeof(T)` and alignment before calling `std::start_lifetime_as<T>`.",
        "Prefer `std::byteswap` and `std::endian::native` (C++23 `<bit>`) over non-portable POSIX `be64toh` macros.",
        "When the protocol stream is unaligned, `std::memcpy` into a local stack object compiles to plain unaligned `mov` instructions on x86-64 with zero UB.",
      ],
    },
    costProfile: [
      {
        dimension: "Aligned frame decode",
        naive: "Field-by-field shift/or parser",
        pattern: "std::start_lifetime_as<T>",
        impact: "Zero copy, full TBAA compliance",
      },
      {
        dimension: "Float/uint32 bit inspection",
        naive: "*reinterpret_cast<uint32_t*>(&f) (UB)",
        pattern: "std::bit_cast<uint32_t>(f) (constexpr)",
        impact: "Single movd instruction, UB-free",
      },
      {
        dimension: "Endian conversion",
        naive: "Manual bit-mask loops",
        pattern: "std::byteswap (compiles to bswap)",
        impact: "Single-cycle hardware instruction",
      },
    ],
    studyTopics: [
      { slug: "strict-aliasing-and-ub", title: "Strict aliasing and UB" },
      {
        slug: "object-lifetime-and-storage",
        title: "Object lifetime and storage",
      },
      { slug: "span-and-mdspan", title: "std::span and std::mdspan" },
    ],
    cpprefLinks: [
      { path: "memory/start_lifetime_as", label: "std::start_lifetime_as" },
      { path: "numeric/bit_cast", label: "std::bit_cast" },
      { path: "utility/launder", label: "std::launder" },
      { path: "language/ub", label: "Undefined behavior" },
    ],
    drills: [
      {
        id: "hft-aliasing-bitcast-vs-pun",
        companionId: "object-lifetime",
        canonicalPath: "numeric/bit_cast",
        topicSlug: "strict-aliasing-and-ub",
        topicTitle: "Strict aliasing and UB",
        trapLevel: "subtle",
        difficultyLabel: "Phone Screen",
        standardClause: "[basic.lval]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=wire-parsing-and-aliasing#trap-hft-aliasing-bitcast-vs-pun",
        linkLabel: "Pattern 5 · Wire parsing & UB",
        prompt:
          "You need a branchless float-to-integer bit comparison key for a radix sort. Which approach is strictly well-defined in ISO C++23 with zero runtime overhead?",
        code: `#include <bit>
#include <cstdint>

std::uint32_t as_bits_ptr(float f) {
    return *reinterpret_cast<const std::uint32_t*>(&f);
}

union FloatBits { float f; std::uint32_t u; };
std::uint32_t as_bits_union(float f) {
    FloatBits b{f};
    return b.u;
}

std::uint32_t as_bits_bitcast(float f) {
    return std::bit_cast<std::uint32_t>(f);
}`,
        options: [
          "All three are well-defined in C++23",
          "Only `as_bits_union` and `as_bits_bitcast` are well-defined in C++23",
          "Only `as_bits_bitcast` is well-defined; pointer punning violates strict aliasing (`[basic.lval]/11`) and reading an inactive union member is UB in ISO C++",
          "Only `as_bits_ptr` is well-defined when `sizeof(float) == sizeof(uint32_t)`",
        ],
        correctIndex: 2,
        explanation:
          "In ISO C++, reading a `float` through a `uint32_t*` violates strict aliasing (`[basic.lval]/11`), and type-punning through an inactive `union` member is UB (unlike C99/C11). `std::bit_cast<std::uint32_t>(f)` is `constexpr`, strictly defined, checks equal size and trivial copyability at compile time, and lowers to a single `movd` register move.",
      },
      {
        id: "hft-aliasing-unaligned-wire",
        companionId: "object-lifetime",
        canonicalPath: "memory/start_lifetime_as",
        topicSlug: "object-lifetime-and-storage",
        topicTitle: "Object lifetime and storage",
        trapLevel: "standard-lawyer",
        difficultyLabel: "Onsite Loop",
        standardClause: "[obj.lifetime]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=wire-parsing-and-aliasing#trap-hft-aliasing-unaligned-wire",
        linkLabel: "Pattern 5 · Wire parsing & UB",
        prompt:
          "A feed handler parses a tightly packed TCP stream by calling `std::start_lifetime_as<QuoteMsg>(rx_buf + 37)`. Why is this UB even though `QuoteMsg` is an implicit-lifetime type?",
        code: `#include <cstddef>
#include <cstdint>
#include <memory>

struct QuoteMsg {
    std::uint64_t bid;
    std::uint64_t ask;
};

const QuoteMsg* parse_at_37(const std::byte* rx_buf) {
    return std::start_lifetime_as<QuoteMsg>(rx_buf + 37);
}`,
        options: [
          "`std::start_lifetime_as` forbids `const std::byte*` input pointers",
          "Starting an object at an address not suitably aligned for `alignof(QuoteMsg)` (8 bytes) violates `[obj.lifetime]` preconditions and can fault when `-O3` emits aligned vector loads or trip UBSan",
          "`std::start_lifetime_as` only accepts `char*`, not `std::byte*`",
          "`QuoteMsg` needs a user-provided default constructor first",
        ],
        correctIndex: 1,
        explanation:
          "`rx_buf + 37` is misaligned for an 8-byte-aligned `QuoteMsg`. `std::start_lifetime_as<T>` has a hard precondition that the pointer is suitably aligned for `T` and has at least `sizeof(T)` bytes of storage. For unaligned TCP offsets, copy into a local `QuoteMsg` via `std::memcpy`, which compilers turn into unaligned scalar loads without UB.",
      },
      {
        id: "hft-aliasing-launder-precondition",
        companionId: "object-lifetime",
        canonicalPath: "utility/launder",
        topicSlug: "object-lifetime-and-storage",
        topicTitle: "Object lifetime and storage",
        trapLevel: "cppcon-stage",
        difficultyLabel: "Desk Lead",
        standardClause: "[ptr.launder]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=wire-parsing-and-aliasing#trap-hft-aliasing-launder-precondition",
        linkLabel: "Pattern 5 · Wire parsing & UB",
        prompt:
          "A reviewer replaces `std::start_lifetime_as<WireHeader>(rx_bytes)` with `std::launder(reinterpret_cast<const WireHeader*>(rx_bytes))` to compile on C++17. Is that replacement valid?",
        code: `#include <cstddef>
#include <cstdint>
#include <new>

struct WireHeader {
    std::uint32_t seq;
    std::uint32_t len;
};

// rx_bytes came directly from kernel-bypass NIC DMA into a byte buffer.
std::uint32_t read_seq(const std::byte* rx_bytes) {
    const auto* h = std::launder(reinterpret_cast<const WireHeader*>(rx_bytes));
    return h->seq;
}`,
        options: [
          "Yes: `std::launder` implicitly starts the lifetime of any trivially copyable struct",
          "No: `std::launder` never starts an object's lifetime; `[ptr.launder]` requires a `WireHeader` to *already* be alive at that address, so calling it on raw unconstructed DMA bytes is UB",
          "Yes, provided `rx_bytes` is marked `alignas(8)`",
          "No: `std::launder` cannot be used with `reinterpret_cast` on pointer types",
        ],
        correctIndex: 1,
        explanation:
          "The most common misconception about `std::launder` is thinking it 'blesses' raw bytes into an object. It does not: `[ptr.launder]` requires an object of type `WireHeader` to already be within its lifetime at that address. In C++17 (before P0593R6 / `std::start_lifetime_as`), use `std::memcpy` into a local `WireHeader`.",
      },
    ],
  },
  {
    id: "static-dispatch",
    number: 6,
    partTitle: "Wire protocols, dispatch, arenas & ABI",
    title: "Static Polymorphism, Devirtualization & Branchless Hot Paths",
    shortTitle: "Static dispatch",
    subtitle:
      "Trading indirect vtable/BTB misses for C++23 deducing this, catching CRTP sibling-cast bugs, and avoiding short-circuit UB in 'branchless' code.",
    domain: "Dispatch & Branching",
    minutes: 11,
    clauses: ["[class.cdtor]", "[expr.static.cast]", "[expr.bit.and]"],
    signals: [
      {
        cue: "Feed handler or strategy interface dispatches millions of messages per second via a `virtual on_quote()` base class pointer.",
        probe:
          "Checking awareness of vptr indirection, BTB branch misprediction (~15–20 cycle flush), and blocked cross-call inlining.",
      },
      {
        cue: "Code uses CRTP (`template <typename Derived> struct Base`) to eliminate virtual calls.",
        probe:
          "Watching for copy-paste sibling-class UB (`struct B : Base<A>`) and asking how C++23 deducing `this` cleans it up.",
      },
      {
        cue: "A candidate rewrites `&&` into `&` inside a pointer guard to eliminate a conditional branch.",
        probe:
          "Testing exact short-circuit and evaluation guarantees under `[expr.bit.and]` vs `[expr.log.and]`.",
      },
    ],
    mentalModel: [
      "A single virtual call adds more than one pointer dereference: the CPU must fetch the object's `vptr`, read the vtable slot, predict the indirect target in the BTB, and forfeit **inlining** across the boundary. When feed message types alternate unpredictably, each mispredicted indirect branch flushes 15–20 cycles of pipeline work.",
      "When the set of exchange handlers or execution gateways is known at compile time, **static polymorphism** (CRTP, C++23 explicit object parameter / deducing `this`, or `std::variant` with closed dispatch) eliminates the `vptr` completely and lets the optimizer inline straight through the hot loop. Note one classic CRTP footgun: `struct PitchFeed : FeedBase<ItchFeed>` compiles cleanly and performs an invalid downcast UB unless you lock `FeedBase()` private and `friend Derived;`.",
      "Micro-optimizing branches can backfire catastrophically when you confuse bitwise `&` with logical `&&`. Logical `&&` short-circuits and sequences its left operand before its right operand; bitwise `&` evaluates **both** operands unconditionally—immediately dereferencing `nullptr` in `(ptr != nullptr) & (ptr->qty > 0)`.",
    ],
    schematic: {
      title: "vtable-vs-deducing-this.svg",
      archBadge: "Pipeline & Inliner View",
      lanes: [
        {
          title: "Trap: Dynamic Virtual Dispatch",
          subtitle: "Runtime pointer chase blocks optimizer inlining",
          latencyLabel: "~15–20 cyc mispred",
          tone: "trap",
          steps: [
            {
              label: "Load object -> vptr -> vtable[slot]",
              detail: "Extra memory dependency plus +8B per object footprint.",
            },
            {
              label: "BTB predicts indirect jump target",
              detail: "Alternating message types stall & flush CPU pipeline.",
              tag: "BTB miss",
            },
            {
              label: "Cross-boundary inlining blocked",
              detail: "Cannot hoist invariants or dead-code eliminate fields.",
            },
          ],
        },
        {
          title: "HFT Pattern: Concept + Deducing this / [[likely]]",
          subtitle: "Direct call site inlined at compile time",
          latencyLabel: "0 vptr / inlined",
          tone: "hft",
          steps: [
            {
              label: "Constrain concrete handler via C++20 concept",
              detail: "No base-class inheritance or wrong-CRTP sibling bug.",
              tag: "static",
            },
            {
              label: "Dispatch via explicit object parameter",
              detail: "Template instantiates exact concrete handler body.",
            },
            {
              label: "Isolate cold errors with [[unlikely]]",
              detail: "Keeps hot instructions dense inside L1i cache.",
            },
          ],
        },
      ],
      invariant:
        "Invariant: Eliminate indirect calls inside tight loops with concepts, deducing this, or sealed CRTP (private ctor + friend Derived). Never swap && for & when guarding pointers.",
    },
    blueprint: {
      caption: "static_feed_handler.hpp",
      code: `#include <concepts>
#include <cstdint>

template <typename T>
concept FeedProtocol = requires(T& feed, std::uint64_t price, std::uint32_t qty) {
    { feed.on_trade(price, qty) } noexcept;
};

struct FeedDriver {
    template <FeedProtocol Self>
    void dispatch(this Self& self, std::uint64_t price, std::uint32_t qty) noexcept {
        if (qty > 0) [[likely]] {
            self.on_trade(price, qty); // Direct, inlinable call; no vptr
        } else [[unlikely]] {
            self.on_cancel(price);
        }
    }
};

struct ItchFeed : FeedDriver {
    std::uint64_t volume = 0;
    std::uint64_t cancels = 0;

    void on_trade(std::uint64_t, std::uint32_t qty) noexcept { volume += qty; }
    void on_cancel(std::uint64_t) noexcept { ++cancels; }
};`,
      invariants: [
        "Zero `vptr` overhead on `ItchFeed`—object holds only `volume` and `cancels` (16 bytes total).",
        "C++23 deducing `this` (`this Self& self`) removes the need for `static_cast<Derived*>(this)` and eliminates wrong-sibling CRTP UB.",
        "If stuck on C++17/20 CRTP, make the base constructor `private` and declare `friend Derived;` so copy-paste mistakes fail to compile.",
        "Use `[[likely]]` / `[[unlikely]]` to push cold error/cancel branches out of the L1 instruction cache line.",
      ],
    },
    costProfile: [
      {
        dimension: "Per-object memory overhead",
        naive: "+8 bytes vptr per polymorphic instance",
        pattern: "0 bytes overhead with concept/deducing this",
        impact: "Higher L1d density for small orders",
      },
      {
        dimension: "Handler invocation",
        naive: "Indirect call through vtable",
        pattern: "Direct inlined machine instructions",
        impact: "Removes BTB miss flush (~15–20 cycles)",
      },
      {
        dimension: "Wrong CRTP base class bug",
        naive: "Silent UB via static_cast<Sibling*>",
        pattern: "Private ctor + friend Derived / deducing this",
        impact: "Caught immediately at compile time",
      },
    ],
    studyTopics: [
      { slug: "crtp-and-deducing-this", title: "CRTP and deducing this" },
      {
        slug: "inheritance-and-virtual-functions",
        title: "Inheritance and virtual functions",
      },
      { slug: "optional-variant-any", title: "optional, variant and any" },
    ],
    cpprefLinks: [
      { path: "language/crtp", label: "CRTP" },
      { path: "language/virtual", label: "virtual functions" },
      { path: "utility/variant/visit", label: "std::visit" },
      {
        path: "language/attributes/likely",
        label: "[[likely]] / [[unlikely]]",
      },
    ],
    drills: [
      {
        id: "hft-dispatch-virtual-in-ctor",
        companionId: "vtable-layout",
        canonicalPath: "language/virtual",
        topicSlug: "inheritance-and-virtual-functions",
        topicTitle: "Inheritance and virtual functions",
        trapLevel: "subtle",
        difficultyLabel: "Phone Screen",
        standardClause: "[class.cdtor]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=static-dispatch#trap-hft-dispatch-virtual-in-ctor",
        linkLabel: "Pattern 6 · Static dispatch",
        prompt:
          "When constructing `OuchGateway`, which `protocol_name()` implementation executes inside `GatewayBase`'s constructor?",
        code: `struct GatewayBase {
    const char* name = nullptr;
    GatewayBase() : name(protocol_name()) {}
    virtual ~GatewayBase() = default;
    virtual const char* protocol_name() const { return "BASE"; }
};

struct OuchGateway : GatewayBase {
    const char* protocol_name() const override { return "OUCH"; }
};`,
        options: [
          "`OuchGateway::protocol_name()` returns `\"OUCH\"` because the full object being constructed is an `OuchGateway`",
          "`GatewayBase::protocol_name()` returns `\"BASE\"` because during base construction the dynamic type of `*this` is `GatewayBase`",
          "It is ill-formed to call a virtual function inside any constructor",
          "It is always undefined behavior regardless of whether `protocol_name()` is pure virtual",
        ],
        correctIndex: 1,
        explanation:
          "During execution of a base-class constructor (or destructor), derived subobjects do not exist yet, so `[class.cdtor]/4` fixes the dynamic type of `*this` to `GatewayBase`. The call resolves to `GatewayBase::protocol_name()` (`\"BASE\"`). If it were pure virtual and invoked directly/indirectly during construction, behavior would be undefined.",
      },
      {
        id: "hft-dispatch-crtp-wrong-base",
        companionId: "vtable-layout",
        canonicalPath: "language/crtp",
        topicSlug: "crtp-and-deducing-this",
        topicTitle: "CRTP and deducing this",
        trapLevel: "standard-lawyer",
        difficultyLabel: "Onsite Loop",
        standardClause: "[expr.static.cast]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=static-dispatch#trap-hft-dispatch-crtp-wrong-base",
        linkLabel: "Pattern 6 · Static dispatch",
        prompt:
          "Someone copy-pasted `ItchFeed` to create `PitchFeed` and forgot to update the CRTP template argument. What happens, and what one-line pattern prevents it at compile time?",
        code: `template <typename Derived>
struct FeedBase {
    int poll() { return static_cast<Derived*>(this)->on_msg(); }
};

struct ItchFeed : FeedBase<ItchFeed> {
    int on_msg() { return 1; }
};

struct PitchFeed : FeedBase<ItchFeed> { // copy-paste bug!
    int on_msg() { return 2; }
};`,
        options: [
          "The compiler automatically rejects `PitchFeed` because `Derived` does not match the enclosing class",
          "It compiles cleanly and is UB at runtime because `this` is not an `ItchFeed`; make `FeedBase()` `private` and add `friend Derived;` (or use C++23 deducing `this`)",
          "It safely dispatches to `PitchFeed::on_msg()` and returns `2`",
          "It fails at link time with a duplicate symbol error",
        ],
        correctIndex: 1,
        explanation:
          "Because `PitchFeed` derives from `FeedBase<ItchFeed>`, `static_cast<ItchFeed*>(this)` is a legal base-to-derived cast syntax—it compiles with zero warnings even though the dynamic object is a `PitchFeed`, producing UB (`[expr.static.cast]/11`). Making `FeedBase`'s constructor `private` with `friend Derived;` causes `PitchFeed`'s constructor to fail immediately at compile time.",
      },
      {
        id: "hft-dispatch-branchless-bitwise-and",
        companionId: "vtable-layout",
        canonicalPath: "language/attributes/likely",
        topicSlug: "crtp-and-deducing-this",
        topicTitle: "CRTP and deducing this",
        trapLevel: "cppcon-stage",
        difficultyLabel: "Desk Lead",
        standardClause: "[expr.bit.and]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=static-dispatch#trap-hft-dispatch-branchless-bitwise-and",
        linkLabel: "Pattern 6 · Static dispatch",
        prompt:
          "To eliminate a predicted branch, an engineer swaps `&&` for bitwise `&` in the hot-path guard below. What happens when `ord == nullptr`?",
        code: `struct Order {
    int qty = 0;
};

bool is_active(const Order* ord) noexcept {
    return (ord != nullptr) & (ord->qty > 0);
}`,
        options: [
          "Safe and branchless: `(ord != nullptr)` evaluates to `0`, masking out the right operand",
          "Undefined behavior / segfault: bitwise `&` does NOT short-circuit, so `ord->qty` is dereferenced unconditionally even when `ord == nullptr`",
          "Identical to `&&` on x86-64 because both compile to `cmov`",
          "Ill-formed because `&` cannot accept two `bool` operands",
        ],
        correctIndex: 1,
        explanation:
          "Bitwise `&` accepts two `bool` operands (via integral promotion to `int`), which makes this silently compile. Unlike logical `&&`, `&` has no short-circuit guarantee and unconditionally evaluates both sides, dereferencing `nullptr` immediately when `ord == nullptr`. Never convert pointer-guarding `&&` into `&`.",
      },
    ],
  },
  {
    id: "zero-allocation-arenas",
    number: 7,
    partTitle: "Wire protocols, dispatch, arenas & ABI",
    title: "Zero-Allocation Hot Paths, PMR Arenas & SSO/SBO Traps",
    shortTitle: "Arenas & SBO traps",
    subtitle:
      "Hidden allocations inside std::function and std::pmr::vector<std::string>, null_memory_resource guards, and why memcpy destroys libstdc++ SSO strings.",
    domain: "Memory & Allocation",
    minutes: 13,
    clauses: [
      "[func.wrap.func]",
      "[mem.poly.allocator.class]",
      "[basic.types.general]",
    ],
    signals: [
      {
        cue: "Interviewer asks how to eliminate `malloc`/`new` during market hours or diagnose unexplained multi-microsecond tail spikes.",
        probe:
          "Testing pre-faulted monotonic arenas, `std::pmr::null_memory_resource()`, and hidden allocation sources like `std::function`.",
      },
      {
        cue: "Code stores `std::string` inside `std::pmr::vector<std::string>` backed by a stack buffer.",
        probe:
          "Checking whether you know allocator propagation requires `std::pmr::string` (uses-allocator construction).",
      },
      {
        cue: "Someone proposes moving a vector of `std::string` objects with `std::memcpy` / `realloc` to beat move constructors.",
        probe:
          "Probing trivial copyability and libstdc++'s self-referential SSO pointer (`_M_p` pointing inside `_M_local_buf`).",
      },
    ],
    mentalModel: [
      "A single unexpected `::operator new` on the hot path can trigger a malloc arena lock or a kernel minor page fault (~1–3 µs)—wiping out hundreds of nanoseconds of careful optimization. The hardest bugs are **silent allocations**: capturing lambdas exceeding `std::function`'s small-buffer optimization (SBO, often 16–24 bytes), or `std::pmr::monotonic_buffer_resource` silently overflowing to `std::pmr::new_delete_resource()` when you forget to pass `std::pmr::null_memory_resource()` as upstream.",
      "PMR allocators propagate *only* to nested types that opt into `polymorphic_allocator`. `std::pmr::vector<std::string> v{&arena};` keeps the vector's backing array in `arena`, but every long `std::string` element still calls global `::operator new` because `std::string` uses `std::allocator<char>`. Use `std::pmr::vector<std::pmr::string>` so both layers pull from the arena.",
      "Never relocate non-trivially-copyable objects like `std::string` with `std::memcpy`. On GCC (`libstdc++`), a short string (`<= 15` chars) stores a raw pointer inside the object **pointing directly at its own inline `_M_local_buf` member**. Copying the bytes verbatim leaves the destination string pointing back at the *old* object's stack or freed heap buffer—guaranteeing corruption on the next read or move.",
    ],
    schematic: {
      title: "pmr-arena-vs-malloc.svg",
      archBadge: "Zero-Allocation Hot Path",
      lanes: [
        {
          title: "Trap: Hidden malloc & Overflow",
          subtitle: "std::function SBO miss + unguarded PMR upstream",
          latencyLabel: "~1,500 ns spike",
          tone: "trap",
          steps: [
            {
              label: "std::function wraps 48B lambda",
              detail: "Exceeds 16–24B SBO; silently invokes ::operator new.",
              tag: "heap",
            },
            {
              label: "pmr::vector<std::string> pushes 40-char symbol",
              detail: "std::string ignores PMR arena and hits global allocator.",
            },
            {
              label: "Arena overflows into new_delete_resource()",
              detail: "Contends on malloc lock or triggers minor page fault.",
            },
          ],
        },
        {
          title: "HFT Pattern: Stack Arena + null_memory_resource",
          subtitle: "Deterministic bump pointer with hard overflow guard",
          latencyLabel: "~2 cycles bump",
          tone: "hft",
          steps: [
            {
              label: "alignas(64) std::byte buf[4096] pre-faulted",
              detail: "Resident in L1/L2 cache; zero OS faults during session.",
            },
            {
              label: "Wire upstream = std::pmr::null_memory_resource()",
              detail: "Guarantees accidental spillover fails loudly in tests.",
              tag: "no-heap",
            },
            {
              label: "Use pmr::string & template callbacks",
              detail: "Zero virtual type-erasure allocations on the hot path.",
            },
          ],
        },
      ],
      invariant:
        "Invariant: Wire null_memory_resource() upstream on hot-path PMR arenas, nest pmr::string inside pmr::vector, and never memcpy types failing is_trivially_copyable_v.",
    },
    blueprint: {
      caption: "hot_path_arena.hpp",
      code: `#include <cstddef>
#include <memory_resource>
#include <string>
#include <string_view>
#include <vector>

template <std::size_t Bytes>
class HotPathArena {
public:
    HotPathArena() noexcept
        // null_memory_resource forbids silent fallback to global ::operator new.
        : resource_(storage_, Bytes, std::pmr::null_memory_resource()) {}

    std::pmr::memory_resource* get() noexcept { return &resource_; }

    // Call between messages once prior containers have been destroyed.
    void reset() noexcept { resource_.release(); }

private:
    alignas(64) std::byte storage_[Bytes];
    std::pmr::monotonic_buffer_resource resource_;
};

inline std::size_t parse_symbols(std::string_view a, std::string_view b) {
    HotPathArena<4096> arena;
    // Both vector storage AND string buffers allocate from arena.
    std::pmr::vector<std::pmr::string> symbols{arena.get()};
    symbols.reserve(2);
    symbols.emplace_back(a);
    symbols.emplace_back(b);
    return symbols[0].size() + symbols[1].size();
}`,
      invariants: [
        "Pass `std::pmr::null_memory_resource()` as the upstream resource so arena exhaustion throws `std::bad_alloc` instead of silently calling `malloc`.",
        "Always match nested container element types (`std::pmr::vector<std::pmr::string>`) so uses-allocator construction propagates the arena.",
        "Avoid `std::function` in hot loops—use templated callables or non-owning function references.",
        "Pre-touch (`mlock` / page-fault) heap-backed arena memory at startup before market open.",
      ],
    },
    costProfile: [
      {
        dimension: "Per-message temporary buffer",
        naive: "new/malloc (~30–2,000 ns tail)",
        pattern: "monotonic_buffer_resource (~2 cycles)",
        impact: "Predictable deterministic p99.9",
      },
      {
        dimension: "Callback storage (48B lambda)",
        naive: "std::function heap allocates on create/copy",
        pattern: "Template parameter F&& (zero bytes)",
        impact: "Inlines callback body with 0 allocs",
      },
      {
        dimension: "Relocating std::string array",
        naive: "std::memcpy (dangles libstdc++ SSO ptr)",
        pattern: "std::uninitialized_move_n (noexcept move)",
        impact: "Safe across all standard libraries",
      },
    ],
    studyTopics: [
      { slug: "allocators-and-pmr", title: "Allocators and PMR" },
      { slug: "callable-wrappers", title: "Callable wrappers" },
      { slug: "strings-and-string-view", title: "Strings and string_view" },
      {
        slug: "inplace-vector-and-new-containers",
        title: "inplace_vector and new containers",
      },
    ],
    cpprefLinks: [
      {
        path: "memory/monotonic_buffer_resource",
        label: "std::pmr::monotonic_buffer_resource",
      },
      { path: "memory/new/operator_new", label: "operator new" },
      { path: "container/inplace_vector", label: "std::inplace_vector" },
    ],
    drills: [
      {
        id: "hft-alloc-std-function-sbo",
        companionId: "lambda-closures",
        canonicalPath: "memory/new/operator_new",
        topicSlug: "callable-wrappers",
        topicTitle: "Callable wrappers",
        trapLevel: "subtle",
        difficultyLabel: "Phone Screen",
        standardClause: "[func.wrap.func]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=zero-allocation-arenas#trap-hft-alloc-std-function-sbo",
        linkLabel: "Pattern 7 · Arenas & SBO traps",
        prompt:
          "Why does constructing `std::function` with the lambda below trigger a global heap allocation on every order even though there is no `new` or container anywhere inside the lambda?",
        code: `#include <array>
#include <cstdint>
#include <functional>

void enqueue_callback(std::array<std::uint64_t, 6> ctx) {
    std::function<std::uint64_t()> cb = [ctx]() { return ctx[0]; };
    (void)cb();
}`,
        options: [
          "`std::function` always heap-allocates every lambda regardless of size",
          "The 48-byte capturing lambda exceeds `std::function`'s small-buffer optimization (SBO, typically 16–24 bytes), so construction silently calls `::operator new`",
          "The lambda is missing the `mutable` keyword",
          "`std::array` allocates its backing storage on the heap when captured by value",
        ],
        correctIndex: 1,
        explanation:
          "`std::function` uses an implementation-defined inline buffer (typically 16–24 bytes on 64-bit libstdc++/libc++). Once a callable exceeds SBO capacity (here `ctx` is 48 bytes), `std::function` silently allocates on the global heap during construction and on every copy. Prefer templated callbacks on hot paths, or a fixed-capacity non-allocating wrapper.",
      },
      {
        id: "hft-alloc-pmr-nested-string",
        companionId: "smart-pointers",
        canonicalPath: "memory/monotonic_buffer_resource",
        topicSlug: "allocators-and-pmr",
        topicTitle: "Allocators and PMR",
        trapLevel: "standard-lawyer",
        difficultyLabel: "Onsite Loop",
        standardClause: "[mem.poly.allocator.class]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=zero-allocation-arenas#trap-hft-alloc-pmr-nested-string",
        linkLabel: "Pattern 7 · Arenas & SBO traps",
        prompt:
          "You backed a `std::pmr::vector` with a stack buffer, yet a global `operator new` hook still fires on `emplace_back`. What are the two missing pieces?",
        code: `#include <cstddef>
#include <memory_resource>
#include <string>
#include <vector>

void record_symbols() {
    std::byte buf[1024];
    std::pmr::monotonic_buffer_resource arena(buf, sizeof(buf));
    std::pmr::vector<std::string> syms{&arena};
    syms.emplace_back("ESH2027_VERY_LONG_FUTURES_SYMBOL_IDENTIFIER");
}`,
        options: [
          "`buf` must be `static` and `syms.reserve(1)` must be called first",
          "`std::string` ignores `arena` (use `std::pmr::string` for allocator propagation), and `arena` defaults to `new_delete_resource()` upstream (pass `std::pmr::null_memory_resource()` to catch overflow)",
          "`std::pmr::monotonic_buffer_resource` only supports trivially copyable element types",
          "Passing `&arena` by pointer violates `std::pmr::vector`'s constructor contract",
        ],
        correctIndex: 1,
        explanation:
          "Uses-allocator construction only propagates `&arena` into element types that declare `allocator_type` convertible from `std::pmr::polymorphic_allocator`. `std::string` uses `std::allocator<char>`, so its 43-byte buffer hits global `operator new`. Switching to `std::pmr::string` fixes propagation, and passing `std::pmr::null_memory_resource()` as upstream stops silent heap spillover when `buf` fills.",
      },
      {
        id: "hft-alloc-sso-memcpy-ub",
        companionId: "container-invalidation",
        canonicalPath: "language/ub",
        topicSlug: "strings-and-string-view",
        topicTitle: "Strings and string_view",
        trapLevel: "cppcon-stage",
        difficultyLabel: "Desk Lead",
        standardClause: "[basic.types.general]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=zero-allocation-arenas#trap-hft-alloc-sso-memcpy-ub",
        linkLabel: "Pattern 7 · Arenas & SBO traps",
        prompt:
          "An engineer uses `std::memcpy` to relocate a buffer of `std::string` tickers containing `\"AAPL\"` and `\"MSFT\"`, arguing short strings hold no heap pointers. Why does it crash specifically on Linux GCC (`libstdc++`)?",
        code: `#include <cstddef>
#include <cstring>
#include <string>

void relocate(std::string* dst, const std::string* src, std::size_t n) {
    // src contains short SSO strings like "AAPL"
    std::memcpy(dst, src, n * sizeof(std::string));
}`,
        options: [
          "`std::string` is trivially copyable on GCC, so `memcpy` only fails on Clang",
          "`std::string` is not trivially copyable, and `libstdc++` SSO stores an internal pointer aimed at the object's *own* `_M_local_buf` member—so `memcpy` leaves `dst` pointing back into `src`'s memory",
          "`memcpy` clears the null terminator on strings shorter than 8 bytes",
          "Short-string optimization only activates under `-O3`",
        ],
        correctIndex: 1,
        explanation:
          "Relocating objects with `std::memcpy` is valid only for trivially copyable types (`std::is_trivially_copyable_v<T>`). In GCC's `libstdc++`, SSO stores a pointer `_M_dataplus._M_p` pointing directly into the object's own inline `_M_local_buf` array. After `memcpy`, `dst[i]` points into `src[i]`'s old address—producing silent dangling reads and corruption when `src` is reused or destroyed.",
      },
    ],
  },
  {
    id: "forwarding-and-abi",
    number: 8,
    partTitle: "Wire protocols, dispatch, arenas & ABI",
    title: "Forwarding References, Strong Types & System V Register ABI",
    shortTitle: "Forwarding & ABI",
    subtitle:
      "Named rvalue references as lvalues, why an empty destructor forces 8-byte structs onto the stack on x86-64, and greedy forwarding constructors.",
    domain: "Templates & ABI",
    minutes: 12,
    clauses: ["[basic.lval]", "[class.prop]", "[over.ics.rank]"],
    signals: [
      {
        cue: "A wrapper struct like `struct OrderId { uint64_t v; };` gains a custom empty destructor `~OrderId() {}` or user-declared copy constructor.",
        probe:
          "Testing Itanium C++ / System V x86-64 ABI rules: trivial-for-calls (`%rdi`/`%rax` registers) vs non-trivial stack spill via hidden pointer.",
      },
      {
        cue: "A template constructor `template <typename T> Wrapper(T&&)` sits next to a copy constructor `Wrapper(const Wrapper&)`.",
        probe:
          "Probing overload resolution when copying a *non-const* lvalue `Wrapper` (exact match beats qualification conversion).",
      },
      {
        cue: "A helper function takes `Order&& ord` and calls `send(ord)` expecting move dispatch.",
        probe:
          "Checking the foundational distinction: an expression naming an rvalue-reference variable is still an **lvalue**.",
      },
    ],
    mentalModel: [
      "Strong types like `struct PriceTicks { int64_t raw; };` are zero-overhead in HFT *only* while they remain **trivial for the purposes of calls**. On Linux x86-64 (System V / Itanium C++ ABI), adding even an empty user-provided destructor `~PriceTicks() {}` forces the compiler to pass and return the 8-byte struct via a hidden stack pointer instead of `%rdi` and `%rax`—and simultaneously suppresses implicit move operations.",
      "Inside `void relay(Order&& ord)`, the *declared type* of `ord` is `Order&&`, yet the *expression* `ord` has a name and therefore is an **lvalue** (`[basic.lval]`). Calling `send(ord)` binds to `const Order&`, never `Order&&`. Use `std::move(ord)` for concrete rvalue references and `std::forward<T>(x)` for forwarding references (`T&&` where `T` is deduced).",
      "Forwarding-reference constructors are notoriously greedy. Given `Wrapper(const Wrapper&)` and unconstrained `template <typename T> Wrapper(T&&)`, copying a **non-const** lvalue `Wrapper a; Wrapper b(a);` deduces `T = Wrapper&` and collapses to `Wrapper(Wrapper&)`. Because an exact non-const match beats adding `const`, the template hijacks the copy constructor! Constrain it with `requires (!std::same_as<std::remove_cvref_t<T>, Wrapper>)`.",
    ],
    schematic: {
      title: "sysv-abi-register-vs-spill.svg",
      archBadge: "x86-64 System V / Itanium ABI",
      lanes: [
        {
          title: "Trap: ~OrderId() {} (User-provided dtor)",
          subtitle: "Non-trivial for calls; spills 8-byte int to stack",
          latencyLabel: "Stack spill + hidden ptr",
          tone: "trap",
          steps: [
            {
              label: "Caller allocates temporary on stack [rsp]",
              detail: "Writes 8-byte id to memory before jumping into callee.",
              tag: "spill",
            },
            {
              label: "Passes hidden pointer inside %rdi",
              detail: "Callee must dereference memory instead of reading %rdi.",
            },
            {
              label: "Suppresses implicit move ctor/assign",
              detail: "Turns potential moves into copies across containers.",
            },
          ],
        },
        {
          title: "HFT Pattern: = default Special Members",
          subtitle: "Trivial for calls; pure register passing",
          latencyLabel: "%rdi / %rax registers",
          tone: "hft",
          steps: [
            {
              label: "Caller passes OrderId directly in %rdi",
              detail: "Zero stack traffic; identical asm to bare uint64_t.",
              tag: "reg ABI",
            },
            {
              label: "Callee returns OrderId directly in %rax",
              detail: "Verified by static_assert(is_trivially_copyable_v<T>).",
            },
            {
              label: "Constrained forwarding ctor via C++20 requires",
              detail: "Never hijacks copy/move of non-const sibling wrappers.",
            },
          ],
        },
      ],
      invariant:
        "Invariant: Keep strong scalar wrappers defaulted and assert is_trivially_copyable_v so they stay in %rdi/%rax registers. Always constrain single-arg forwarding constructors.",
    },
    blueprint: {
      caption: "strong_price_and_wrapper.hpp",
      code: `#include <concepts>
#include <cstdint>
#include <type_traits>
#include <utility>

struct PriceTicks {
    std::int64_t raw = 0;

    // Defaulted (not {}) so System V ABI passes/returns in %rdi / %rax.
    ~PriceTicks() = default;
    constexpr bool operator==(const PriceTicks&) const noexcept = default;
};

static_assert(std::is_trivially_copyable_v<PriceTicks>);
static_assert(sizeof(PriceTicks) == sizeof(std::int64_t));

template <typename Payload>
class Envelope {
public:
    template <typename T>
        requires (!std::same_as<std::remove_cvref_t<T>, Envelope> &&
                  std::constructible_from<Payload, T>)
    explicit Envelope(T&& value) noexcept(std::is_nothrow_constructible_v<Payload, T>)
        : payload_(std::forward<T>(value)) {}

    Envelope(const Envelope&) = default;
    Envelope(Envelope&&) noexcept = default;

    const Payload& get() const noexcept { return payload_; }

private:
    Payload payload_;
};`,
      invariants: [
        "Always write `= default;` instead of `{}` for trivial destructors/copy ops on small value types so they remain register-passed under System V x86-64.",
        "Guard single-parameter forwarding constructors with `requires (!std::same_as<std::remove_cvref_t<T>, Self>)`.",
        "Forward `T&&` with `std::forward<T>(x)` and move concrete `X&&` parameters with `std::move(x)`—remember named rvalue refs are lvalues.",
        "Propagate `noexcept(std::is_nothrow_constructible_v<Payload, T>)` through generic forwarding wrappers.",
      ],
    },
    costProfile: [
      {
        dimension: "8-byte strong type parameter passing",
        naive: "Empty ~T() {} spills to stack + hidden ptr",
        pattern: "~T() = default passes directly in %rdi/%rax",
        impact: "Matches bare uint64_t machine code",
      },
      {
        dimension: "Copy non-const Wrapper(w)",
        naive: "Unconstrained T&& hijacks copy ctor",
        pattern: "requires (!same_as<remove_cvref_t<T>, Self>)",
        impact: "Predictable overload resolution",
      },
      {
        dimension: "Forwarding inside helper(Order&& o)",
        naive: "send(o) dispatches to const Order&",
        pattern: "send(std::move(o)) dispatches to Order&&",
        impact: "Prevents silent copy in wrapper layers",
      },
    ],
    studyTopics: [
      {
        slug: "forwarding-references-and-perfect-forwarding",
        title: "Forwarding references and perfect forwarding",
      },
      {
        slug: "type-traits-and-metaprogramming",
        title: "Type traits and metaprogramming",
      },
      { slug: "sfinae-and-concepts", title: "SFINAE and concepts" },
    ],
    cpprefLinks: [
      { path: "utility/forward", label: "std::forward" },
      {
        path: "types/is_trivially_copyable",
        label: "std::is_trivially_copyable",
      },
      {
        path: "language/attributes/no_unique_address",
        label: "[[no_unique_address]]",
      },
    ],
    drills: [
      {
        id: "hft-abi-named-rvalue-is-lvalue",
        companionId: "move-and-forwarding",
        canonicalPath: "utility/forward",
        topicSlug: "forwarding-references-and-perfect-forwarding",
        topicTitle: "Forwarding references and perfect forwarding",
        trapLevel: "subtle",
        difficultyLabel: "Phone Screen",
        standardClause: "[basic.lval]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=forwarding-and-abi#trap-hft-abi-named-rvalue-is-lvalue",
        linkLabel: "Pattern 8 · Forwarding & ABI",
        prompt:
          "Inside `relay(Order&& ord)`, which overload of `send` is invoked by `send(ord);`?",
        code: `struct Order { int id = 0; };

int send(const Order&) { return 1; }
int send(Order&&)      { return 2; }

int relay(Order&& ord) {
    return send(ord);
}`,
        options: [
          "`send(Order&&)` returning `2`, because `ord` has type `Order&&`",
          "`send(const Order&)` returning `1`, because a named rvalue-reference variable is an **lvalue** expression",
          "Ambiguous overload error at compile time",
          "`send(Order&&)` in C++23 due to implicit move on parameters",
        ],
        correctIndex: 1,
        explanation:
          "Type and value category are orthogonal. Although `ord` has declared type `Order&&`, it has a name, so as an expression `ord` is an lvalue (`[basic.lval]`). An lvalue cannot bind to `Order&&`, so `send(const Order&)` wins and returns `1`. Write `send(std::move(ord))` to cast `ord` back to an xvalue.",
      },
      {
        id: "hft-abi-empty-dtor-register-spill",
        companionId: "vtable-layout",
        canonicalPath: "types/is_trivially_copyable",
        topicSlug: "type-traits-and-metaprogramming",
        topicTitle: "Type traits and metaprogramming",
        trapLevel: "standard-lawyer",
        difficultyLabel: "Onsite Loop",
        standardClause: "[class.prop]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=forwarding-and-abi#trap-hft-abi-empty-dtor-register-spill",
        linkLabel: "Pattern 8 · Forwarding & ABI",
        prompt:
          "Compare these two 8-byte strong-type ID wrappers on Linux x86-64 (System V ABI). What performance regression does `~SlowId() {}` cause?",
        code: `#include <cstdint>

struct FastId {
    std::uint64_t value;
    ~FastId() = default;
};

struct SlowId {
    std::uint64_t value;
    ~SlowId() {}
};

FastId bump_fast(FastId id) noexcept { return {id.value + 1}; }
SlowId bump_slow(SlowId id) noexcept { return {id.value + 1}; }`,
        options: [
          "None: modern optimizers treat `{}` and `= default` identically across ABI boundaries",
          "`~SlowId() {}` makes `SlowId` non-trivial for the purposes of calls under the Itanium/System V ABI—forcing pass-by-value and return-by-value out of `%rdi`/`%rax` registers onto stack memory via hidden pointers—and suppresses implicit move ops",
          "`SlowId` becomes 16 bytes wide due to an implicit vptr",
          "`SlowId` is no longer allowed in `std::vector`",
        ],
        correctIndex: 1,
        explanation:
          "Even an empty user-provided destructor `{}` prevents a class from being trivially copyable or trivial for calls in the Itanium C++ ABI (used on Linux x86-64). Callers must spill `SlowId` onto the stack and pass a hidden address in `%rdi`, killing register-only passing that `FastId` keeps. Always prefer `= default;` and assert `std::is_trivially_copyable_v<T>`.",
      },
      {
        id: "hft-abi-greedy-forwarding-ctor",
        companionId: "overload-lookup",
        canonicalPath: "utility/forward",
        topicSlug: "forwarding-references-and-perfect-forwarding",
        topicTitle: "Forwarding references and perfect forwarding",
        trapLevel: "cppcon-stage",
        difficultyLabel: "Desk Lead",
        standardClause: "[over.ics.rank]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=forwarding-and-abi#trap-hft-abi-greedy-forwarding-ctor",
        linkLabel: "Pattern 8 · Forwarding & ABI",
        prompt:
          "In the code below, which constructor does `Envelope b(a);` select, and why?",
        code: `#include <utility>

struct Envelope {
    int id = 0;

    Envelope() = default;
    Envelope(const Envelope& other) : id(other.id) {}

    template <typename T>
    explicit Envelope(T&& x) : id(std::forward<T>(x)) {}
};

void clone() {
    Envelope a{};
    Envelope b(a); // <-- selects which constructor?
}`,
        options: [
          "The non-template copy constructor `Envelope(const Envelope&)` always beats any constructor template",
          "The forwarding constructor template `Envelope(T&&)` is instantiated as `Envelope(Envelope&)`—an exact match for non-const lvalue `a`—beating `Envelope(const Envelope&)` (which needs a `const` qualification conversion), causing a compile error inside `: id(...)`",
          "The compiler implicitly deletes `Envelope(T&&)` whenever `T` is `Envelope`",
          "It selects `Envelope(const Envelope&)` because `explicit` disables templates during direct initialization",
        ],
        correctIndex: 1,
        explanation:
          "Overload resolution prefers a template only as a tie-breaker when conversion sequences are equally good. For non-const lvalue `a`, instantiating `Envelope(T&&)` with `T = Envelope&` gives `Envelope(Envelope&)` (exact match), which *strictly beats* `Envelope(const Envelope&)` (requires adding `const`). Constrain the template with `requires (!std::same_as<std::remove_cvref_t<T>, Envelope>)`.",
      },
    ],
  },
  {
    id: "flat-containers-and-invalidation",
    number: 9,
    partTitle: "Containers, views, compile-time & errors",
    title: "Flat Containers, Transparent Lookup & Reference Invalidation",
    shortTitle: "Flat containers",
    subtitle:
      "Pointer-chasing cache misses in std::unordered_map, zero-allocation heterogeneous lookup via is_transparent, flat_map invalidation, and clear() bucket bloat.",
    domain: "Containers & Cache",
    minutes: 13,
    clauses: ["[unord.req]", "[vector.modifiers]", "[flatmap.overview]"],
    signals: [
      {
        cue: "Hot order-book lookup calls `unordered_map<std::string, Quote>::find(std::string_view)` or `find(\"AAPL_...\")`.",
        probe:
          "Testing whether you catch the temporary `std::string` allocation on every lookup and enable C++20 heterogeneous lookup on both `Hash` and `KeyEqual`.",
      },
      {
        cue: "Code keeps a reference or pointer to an element inside `std::vector` or C++23 `std::flat_map` across `emplace()` / `insert()`.",
        probe:
          "Contrasting node-based containers (stable references on rehash) against contiguous containers (both iterators and references invalidated).",
      },
      {
        cue: "An engine clears an `unordered_map` after a burst of 2M symbols and loops over it on the quiet path.",
        probe:
          "Probing whether you know `clear()` retains `bucket_count()`, keeping megabytes of empty buckets allocated and scanned.",
      },
    ],
    mentalModel: [
      "`std::unordered_map` is a **node-based** linked-list hash table mandated by standard reference stability. Every `emplace` hits `::operator new` for a separate node, and every `find` chases a bucket pointer into a random heap cache line (~40–100 ns L3/DRAM miss). For small or bounded price ladders and symbol tables, contiguous C++23 **`std::flat_map`** or an open-addressed flat table packs ~4–8 entries per 64-byte cache line.",
      "Passing a `std::string_view` or string literal to `std::unordered_map<std::string, V>::find()` allocates and destroys a temporary `std::string` on **every lookup** unless heterogeneous lookup is enabled. In C++20, you must add `using is_transparent = void;` to **both** the custom `Hash` functor and `KeyEqual` (`std::equal_to<>`).",
      "Always pair contiguous speed with the right invalidation rule: `std::unordered_map` rehash invalidates *iterators* but preserves *pointers/references* to elements; `std::flat_map` and `std::vector` shift contiguous arrays in memory, so inserting or erasing invalidates **both** iterators and element references.",
    ],
    schematic: {
      title: "unordered-map-vs-flat-map.svg",
      archBadge: "Heap Nodes vs Contiguous Cache Lines",
      lanes: [
        {
          title: "Trap: std::unordered_map<std::string, Quote>",
          subtitle: "Bucket array -> scattered heap nodes + temp string",
          latencyLabel: "~85 ns + alloc",
          tone: "trap",
          steps: [
            {
              label: "find(\"ESH2027_CALL_6100\") allocates std::string",
              detail: "Missing is_transparent triggers heap alloc on >15 chars.",
              tag: "malloc",
            },
            {
              label: "Bucket lookup chases node* across heap",
              detail: "Each probe touches a cold cache line in L3/DRAM.",
              tag: "L3 miss",
            },
            {
              label: "clear() keeps 2M empty buckets allocated",
              detail: "Subsequent scans zero or walk megabytes of dead slots.",
            },
          ],
        },
        {
          title: "HFT Pattern: Transparent Hash / std::flat_map",
          subtitle: "Zero-alloc lookup over dense cache-resident arrays",
          latencyLabel: "~6–15 ns L1/L2",
          tone: "hft",
          steps: [
            {
              label: "Hash & Equal declare using is_transparent = void",
              detail: "find(std::string_view) compares bytes directly in place.",
              tag: "0-alloc",
            },
            {
              label: "Contiguous std::flat_map keys/values arrays",
              detail: "Binary search scans packed keys in L1 cache.",
            },
            {
              label: "Store keys/indices instead of &element refs",
              detail: "Never dangle when contiguous vectors shift on insert.",
            },
          ],
        },
      ],
      invariant:
        "Invariant: Define is_transparent on both Hash and KeyEqual for unordered_map zero-alloc lookups. Never hold element references across flat_map or vector mutations.",
    },
    blueprint: {
      caption: "transparent_and_flat_book.hpp",
      code: `#include <cstddef>
#include <cstdint>
#include <flat_map>
#include <functional>
#include <string>
#include <string_view>
#include <unordered_map>

struct TransparentStringHash {
    using is_transparent = void;

    std::size_t operator()(std::string_view sv) const noexcept {
        return std::hash<std::string_view>{}(sv);
    }
    std::size_t operator()(const std::string& s) const noexcept {
        return std::hash<std::string_view>{}(s);
    }
};

using SymbolMap = std::unordered_map<
    std::string,
    std::int64_t,
    TransparentStringHash,
    std::equal_to<>>; // std::equal_to<> is transparent.

inline std::int64_t lookup_position(const SymbolMap& pos, std::string_view sym) noexcept {
    // Zero temporary std::string allocation even for >15-char option symbols.
    if (auto it = pos.find(sym); it != pos.end()) {
        return it->second;
    }
    return 0;
}

// Dense contiguous price -> qty ladder (C++23).
using PriceLadder = std::flat_map<std::int64_t, std::uint32_t, std::greater<>>;`,
      invariants: [
        "Both `Hash` (`TransparentStringHash`) and `KeyEqual` (`std::equal_to<>`) must define `using is_transparent = void;` for C++20 heterogeneous `find(string_view)`.",
        "Use `std::flat_map` for read-heavy small/medium sorted maps (like price ladders); avoid frequent random inserts into huge flat maps (O(N) shifts).",
        "Never store `Quote&` or `Quote*` into a `std::vector` or `std::flat_map` across calls that may insert or erase.",
        "After an extreme burst in `std::unordered_map`, swap with a fresh map (`SymbolMap{}.swap(map)`) if you need to reclaim bucket array memory.",
      ],
    },
    costProfile: [
      {
        dimension: "find(\"LONG_OPTION_SYMBOL\")",
        naive: "Allocates temporary std::string per call",
        pattern: "Heterogeneous find(string_view) (0 allocs)",
        impact: "Eliminates malloc on every tick lookup",
      },
      {
        dimension: "Scanning 64 price levels",
        naive: "std::map chases 64 heap tree nodes",
        pattern: "std::flat_map scans contiguous arrays",
        impact: "Fits inside ~16 L1 cache lines",
      },
      {
        dimension: "Memory after spike + clear()",
        naive: "unordered_map retains huge bucket_count()",
        pattern: "Swap with fresh bounded map post-spike",
        impact: "Prevents empty-bucket scan stalls",
      },
    ],
    studyTopics: [
      {
        slug: "associative-and-unordered-containers",
        title: "Associative and unordered containers",
      },
      {
        slug: "container-adaptors-and-flat-containers",
        title: "Container adaptors and flat containers",
      },
      { slug: "iterator-invalidation", title: "Iterator invalidation" },
      {
        slug: "node-handles-and-heterogeneous-lookup",
        title: "Node handles and heterogeneous lookup",
      },
    ],
    cpprefLinks: [
      { path: "container/flat_map", label: "std::flat_map" },
      { path: "container/unordered_map", label: "std::unordered_map" },
      { path: "container/vector", label: "std::vector" },
    ],
    drills: [
      {
        id: "hft-containers-transparent-find",
        companionId: "container-invalidation",
        canonicalPath: "container/unordered_map",
        topicSlug: "node-handles-and-heterogeneous-lookup",
        topicTitle: "Node handles and heterogeneous lookup",
        trapLevel: "subtle",
        difficultyLabel: "Phone Screen",
        standardClause: "[unord.req]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=flat-containers-and-invalidation#trap-hft-containers-transparent-find",
        linkLabel: "Pattern 9 · Flat containers",
        prompt:
          "A profiler shows `operator new` firing inside `lookup()` every time a 24-character option symbol arrives, even though the map is never mutated. Why, and what fixes it?",
        code: `#include <string>
#include <string_view>
#include <unordered_map>

int lookup(const std::unordered_map<std::string, int>& book,
           std::string_view sym) {
    auto it = book.find(sym.data()); // assume null-terminated for drill
    return it == book.end() ? 0 : it->second;
}`,
        options: [
          "`std::unordered_map::find` is always allocating internally to hash keys",
          "Without heterogeneous lookup, `find` converts `sym.data()` to a temporary `std::string` (heap-allocating when >15 chars); define `using is_transparent = void;` on *both* custom `Hash` and `KeyEqual` (`std::equal_to<>`) and pass `sym`",
          "Only `KeyEqual` needs `is_transparent`; `std::hash<std::string>` already accepts `std::string_view`",
          "Switching to `book.at(...)` avoids creating a temporary `std::string`",
        ],
        correctIndex: 1,
        explanation:
          "By default, `std::unordered_map<std::string, int>::find` expects `const std::string&`, constructing a temporary `std::string` on every call (allocating whenever the symbol exceeds SSO capacity). Heterogeneous lookup (`[unord.req]`) activates in C++20 only when **both** `Hash` and `KeyEqual` declare `using is_transparent = void;`.",
      },
      {
        id: "hft-containers-ref-invalidation",
        companionId: "container-invalidation",
        canonicalPath: "container/flat_map",
        topicSlug: "iterator-invalidation",
        topicTitle: "Iterator invalidation",
        trapLevel: "standard-lawyer",
        difficultyLabel: "Onsite Loop",
        standardClause: "[vector.modifiers]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=flat-containers-and-invalidation#trap-hft-containers-ref-invalidation",
        linkLabel: "Pattern 9 · Flat containers",
        prompt:
          "You migrate a price ladder from `std::unordered_map` to C++23 `std::flat_map`. Which invalidation assumption breaks immediately on `emplace()`?",
        code: `#include <cstdint>
#include <flat_map>

std::uint32_t update_and_read(std::flat_map<std::int64_t, std::uint32_t>& book) {
    book.emplace(100, 50);
    auto& qty_at_100 = book.at(100);
    book.emplace(99, 25); // shifts contiguous keys/values!
    return qty_at_100;
}`,
        options: [
          "Nothing breaks: `std::flat_map` guarantees pointer and reference stability across insertions just like `std::unordered_map`",
          "`std::unordered_map` keeps element references valid across rehashes (invalidating only iterators), whereas `std::flat_map` shifts contiguous backing vectors—invalidating **both** iterators and references (`qty_at_100` dangles/aliases wrong key!)",
          "`std::flat_map` only invalidates iterators, never references",
          "`emplace(99, 25)` is ill-formed because keys must be inserted in ascending order",
        ],
        correctIndex: 1,
        explanation:
          "Because `std::flat_map` stores keys and values in contiguous random-access containers (typically `std::vector`), inserting key `99` shifts key `100` and value `50` to index `1` (or reallocates the entire buffer). `qty_at_100` now silently reads the wrong slot or freed memory. Use integer keys or re-index after mutating contiguous maps.",
      },
      {
        id: "hft-containers-unordered-clear-trap",
        companionId: "container-invalidation",
        canonicalPath: "container/unordered_map",
        topicSlug: "associative-and-unordered-containers",
        topicTitle: "Associative and unordered containers",
        trapLevel: "cppcon-stage",
        difficultyLabel: "Desk Lead",
        standardClause: "[unord.req]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=flat-containers-and-invalidation#trap-hft-containers-unordered-clear-trap",
        linkLabel: "Pattern 9 · Flat containers",
        prompt:
          "After an opening-auction burst of 2,000,000 orders, your engine calls `orders.clear()` every second during quiet trading when only 3 orders are active. Why does latency stay elevated?",
        code: `#include <cstdint>
#include <unordered_map>

void end_of_cycle(std::unordered_map<std::uint64_t, std::int64_t>& orders) {
    orders.clear(); // retains bucket_count() from the 2M-entry peak!
}`,
        options: [
          "`clear()` always triggers a synchronous `munmap` syscall to the kernel",
          "`clear()` destroys all elements but **retains `bucket_count()`** (megabytes of empty buckets); repeated clears or full iterations can zero/walk those empty buckets and thrash L3 cache unless you rehash or swap with a fresh map",
          "`clear()` converts the hash table into a balanced red-black tree",
          "`orders.size()` remains 2,000,000 until `shrink_to_fit()` is called",
        ],
        correctIndex: 1,
        explanation:
          "Unlike `std::unordered_map::rehash(0)`, `clear()` keeps the existing bucket array sized for the historical high-water mark (millions of pointers occupying 16+ MB). Some standard library implementations iterate/zero the bucket array during `clear()`, and keeping the table oversized hurts cache residency for small active sets. After an abnormal burst, swap with a freshly sized map off the hot path.",
      },
    ],
  },
  {
    id: "dangling-views-and-lifetimes",
    number: 10,
    partTitle: "Containers, views, compile-time & errors",
    title: "Non-Owning Views (string_view, span), from_chars & Lifetime Extension",
    shortTitle: "Views & lifetimes",
    subtitle:
      "Why string_view::data() breaks C parsers, why const string_view& never extends a backing string, and C++23's range-for lifetime fix (P2718R0).",
    domain: "Views & Lifetimes",
    minutes: 12,
    clauses: ["[string.view.access]", "[class.temporary]", "[stmt.ranged]"],
    signals: [
      {
        cue: "A FIX/protocol parser slices a `std::string_view` and passes `.data()` to `atoi`, `strtod`, `open`, or `printf(\"%s\")`.",
        probe:
          "Testing whether you remember `std::string_view` is NOT guaranteed to be null-terminated—and C parsers also hit global locale locks.",
      },
      {
        cue: "A function returns `std::string` by value and the caller stores it in `std::string_view` or `const std::string_view&`.",
        probe:
          "Checking `[class.temporary]` lifetime-extension rules: extension never chains through converting constructors.",
      },
      {
        cue: "A range-for loop writes `for (auto x : get_book().bids())` across C++20 vs C++23 builds.",
        probe:
          "Probing whether you know C++23 `P2718R0` extended temporaries in range-for initializers while C++20 leaves them dangling.",
      },
    ],
    mentalModel: [
      "`std::string_view` and `std::span` are literally a `(pointer, length)` pair—zero allocation, zero ownership, and **zero null-termination guarantee**. Passing `sv.data()` to any C API (`std::strtol`, `std::atof`, `std::printf(\"%s\")`) reads straight past the end of the slice until an accidental zero byte appears (buffer over-read UB), and C numeric parsers may touch global locale state. Always use `<charconv>` **`std::from_chars`**.",
      "Lifetime extension only works when a reference binds *directly* to a prvalue temporary of the same (or base) type. Writing `std::string_view sv = make_symbol();` or even `const std::string_view& ref = make_symbol();` destroys the backing `std::string` at the semicolon! The `const&` extends only the temporary `string_view` object, leaving its internal pointer dangling immediately.",
      "In **C++20 and earlier**, `for (auto x : make_snapshot().prices())` binds `auto&& __range` to the reference/view returned by `prices()`, so the temporary `Snapshot` dies **before** iteration 0 starts (ASan stack-use-after-scope!). **C++23 (`P2718R0`)** changed `[stmt.ranged]` so every temporary in the range-for initializer lives until the end of the loop.",
    ],
    schematic: {
      title: "string-view-temporary-death.svg",
      archBadge: "Full-Expression Lifetime Rules",
      lanes: [
        {
          title: "Trap: View / const& over Temporary std::string",
          subtitle: "Converting constructor breaks lifetime extension chain",
          latencyLabel: "Use-after-free",
          tone: "trap",
          steps: [
            {
              label: "make_symbol() creates temp std::string",
              detail: "Holds heap buffer for \"ESH2027_DEC_FUTURE\".",
            },
            {
              label: "Temp string_view binds {ptr, len} to buffer",
              detail: "const string_view& extends ONLY the 16B view.",
              tag: "no chain",
            },
            {
              label: "Semicolon destroys temp std::string",
              detail: "Heap buffer freed; view now points to garbage.",
            },
          ],
        },
        {
          title: "HFT Pattern: Slice Own Buffer + std::from_chars",
          subtitle: "Zero-copy parsing anchored to live RX frame span",
          latencyLabel: "0-alloc / no locale",
          tone: "hft",
          steps: [
            {
              label: "Anchor string_view to live RX frame buffer",
              detail: "Lifetime strictly outlives parser & downstream reads.",
              tag: "borrowed",
            },
            {
              label: "Slice tag=value fields via find / substr",
              detail: "Never assume null termination on view.data().",
            },
            {
              label: "Parse integers/floats with std::from_chars",
              detail: "Takes [first, last), ignores locale, never throws.",
              tag: "fast",
            },
          ],
        },
      ],
      invariant:
        "Invariant: Never bind a string_view (or const string_view&) to a by-value std::string return. Parse non-null-terminated slices with std::from_chars.",
    },
    blueprint: {
      caption: "fix_field_parser.hpp",
      code: `#include <charconv>
#include <cstdint>
#include <string_view>

struct FixField {
    std::uint32_t tag = 0;
    std::string_view value;
};

// Zero-copy, zero-locale-lock, no null terminator required.
inline bool parse_fix_tag_int(std::string_view field,
                              std::uint32_t& tag_out,
                              std::int64_t& val_out) noexcept {
    const auto eq = field.find('=');
    if (eq == std::string_view::npos) return false;

    const auto tag_sv = field.substr(0, eq);
    const auto val_sv = field.substr(eq + 1);

    const auto [t_ptr, t_ec] =
        std::from_chars(tag_sv.data(), tag_sv.data() + tag_sv.size(), tag_out);
    if (t_ec != std::errc{} || t_ptr != tag_sv.data() + tag_sv.size()) {
        return false;
    }

    const auto [v_ptr, v_ec] =
        std::from_chars(val_sv.data(), val_sv.data() + val_sv.size(), val_out);
    return v_ec == std::errc{} && v_ptr == val_sv.data() + val_sv.size();
}`,
      invariants: [
        "`std::from_chars` operates purely on `[data, data + size)`, requires no null byte, skips locale locks, and never allocates or throws.",
        "Always check both `ec == std::errc{}` **and** `ptr == end` so trailing junk (like `\"123abc\"`) is rejected.",
        "Never store a `std::string_view` as a class member initialized from a temporary `std::string` parameter.",
        "Remember the C++20 vs C++23 behavioral flip on `for (auto x : get_temp().member_ref())` (`P2718R0`).",
      ],
    },
    costProfile: [
      {
        dimension: "Parsing integer from FIX slice",
        naive: "std::string copy + std::stol (alloc + throw)",
        pattern: "std::from_chars on string_view bounds",
        impact: "3–10x faster, zero allocations or exceptions",
      },
      {
        dimension: "Passing substr().data() to strtol",
        naive: "Reads past slice boundary (UB over-read)",
        pattern: "Pass explicit [data(), data() + size())",
        impact: "Eliminates silent corruption and crashes",
      },
      {
        dimension: "Range-for over get_temp().span()",
        naive: "C++20: dangling temp before iteration 0",
        pattern: "Store owning object local (or C++23 P2718R0)",
        impact: "Portable safety across C++20/23 toolchains",
      },
    ],
    studyTopics: [
      { slug: "strings-views-and-spans", title: "Strings, views and spans" },
      {
        slug: "borrowed-ranges-and-dangling",
        title: "Borrowed ranges and dangling",
      },
      {
        slug: "reference-binding-and-temporaries",
        title: "Reference binding and temporaries",
      },
    ],
    cpprefLinks: [
      { path: "string/basic_string_view", label: "std::string_view" },
      { path: "container/span", label: "std::span" },
      {
        path: "language/reference_initialization",
        label: "Reference initialization",
      },
    ],
    drills: [
      {
        id: "hft-views-not-null-terminated",
        companionId: "container-invalidation",
        canonicalPath: "string/basic_string_view",
        topicSlug: "strings-views-and-spans",
        topicTitle: "Strings, views and spans",
        trapLevel: "subtle",
        difficultyLabel: "Phone Screen",
        standardClause: "[string.view.access]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=dangling-views-and-lifetimes#trap-hft-views-not-null-terminated",
        linkLabel: "Pattern 10 · Views & lifetimes",
        prompt:
          "A FIX parser extracts a price slice with `substr` and passes `.data()` to `std::strtol`. With input `\"44=12599\"`, it returns `12599` instead of `125`. Why?",
        code: `#include <cstdlib>
#include <string_view>

long parse_qty(std::string_view msg) {
    auto slice = msg.substr(3, 3); // "125" inside "44=12599"
    return std::strtol(slice.data(), nullptr, 10);
}`,
        options: [
          "`substr(3, 3)` actually copies 5 characters",
          "`std::string_view` is NOT null-terminated: `slice.data()` still points into `\"12599\"`, so `strtol` reads straight past `slice.size()` (and can trigger UB/locale locks); use `std::from_chars`",
          "`std::strtol` ignores the length when base is 10",
          "Passing `nullptr` as `endptr` disables bounds checking on `string_view`",
        ],
        correctIndex: 1,
        explanation:
          "`std::string_view::substr` adjusts only pointer and length in O(1); it never writes a `'\0'`. `slice.data()` points directly to `'1'` in `\"12599\"`, so C parsers read beyond `slice.size()` into adjacent bytes. Replace `strtol` with `<charconv>` `std::from_chars(slice.data(), slice.data() + slice.size(), out)`.",
      },
      {
        id: "hft-views-lifetime-no-chain",
        companionId: "container-invalidation",
        canonicalPath: "language/reference_initialization",
        topicSlug: "reference-binding-and-temporaries",
        topicTitle: "Reference binding and temporaries",
        trapLevel: "standard-lawyer",
        difficultyLabel: "Onsite Loop",
        standardClause: "[class.temporary]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=dangling-views-and-lifetimes#trap-hft-views-lifetime-no-chain",
        linkLabel: "Pattern 10 · Views & lifetimes",
        prompt:
          "A reviewer changes `std::string_view sv = make_symbol();` to `const std::string_view& sv = make_symbol();`, claiming `const&` extends the temporary string's lifetime. Does that fix the dangling bug?",
        code: `#include <string>
#include <string_view>

std::string make_symbol() { return "ESM2027_LONG_CONTRACT_NAME"; }

std::size_t broken_len() {
    const std::string_view& sv = make_symbol();
    return sv.size() + static_cast<unsigned char>(sv[0]);
}`,
        options: [
          "Yes: binding any `const&` extends all temporaries created in the initializer expression",
          "No: `sv` binds directly to the temporary `std::string_view` produced by conversion, extending only that 16-byte view—the backing `std::string` temporary is still destroyed at the semicolon, leaving `sv[0]` a use-after-free",
          "Yes in C++23, no in C++20",
          "No, because `std::string_view` cannot be bound to a `const` lvalue reference",
        ],
        correctIndex: 1,
        explanation:
          "Under `[class.temporary]`, lifetime extension only applies to the temporary bound *directly* to the reference. Here, `make_symbol()` returns a temporary `std::string`, which converts to a temporary `std::string_view`. The `const&` extends the `string_view`, while the `std::string` dies at `;` freeing its heap buffer. Store `std::string` by value instead.",
      },
      {
        id: "hft-views-range-for-cpp20-vs-23",
        companionId: "container-invalidation",
        canonicalPath: "container/span",
        topicSlug: "borrowed-ranges-and-dangling",
        topicTitle: "Borrowed ranges and dangling",
        trapLevel: "cppcon-stage",
        difficultyLabel: "Desk Lead",
        standardClause: "[stmt.ranged]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=dangling-views-and-lifetimes#trap-hft-views-range-for-cpp20-vs-23",
        linkLabel: "Pattern 10 · Views & lifetimes",
        prompt:
          "Compare this loop when compiled under `-std=c++20` versus `-std=c++23`:",
        code: `#include <span>
#include <vector>

struct Snapshot {
    std::vector<double> px{100.0, 100.5};
    std::span<const double> prices() const noexcept { return px; }
};

Snapshot fetch_snapshot() { return Snapshot{}; }

double sum_prices() {
    double s = 0.0;
    for (double p : fetch_snapshot().prices()) {
        s += p;
    }
    return s;
}`,
        options: [
          "Safe in both C++20 and C++23 because `std::span` is a borrowed range",
          "Undefined behavior in both C++20 and C++23 because `fetch_snapshot()` returns by value",
          "Undefined behavior in **C++20** (`Snapshot` temporary dies before the first iteration while `std::span` points into its vector), and **well-defined in C++23** thanks to `P2718R0` extending all temporaries in the range-for initializer",
          "Ill-formed in C++23 because `std::span` cannot be iterated in range-for",
        ],
        correctIndex: 2,
        explanation:
          "Being a `borrowed_range` only promises iterators don't dangle after the `span` itself dies—it does *not* keep the owning `Snapshot` alive. In C++20, `auto&& __range = fetch_snapshot().prices();` destroys `Snapshot` at the end of that declaration. C++23's `P2718R0` extends all temporaries created during the range-for initializer expression to the end of the loop.",
      },
    ],
  },
  {
    id: "compile-time-and-consteval",
    number: 11,
    partTitle: "Containers, views, compile-time & errors",
    title: "Compile-Time Tables (consteval), constinit & Magic-Static Locks",
    shortTitle: "consteval & statics",
    subtitle:
      "Baking lookup tables into .rodata, mutating constinit globals without initialization-order fiascos, __cxa_guard_acquire overhead, and the if constexpr trap.",
    domain: "Compile-Time & Init",
    minutes: 12,
    clauses: ["[dcl.constinit]", "[stmt.dcl]", "[stmt.if]"],
    signals: [
      {
        cue: "A latency-critical function computes static math/tick tables at startup or holds a function-local `static Config cfg = load();`.",
        probe:
          "Testing awareness of `__cxa_guard_acquire` atomic checks on every call, recursive-init deadlock UB, and `consteval`/`constinit` alternatives.",
      },
      {
        cue: "Candidate mixes up `constexpr` and `constinit` on a global mutable sequence counter.",
        probe:
          "Checking whether you know `constexpr` implies `const` while `constinit` enforces static init while keeping mutability.",
      },
      {
        cue: "A `constexpr` function branches on `if constexpr (std::is_constant_evaluated())` to swap between portable and SIMD paths.",
        probe:
          "Catching the famous constant-evaluated condition trap—`if constexpr` always evaluates to `true` and silently kills the runtime fast path!",
      },
    ],
    mentalModel: [
      "Precomputing tick-size multipliers, CRC tables, or protocol bitmaps at compile time with C++20 **`consteval`** guarantees the table lands directly in ELF `.rodata` with zero startup work and zero runtime branches. When you need a **mutable** global or `thread_local` variable (like a sequence number) initialized without Static Initialization Order Fiasco, mark it **`constinit`**: it forces static initialization while keeping the object non-`const`.",
      "Function-local `static` variables ('magic statics') are thread-safe since C++11, which is *not* free in hot loops: the compiler emits a hidden atomic guard variable check on every entry (plus a `__cxa_guard_acquire` mutex/futex call on first initialization). Worse, if the initializer calls back into the same function recursively, behavior is Undefined Behavior (usually a permanent deadlock).",
      "Never write `if constexpr (std::is_constant_evaluated())`! The condition of `if constexpr` is *always* manifestly constant-evaluated, so `std::is_constant_evaluated()` unconditionally evaluates to `true` and discards the runtime SIMD `else` branch forever. Use plain `if (std::is_constant_evaluated())` in C++20 or **`if consteval`** in C++23.",
    ],
    schematic: {
      title: "consteval-vs-magic-static.svg",
      archBadge: "ELF .rodata vs Runtime Guard",
      lanes: [
        {
          title: "Trap: Magic Static & if constexpr Bug",
          subtitle: "Hidden guard load every call + dead SIMD branch",
          latencyLabel: "Guard check + slow path",
          tone: "trap",
          steps: [
            {
              label: "Function-local static emits atomic guard byte",
              detail: "Checks guard != 0 on every hot invocation before return.",
              tag: "__cxa_guard",
            },
            {
              label: "if constexpr (std::is_constant_evaluated())",
              detail: "Condition is constant-evaluated -> ALWAYS true.",
              tag: "bug",
            },
            {
              label: "Fast SIMD runtime else-branch discarded",
              detail: "Compiles only the slow portable fallback loop.",
            },
          ],
        },
        {
          title: "HFT Pattern: consteval / constinit / if consteval",
          subtitle: "Tables baked in .rodata; mutable state zero-overhead",
          latencyLabel: "0 init cycles",
          tone: "hft",
          steps: [
            {
              label: "consteval builds lookup table at compile time",
              detail: "Guaranteed zero runtime fallback; lives in .rodata.",
              tag: ".rodata",
            },
            {
              label: "constinit initializes mutable global seq counter",
              detail: "No Static Init Order Fiasco, no runtime guard byte.",
            },
            {
              label: "C++23 if consteval selects runtime SIMD cleanly",
              detail: "Constexpr callers get scalar; runtime gets vectorized.",
            },
          ],
        },
      ],
      invariant:
        "Invariant: Use consteval for guaranteed compile-time tables, constinit for mutable statically initialized state, and C++23 if consteval (never if constexpr(is_constant_evaluated())).",
    },
    blueprint: {
      caption: "compile_time_tables.hpp",
      code: `#include <array>
#include <cstdint>
#include <type_traits>

// Guaranteed compile-time generation into .rodata (zero startup work).
consteval std::array<std::int64_t, 9> make_pow10_table() noexcept {
    std::array<std::int64_t, 9> t{};
    std::int64_t v = 1;
    for (auto& slot : t) {
        slot = v;
        v *= 10;
    }
    return t;
}

inline constexpr auto kPow10 = make_pow10_table();

// Statically initialized (no SIOF, no runtime guard), yet still mutable.
constinit inline std::uint64_t g_next_order_id = 1;

constexpr std::uint64_t fast_scale(std::uint64_t raw, unsigned decimals) noexcept {
    if consteval {
        return raw * kPow10[decimals];
    } else {
        // Runtime-only fast path (e.g. arch intrinsic / pre-shifted path) goes here.
        return raw * kPow10[decimals];
    }
}`,
      invariants: [
        "`consteval` guarantees compile-time execution (failing to build rather than silently falling back to runtime).",
        "`constinit` implies static initialization (preventing SIOF and guard checks) without making the variable `const`.",
        "Always prefer C++23 `if consteval { ... } else { ... }` over `std::is_constant_evaluated()`.",
        "Avoid function-local `static` objects on hot paths when a `constexpr`/`constinit` namespace-scope variable works.",
      ],
    },
    costProfile: [
      {
        dimension: "Fixed-point pow10 lookup table",
        naive: "Runtime loop or magic static guard check",
        pattern: "consteval array in .rodata (0 init cost)",
        impact: "Single indexed load from L1/rodata",
      },
      {
        dimension: "Global mutable sequence counter",
        naive: "Dynamic init (SIOF risk) / local static guard",
        pattern: "constinit uint64_t (static init, mutable)",
        impact: "Zero startup ordering bugs or guard loads",
      },
      {
        dimension: "Dual constexpr + SIMD math fn",
        naive: "if constexpr (is_constant_evaluated()) kills SIMD",
        pattern: "C++23 if consteval keeps both branches",
        impact: "Full runtime throughput preserved",
      },
    ],
    studyTopics: [
      { slug: "constant-expressions", title: "Constant expressions" },
      { slug: "constexpr-in-cpp26", title: "constexpr in C++26" },
      {
        slug: "program-startup-and-termination",
        title: "Program startup and termination",
      },
    ],
    cpprefLinks: [
      { path: "language/consteval", label: "consteval" },
      { path: "language/constinit", label: "constinit" },
      { path: "language/constexpr", label: "constexpr" },
    ],
    drills: [
      {
        id: "hft-compile-constinit-vs-constexpr",
        companionId: "templates-and-concepts",
        canonicalPath: "language/constinit",
        topicSlug: "constant-expressions",
        topicTitle: "Constant expressions",
        trapLevel: "subtle",
        difficultyLabel: "Phone Screen",
        standardClause: "[dcl.constinit]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=compile-time-and-consteval#trap-hft-compile-constinit-vs-constexpr",
        linkLabel: "Pattern 11 · consteval & statics",
        prompt:
          "You want a global order sequence counter initialized at compile time (zero SIOF, zero runtime guard) that can still be incremented at runtime. Which declaration achieves that?",
        code: `#include <cstdint>

consteval std::uint64_t initial_seq() { return 1000; }

constinit std::uint64_t g_seq = initial_seq();

std::uint64_t next_seq() noexcept {
    return ++g_seq;
}`,
        options: [
          "Use `constexpr std::uint64_t g_seq = initial_seq();` because `constexpr` only affects initialization",
          "Use `constinit`: it requires constant (static) initialization while keeping `g_seq` **mutable**, whereas `constexpr` on a variable implies `const` and forbids `++g_seq`",
          "`constinit` makes `g_seq` `std::atomic` automatically",
          "`constinit` only works on local stack variables",
        ],
        correctIndex: 1,
        explanation:
          "`constinit` (C++20, `[dcl.constinit]`) guarantees static initialization (eliminating dynamic initialization order bugs) without adding `const` to the variable's type. By contrast, `constexpr` on an object implies `const`, so `++g_seq` would fail to compile.",
      },
      {
        id: "hft-compile-magic-static-guard",
        companionId: "templates-and-concepts",
        canonicalPath: "language/storage_duration",
        topicSlug: "program-startup-and-termination",
        topicTitle: "Program startup and termination",
        trapLevel: "standard-lawyer",
        difficultyLabel: "Onsite Loop",
        standardClause: "[stmt.dcl]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=compile-time-and-consteval#trap-hft-compile-magic-static-guard",
        linkLabel: "Pattern 11 · consteval & statics",
        prompt:
          "A function uses a local `static` ('magic static') for lazy config loading. What happens if `load_cfg()` indirectly calls `get_cfg()` on the first thread?",
        code: `int get_cfg();

int load_cfg(bool recurse) {
    return recurse ? get_cfg() : 42;
}

int get_cfg() {
    static int cfg = load_cfg(true);
    return cfg;
}`,
        options: [
          "It safely returns `0` for the recursive call",
          "Undefined behavior (typically deadlocks on `__cxa_guard_acquire` in the Itanium ABI) because control re-enters the declaration while initialization is still in progress (`[stmt.dcl]/3`)",
          "The compiler detects the cycle and reports a compile error",
          "A second thread-local copy of `cfg` is constructed for the inner call",
        ],
        correctIndex: 1,
        explanation:
          "Under `[stmt.dcl]/3`, recursively re-entering a block-scope `static` variable's initialization is Undefined Behavior. On GCC/Clang (Itanium ABI), the calling thread already holds the hidden guard mutex inside `__cxa_guard_acquire` and deadlocks permanently waiting for itself. Prefer eager startup init or `constinit`/`constexpr`.",
      },
      {
        id: "hft-compile-if-constexpr-evaluated-bug",
        companionId: "templates-and-concepts",
        canonicalPath: "language/consteval",
        topicSlug: "constant-expressions",
        topicTitle: "Constant expressions",
        trapLevel: "cppcon-stage",
        difficultyLabel: "Desk Lead",
        standardClause: "[stmt.if]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=compile-time-and-consteval#trap-hft-compile-if-constexpr-evaluated-bug",
        linkLabel: "Pattern 11 · consteval & statics",
        prompt:
          "An engineer adds a fast runtime path inside a `constexpr` pricing helper using `if constexpr (std::is_constant_evaluated())`. What does `scale(10)` return **at runtime**?",
        code: `#include <type_traits>

constexpr int scale(int x) noexcept {
    if constexpr (std::is_constant_evaluated()) {
        return x * 1; // portable scalar fallback
    } else {
        return x * 2; // fast runtime SIMD path
    }
}`,
        options: [
          "`20` at runtime and `10` at compile time",
          "`10` **even at runtime**: the condition of `if constexpr` is manifestly constant-evaluated, so `std::is_constant_evaluated()` always evaluates to `true` and discards the `else` branch forever—use C++23 `if consteval` instead",
          "Ill-formed because `std::is_constant_evaluated()` cannot appear in `if constexpr`",
          "Depends on `-O2` vs `-O0`",
        ],
        correctIndex: 1,
        explanation:
          "Because `if constexpr (...)` requires a compile-time constant expression, its condition is always evaluated in a constant-evaluated context. Thus `std::is_constant_evaluated()` unconditionally yields `true` and completely deletes the `else` branch! Use plain `if (std::is_constant_evaluated())` (C++20) or `if consteval` (C++23).",
      },
    ],
  },
  {
    id: "error-handling-zero-exception",
    number: 12,
    partTitle: "Containers, views, compile-time & errors",
    title: "Zero-Exception Hot Paths, DWARF Unwinding & Register std::expected",
    shortTitle: "Zero-exception errors",
    subtitle:
      "Why 'zero-cost' DWARF exceptions stall order gateways, implicit noexcept on destructors, and why std::expected<u64, std::string> ruins happy-path returns.",
    domain: "Error Handling & ABI",
    minutes: 11,
    clauses: ["[class.dtor]", "[except.handle]", "[expected.object.general]"],
    signals: [
      {
        cue: "Interviewer asks whether C++ 'zero-cost' exceptions are safe to use for invalid ticks or risk rejects on a trading path.",
        probe:
          "Checking whether you distinguish happy-path table cost from catastrophic ~5–30 µs DWARF `.eh_frame` unwind latency + icache eviction.",
      },
      {
        cue: "A destructor throws an exception to signal a failed flush or socket close.",
        probe:
          "Testing C++11 implicit `noexcept(true)` on destructors causing instant `std::terminate()`.",
      },
      {
        cue: "An engineer replaces `RejectCode` enum with `std::string` inside `std::expected<OrderId, E>` for 'better debugging'.",
        probe:
          "Probing System V ABI consequences: non-trivial `E` destroys register return (`%rax`/`%rdx`) even when 99.99% of calls succeed!",
      },
    ],
    mentalModel: [
      "Itanium ABI exceptions are called 'zero-cost' only because the *happy path* skips branch checks inside the normal instruction stream (trading runtime branches for `.eh_frame` DWARF tables). The moment a single tick throws (say 0.5% reject rate), `__cxa_throw` heap-allocates an exception object, locks/searches unwind tables, and walks compressed DWARF bytecode—taking **5,000–30,000 ns** and evicting hot L1i/L1d cache lines.",
      "Since C++11, destructors are **implicitly `noexcept(true)`** (unless a subobject has a potentially-throwing destructor). Throwing out of `~Guard()` during normal scope exit—not even during stack unwinding—immediately invokes `std::terminate()`.",
      "C++23 **`std::expected<T, E>`** is the HFT workhorse for fallible hot-path functions, *only when `E` stays tiny and trivial* (e.g. `enum class RejectCode : std::uint8_t`). If you switch `E` to `std::string`, the entire `std::expected<uint64_t, std::string>` becomes a 40-byte **non-trivial** object, forcing *every single happy-path return* to spill to stack memory via a hidden pointer and run a destructor branch on exit.",
    ],
    schematic: {
      title: "dwarf-unwind-vs-expected-reg.svg",
      archBadge: "Exception Tail vs %rax/%rdx Return",
      lanes: [
        {
          title: "Trap: throw / expected<u64, std::string>",
          subtitle: "Catastrophic reject tail or non-trivial happy-path spill",
          latencyLabel: "5–30 us / stack spill",
          tone: "trap",
          steps: [
            {
              label: "__cxa_throw allocates + parses .eh_frame DWARF",
              detail: "Thrashes L1i/L1d cache on every bad tick or reject.",
              tag: "unwind",
            },
            {
              label: "expected<u64, std::string> is 40B non-trivial",
              detail: "Even 99.99% OK calls spill to stack with hidden ptr.",
              tag: "ABI spill",
            },
            {
              label: "Throwing from ~Guard() calls std::terminate()",
              detail: "Destructors are implicitly noexcept(true) since C++11.",
            },
          ],
        },
        {
          title: "HFT Pattern: expected<u64, RejectCode> + noexcept",
          subtitle: "Trivial 16B sum type returned purely in registers",
          latencyLabel: "~1 cycle (%rax/%rdx)",
          tone: "hft",
          steps: [
            {
              label: "enum class RejectCode : uint8_t",
              detail: "Compact error taxonomy; format strings off hot path.",
              tag: "trivial",
            },
            {
              label: "static_assert(is_trivially_copyable_v<Expected>)",
              detail: "Returned directly in %rax (value/err) + %rdx (has_val).",
            },
            {
              label: "Mark hot functions noexcept + [[nodiscard]]",
              detail: "Drops landing-pad tables and helps optimizer inline.",
            },
          ],
        },
      ],
      invariant:
        "Invariant: Keep hot-path error types trivially copyable enums so std::expected<T, E> returns purely in %rax/%rdx. Never throw on expected market rejects or inside destructors.",
    },
    blueprint: {
      caption: "risk_result.hpp",
      code: `#include <cstdint>
#include <expected>
#include <type_traits>

enum class RiskReject : std::uint8_t {
    MaxNotional,
    MaxOrderRate,
    CrossedBook,
    KillSwitchActive,
};

using RiskResult = std::expected<std::uint64_t, RiskReject>;

static_assert(std::is_trivially_copyable_v<RiskResult>);
static_assert(sizeof(RiskResult) == 16);

[[nodiscard]] inline RiskResult check_order(std::uint64_t id,
                                            std::int64_t notional,
                                            std::int64_t limit,
                                            bool kill_switch) noexcept {
    if (kill_switch) [[unlikely]] {
        return std::unexpected(RiskReject::KillSwitchActive);
    }
    if (notional > limit) [[unlikely]] {
        return std::unexpected(RiskReject::MaxNotional);
    }
    return id;
}`,
      invariants: [
        "Assert `std::is_trivially_copyable_v<RiskResult>` and `sizeof(RiskResult) <= 16` so System V x86-64 returns it directly in `%rax` and `%rdx`.",
        "Defer human-readable error string formatting (`switch (err) -> string_view`) strictly to cold logging threads.",
        "Mark hot-path functions `noexcept` and `[[nodiscard]]` so callers cannot silently ignore risk rejects.",
        "Never throw from destructors; capture flush/close errors via explicit `close()` methods returning status codes.",
      ],
    },
    costProfile: [
      {
        dimension: "0.5% order-reject path",
        naive: "throw RiskError (5–30 µs DWARF walk)",
        pattern: "std::unexpected(RiskReject) (~1 cycle)",
        impact: "Flat p99.9 latency under reject bursts",
      },
      {
        dimension: "99.99% happy-path return",
        naive: "expected<u64, std::string> spills to stack",
        pattern: "expected<u64, uint8_t> in %rax/%rdx",
        impact: "Zero stack traffic or dtor branch",
      },
      {
        dimension: "Error during ~SessionGuard()",
        naive: "throw calls std::terminate() immediately",
        pattern: "Explicit noexcept close() returning status",
        impact: "Graceful shutdown without crash",
      },
    ],
    studyTopics: [
      {
        slug: "exceptions-and-stack-unwinding",
        title: "Exceptions and stack unwinding",
      },
      { slug: "noexcept", title: "noexcept" },
      {
        slug: "optional-expected-and-error-codes",
        title: "optional, expected and error codes",
      },
    ],
    cpprefLinks: [
      { path: "utility/expected", label: "std::expected" },
      { path: "language/noexcept_spec", label: "noexcept specifier" },
      { path: "language/destructor", label: "Destructors" },
    ],
    drills: [
      {
        id: "hft-err-dtor-implicit-noexcept",
        companionId: "vtable-layout",
        canonicalPath: "language/destructor",
        topicSlug: "exceptions-and-stack-unwinding",
        topicTitle: "Exceptions and stack unwinding",
        trapLevel: "subtle",
        difficultyLabel: "Phone Screen",
        standardClause: "[class.dtor]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=error-handling-zero-exception#trap-hft-err-dtor-implicit-noexcept",
        linkLabel: "Pattern 12 · Zero-exception errors",
        prompt:
          "No other exception is active when `guard` goes out of scope. What happens when `run()` executes?",
        code: `struct SessionError {};

struct SessionGuard {
    bool ok = false;
    ~SessionGuard() {
        if (!ok) throw SessionError{};
    }
};

int run() {
    try {
        SessionGuard guard{};
    } catch (const SessionError&) {
        return 1;
    }
    return 0;
}`,
        options: [
          "The `catch` block handles `SessionError` and `run()` returns `1`",
          "`std::terminate()` is called immediately: since C++11, destructors are **implicitly `noexcept(true)`**, so throwing out of `~SessionGuard()` never enters the `catch` block",
          "It fails to compile because `throw` is banned inside destructors",
          "`run()` returns `0` and swallows the exception",
        ],
        correctIndex: 1,
        explanation:
          "Since C++11 (`[class.dtor]`), user-declared destructors are implicitly `noexcept(true)` unless a member/base destructor is potentially throwing (or you explicitly write `noexcept(false)`). Leaving `~SessionGuard()` via `throw SessionError{}` immediately triggers `std::terminate()` even though `try/catch` wraps the scope.",
      },
      {
        id: "hft-err-zero-cost-exception-tail",
        companionId: "vtable-layout",
        canonicalPath: "language/exceptions",
        topicSlug: "noexcept",
        topicTitle: "noexcept",
        trapLevel: "standard-lawyer",
        difficultyLabel: "Onsite Loop",
        standardClause: "[except.handle]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=error-handling-zero-exception#trap-hft-err-zero-cost-exception-tail",
        linkLabel: "Pattern 12 · Zero-exception errors",
        prompt:
          "A candidate argues: \"Itanium C++ exceptions are zero-cost, so throwing on 0.5% rejected orders is faster than returning an error code.\" What is the real HFT systems flaw in that argument?",
        code: `struct Reject {};

int validate(int price) {
    if (price <= 0) throw Reject{};
    return price;
}`,
        options: [
          "Exceptions actually execute slower on every single non-throwing call via `setjmp`/`longjmp`",
          "The throw path executes `__cxa_throw` + compressed DWARF `.eh_frame` table unwinding (~5–30 µs) and pollutes L1i/L1d caches—destroying p99/p99.9 latency on a 0.5% reject rate, while also blocking some optimizations across non-`noexcept` calls",
          "Throwing an empty struct uses zero CPU cycles because no payload is copied",
          "C++ exceptions are illegal under `-std=c++23`",
        ],
        correctIndex: 1,
        explanation:
          "\"Zero-cost\" means zero extra *branch instructions* on the happy path—not zero cost overall. In exchange, throwing performs dynamic exception allocation and linear/binary DWARF unwind-table traversal (often tens of thousands of cycles), evicting hot cache lines and hammering tail latency whenever rejects happen during volatile markets.",
      },
      {
        id: "hft-err-expected-nontrivial-error",
        companionId: "vtable-layout",
        canonicalPath: "utility/expected",
        topicSlug: "optional-expected-and-error-codes",
        topicTitle: "optional, expected and error codes",
        trapLevel: "cppcon-stage",
        difficultyLabel: "Desk Lead",
        standardClause: "[expected.object.general]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=error-handling-zero-exception#trap-hft-err-expected-nontrivial-error",
        linkLabel: "Pattern 12 · Zero-exception errors",
        prompt:
          "A team switches `std::expected<uint64_t, RejectCode>` to `std::expected<uint64_t, std::string>` for richer logs. **99.99% of calls succeed** and never create a string. Why does the *happy path* still regress?",
        code: `#include <cstdint>
#include <expected>
#include <string>

enum class RejectCode : std::uint8_t { Limit };

std::expected<std::uint64_t, RejectCode> check_fast(std::uint64_t id) noexcept {
    return id;
}

std::expected<std::uint64_t, std::string> check_slow(std::uint64_t id) noexcept {
    return id;
}`,
        options: [
          "It does not regress at all when no error is returned",
          "`std::string` makes `check_slow`'s return type a 40-byte **non-trivial** object—forcing every happy-path return out of `%rax`/`%rdx` registers onto stack memory via a hidden pointer and adding a destructor branch in the caller",
          "`std::expected` heap-allocates the `uint64_t` whenever `E` is `std::string`",
          "`std::expected` disables RVO if `E` is a class type",
        ],
        correctIndex: 1,
        explanation:
          "Because `std::expected<uint64_t, std::string>` stores a union of `uint64_t` and `std::string` plus a discriminant flag, the entire type becomes non-trivially copyable and non-trivially destructible (typically 40 bytes on libstdc++). Under System V x86-64 ABI, **every single call**—even 100% successes—must spill the return value to stack memory and check the discriminator on destruction.",
      },
    ],
  },
  {
    id: "bitwise-and-simd",
    number: 13,
    partTitle: "Bitwise/SIMD, TSC clocks, spinlocks & coroutines",
    title: "Bitwise <bit> Intrinsics, Signed Overflow UB & SIMD Aliasing",
    shortTitle: "Bitwise & SIMD",
    subtitle:
      "O(1) order-book occupancy bitmaps with tzcnt/blsr, shift-width UB, why optimizers delete signed-overflow risk checks, and __restrict__ + assume_aligned.",
    domain: "Bitwise & Vectorization",
    minutes: 12,
    clauses: ["[expr.shift]", "[expr.pre]", "[ptr.align]"],
    signals: [
      {
        cue: "Interviewer asks how to find the best non-empty price level across 64 ticks in O(1) without scanning.",
        probe:
          "Expecting a `uint64_t` occupancy bitmap paired with C++20 `<bit>` (`std::countr_zero` -> `tzcnt`, `mask &= mask - 1` -> `blsr`).",
      },
      {
        cue: "A helper computes `(1ULL << bits) - 1` or checks overflow with `(pos + qty) < pos` on signed `int32_t`.",
        probe:
          "Testing shift-width UB (`bits == 64` wraps mod 64 on x86!) and signed-overflow UB letting `-O3` delete the check.",
      },
      {
        cue: "A tight pricing loop over `double* out, const double* in` fails to auto-vectorize cleanly.",
        probe:
          "Checking awareness of pointer aliasing (loop-carried RAW hazard), `__restrict__`, and `std::assume_aligned<64>`.",
      },
    ],
    mentalModel: [
      "Modern CPUs offer single-cycle bit manipulation instructions exposed portably through C++20 **`<bit>`**: `std::countr_zero(mask)` (`tzcnt`), `std::countl_zero(mask)` (`lzcnt`), `std::popcount(mask)` (`popcnt`), and `std::has_single_bit(n)`. Maintaining a 64-bit occupancy bitmap over a local price window lets you jump straight to the best bid/ask in ~3 cycles instead of branching across 64 empty levels.",
      "Bitwise math and integer overflow hide two silent UB bombs. Shifting by `>=` the bit width of the promoted left operand (such as `1ULL << 64` or `1 << 35`) is **Undefined Behavior**—on x86-64 hardware `shl` masks the shift count modulo 64, returning `0` instead of `~0ULL`. Similarly, signed integer overflow is UB (`[expr.pre]/4`), so `-O2` legally folds `(pos + qty) < pos` to `false` and **deletes your risk check**.",
      "Auto-vectorization stalls when the compiler cannot prove `double* out` and `const double* in` do not overlap (`out == in + 1`). Adding `__restrict__` (or staging through a temporary/loop guarantee) plus C++20 **`std::assume_aligned<32/64>`** lets GCC/Clang emit tight aligned SIMD loads/stores without scalar epilogue checks.",
    ],
    schematic: {
      title: "bitmap-book-vs-scan.svg",
      archBadge: "BMI1 / tzcnt & SIMD Lanes",
      lanes: [
        {
          title: "Trap: Branchy Scan & Overflow UB",
          subtitle: "Linear level walk + compiler-deleted risk guard",
          latencyLabel: "64 probes / UB bug",
          tone: "trap",
          steps: [
            {
              label: "for (i = 0; i < 64; ++i) if (qty[i] > 0) ...",
              detail: "Branch mispredicts whenever best tick jumps.",
            },
            {
              label: "(1ULL << 64) - 1 wraps shift mod 64 on x86",
              detail: "Silently produces mask == 0 instead of all-ones.",
              tag: "UB",
            },
            {
              label: "qty > 0 && (pos + qty) < pos folded to false",
              detail: "Signed overflow is UB; -O2 deletes the guard.",
            },
          ],
        },
        {
          title: "HFT Pattern: <bit> Occupancy + assume_aligned",
          subtitle: "Constant-time best tick + clean vector loads",
          latencyLabel: "~3 cycles tzcnt",
          tone: "hft",
          steps: [
            {
              label: "uint64_t mask marks non-empty price ticks",
              detail: "One register covers 64 adjacent price levels.",
              tag: "bitmap",
            },
            {
              label: "std::countr_zero(mask) jumps directly to best",
              detail: "Compiles to tzcnt; mask &= mask - 1 pops bit (blsr).",
            },
            {
              label: "Non-overlapping __restrict__ + assume_aligned<64>",
              detail: "Eliminates runtime overlap prologues for SIMD.",
            },
          ],
        },
      ],
      invariant:
        "Invariant: Use <bit> intrinsics over occupancy bitmaps, guard shift counts strictly below bit width, avoid signed-overflow post-checks, and prove non-aliasing for SIMD loops.",
    },
    blueprint: {
      caption: "bitmap_book_side.hpp",
      code: `#include <array>
#include <bit>
#include <cstddef>
#include <cstdint>
#include <limits>
#include <memory>

class BitmapBookSide {
public:
    void set_qty(std::size_t tick, std::uint32_t qty) noexcept {
        qty_[tick] = qty;
        const std::uint64_t bit = std::uint64_t{1} << tick;
        if (qty > 0) mask_ |= bit;
        else mask_ &= ~bit;
    }

    // Returns 64 if side is empty; otherwise lowest active tick in O(1).
    int best_ask_tick() const noexcept {
        return std::countr_zero(mask_);
    }

    int active_levels() const noexcept {
        return std::popcount(mask_);
    }

private:
    std::uint64_t mask_ = 0;
    std::array<std::uint32_t, 64> qty_{};
};

// Safe overflow check without invoking signed-overflow UB.
inline bool would_overflow_add(std::int32_t pos, std::int32_t qty) noexcept {
    return qty > 0 && pos > std::numeric_limits<std::int32_t>::max() - qty;
}

inline void apply_spread(double* __restrict__ quotes,
                         const double* __restrict__ fair,
                         double half_spread,
                         std::size_t n) noexcept {
    auto* q = std::assume_aligned<64>(quotes);
    const auto* f = std::assume_aligned<64>(fair);
    for (std::size_t i = 0; i < n; ++i) {
        q[i] = f[i] + half_spread;
    }
}`,
      invariants: [
        "Guard `std::uint64_t` bit shifts so `shift < 64` strictly; handle `shift == 64` explicitly (e.g. `bits >= 64 ? ~0ULL : (1ULL << bits) - 1`).",
        "Test signed overflow *before* adding (`pos > INT32_MAX - qty`), never after (`pos + qty < pos`).",
        "Check `mask_ != 0` before relying on `std::countr_zero(mask_)` as an array index (it returns `64` for zero input).",
        "Verify alignment before calling `std::assume_aligned<64>`—lying to the compiler causes aligned vector load segfaults.",
      ],
    },
    costProfile: [
      {
        dimension: "Find best active tick (64 levels)",
        naive: "Linear scan with up to 64 branches",
        pattern: "std::countr_zero(mask) (~3 cycles)",
        impact: "O(1) branchless best-price lookup",
      },
      {
        dimension: "Signed position overflow check",
        naive: "(pos + qty) < pos deleted by -O2",
        pattern: "pos > INT32_MAX - qty (UB-free)",
        impact: "Risk limit enforced reliably under -O3",
      },
      {
        dimension: "Vectorized quote edge update",
        naive: "Runtime overlap checks + scalar peel loop",
        pattern: "__restrict__ + std::assume_aligned<64>",
        impact: "Full-width aligned SIMD codegen",
      },
    ],
    studyTopics: [
      { slug: "bit-manipulation", title: "Bit manipulation" },
      {
        slug: "integer-arithmetic-and-overflow",
        title: "Integer arithmetic and overflow",
      },
      { slug: "simd-data-parallel-types", title: "SIMD data-parallel types" },
    ],
    cpprefLinks: [
      { path: "numeric/countl_zero", label: "std::countl_zero" },
      { path: "numeric/popcount", label: "std::popcount" },
      { path: "numeric/has_single_bit", label: "std::has_single_bit" },
    ],
    drills: [
      {
        id: "hft-bit-shift-width-ub",
        companionId: "vtable-layout",
        canonicalPath: "numeric/countl_zero",
        topicSlug: "bit-manipulation",
        topicTitle: "Bit manipulation",
        trapLevel: "subtle",
        difficultyLabel: "Phone Screen",
        standardClause: "[expr.shift]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=bitwise-and-simd#trap-hft-bit-shift-width-ub",
        linkLabel: "Pattern 13 · Bitwise & SIMD",
        prompt:
          "What happens on x86-64 when `low_mask(64)` is called?",
        code: `#include <cstdint>

std::uint64_t low_mask(unsigned bits) {
    return (std::uint64_t{1} << bits) - 1;
}`,
        options: [
          "Always returns `0xFFFFFFFFFFFFFFFFULL` cleanly",
          "Undefined behavior (`[expr.shift]/1`): shifting a 64-bit integer by `>= 64` is UB; on x86-64 `shl` masks shift count modulo 64, shifting by `0` and returning `0` instead of all-ones",
          "Throws `std::overflow_error`",
          "Returns `1` because unsigned arithmetic saturates",
        ],
        correctIndex: 1,
        explanation:
          "Under `[expr.shift]/1`, if the right operand is negative or `>=` the bit width of the promoted left operand, behavior is undefined. On x86-64, `shl` uses only the low 6 bits (`64 & 63 == 0`), so `(1ULL << 64) - 1` evaluates to `1 - 1 == 0`! Guard with `return bits >= 64 ? ~std::uint64_t{0} : (std::uint64_t{1} << bits) - 1;`.",
      },
      {
        id: "hft-bit-signed-overflow-elision",
        companionId: "object-lifetime",
        canonicalPath: "language/ub",
        topicSlug: "integer-arithmetic-and-overflow",
        topicTitle: "Integer arithmetic and overflow",
        trapLevel: "standard-lawyer",
        difficultyLabel: "Onsite Loop",
        standardClause: "[expr.pre]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=bitwise-and-simd#trap-hft-bit-signed-overflow-elision",
        linkLabel: "Pattern 13 · Bitwise & SIMD",
        prompt:
          "Under `-O2`, what machine code do GCC and Clang typically generate for `overflows()` below?",
        code: `#include <cstdint>

bool overflows(std::int32_t pos, std::int32_t qty) {
    return qty > 0 && (pos + qty) < pos;
}`,
        options: [
          "An `add` followed by `jo` (jump on overflow) instruction",
          "Always `return false;` (`xor eax, eax; ret`): signed overflow is UB (`[expr.pre]/4`), so the optimizer proves `qty > 0` implies `pos + qty > pos` and deletes the entire risk check",
          "An automatic trap instruction (`ud2`) when overflow occurs",
          "Defined two's-complement wraparound in C++23",
        ],
        correctIndex: 1,
        explanation:
          "C++20 standardized two's-complement *representation*, **not** signed-overflow wraparound. Signed overflow remains UB (`[expr.pre]/4`), allowing optimizers to assume `pos + qty > pos` whenever `qty > 0` and fold the entire check to `false`. Always test `pos > std::numeric_limits<std::int32_t>::max() - qty` before adding.",
      },
      {
        id: "hft-bit-simd-pointer-aliasing",
        companionId: "vtable-layout",
        canonicalPath: "numeric/popcount",
        topicSlug: "simd-data-parallel-types",
        topicTitle: "SIMD data-parallel types",
        trapLevel: "cppcon-stage",
        difficultyLabel: "Desk Lead",
        standardClause: "[ptr.align]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=bitwise-and-simd#trap-hft-bit-simd-pointer-aliasing",
        linkLabel: "Pattern 13 · Bitwise & SIMD",
        prompt:
          "Why does `apply_edge` emit a runtime branch and a scalar fallback loop alongside SIMD instructions even though both arrays hold `double`s?",
        code: `#include <cstddef>

void apply_edge(double* quotes, const double* fair, double edge, std::size_t n) {
    for (std::size_t i = 0; i < n; ++i) {
        quotes[i] = fair[i] + edge;
    }
}`,
        options: [
          "`double` arithmetic cannot be vectorized on x86-64",
          "The compiler cannot prove `quotes` and `fair` do not partially overlap (e.g. `quotes == fair + 1`, a loop-carried dependency), so it emits overlap checks; `__restrict__` (plus `std::assume_aligned<64>`) removes the check and enables aligned vectorization",
          "`const double*` prevents reading more than 8 bytes at a time",
          "The loop index must be `int` instead of `std::size_t` to vectorize",
        ],
        correctIndex: 1,
        explanation:
          "Even though one pointer is `const`, another non-const pointer `quotes` can alias the same buffer (for instance `quotes == fair + 1`), making iteration `i` depend on iteration `i-1`. Without non-aliasing guarantees (`__restrict__` or proven-disjoint arrays), compilers must guard the vectorized path with runtime address-range comparisons.",
      },
    ],
  },
  {
    id: "time-tsc-and-determinism",
    number: 14,
    partTitle: "Bitwise/SIMD, TSC clocks, spinlocks & coroutines",
    title: "Low-Latency Clocks (rdtsc / steady_clock), Evaluation Order & Cache Warming",
    shortTitle: "TSC clocks & warmup",
    subtitle:
      "Wall-clock NTP jumps, out-of-order rdtsc measurement bugs, C++17+ indeterminately sequenced function arguments, and DryRun cache-warming.",
    domain: "Timing & Determinism",
    minutes: 11,
    clauses: ["[time.clock.steady]", "[expr.call]", "[temp.param]"],
    signals: [
      {
        cue: "Code computes elapsed timeout or latency delta with `std::chrono::system_clock::now()`.",
        probe:
          "Checking whether you immediately switch elapsed intervals to `steady_clock` (monotonic, immune to NTP/PTP steps).",
      },
      {
        cue: "A benchmark calls `record(tsc(), (work(), tsc()));` or puts bare `rdtsc` around a tiny nanosecond block.",
        probe:
          "Testing C++ argument evaluation order (`[expr.call]`: indeterminately sequenced, NOT left-to-right!) and out-of-order `rdtsc` speculation.",
      },
      {
        cue: "An engine shows 180 ns under continuous flood tests, yet hits 2.5 µs after 5 seconds of market silence.",
        probe:
          "Probing L1i/L1d/dTLB/BTB cold eviction and the `template <bool DryRun>` dummy-order cache-warming pattern.",
      },
    ],
    mentalModel: [
      "`std::chrono::system_clock` tracks civil wall-clock time (`is_steady == false`): NTP/PTP adjustments or leap seconds can jump it backward or forward, breaking ACK timeouts and producing negative deltas. Use **`std::chrono::steady_clock`** for intervals, or invariant TSC (`rdtsc`) pinned to a known calibration slope for sub-20 ns internal histograms.",
      "Writing `log_delta(now(), (run(), now()));` is a classic timing bug: even after C++17 tightened evaluation order rules, **function call arguments remain indeterminately sequenced** (never guaranteed left-to-right!). The compiler may run `(run(), now())` *first*, measuring a negative or zero interval. Likewise, bare x86 `rdtsc` is non-serializing—out-of-order CPUs can hoist it above the measured code unless fenced with `lfence` / `rdtscp`.",
      "Benchmarks that loop tightly over one message hide the real enemy of low-frequency bursts: **cold caches**. After seconds of silence, background processes evict your strategy's code from L1i, book lines from L1d/dTLB, and branch history from the BTB. HFT desks warm the exact hot path periodically using `process<true /*DryRun*/>()` so instructions, data, and predictors stay resident—gating only the final NIC transmit.",
    ],
    schematic: {
      title: "rdtsc-ooo-and-dryrun.svg",
      archBadge: "Timing & Microarch Residency",
      lanes: [
        {
          title: "Trap: system_clock / Indeterminate Arg Order",
          subtitle: "NTP jumps, reordered timing args & cold L1i/BTB",
          latencyLabel: "Bad data / 2.5 us cold",
          tone: "trap",
          steps: [
            {
              label: "system_clock steps backward during NTP slew",
              detail: "ACK timeout expires early or produces negative delta.",
            },
            {
              label: "log(now(), (work(), now())) reorders args",
              detail: "Indeterminately sequenced: second arg may run first.",
              tag: "order bug",
            },
            {
              label: "Silent market evicts L1i, dTLB & BTB state",
              detail: "First real trade pays full cold-miss penalty.",
            },
          ],
        },
        {
          title: "HFT Pattern: Serialized TSC + DryRun Warmup",
          subtitle: "Monotonic clocks & always-hot execution pipeline",
          latencyLabel: "180 ns warm p99",
          tone: "hft",
          steps: [
            {
              label: "Separate statements: t0 = read(); work(); t1 = read();",
              detail: "Sequence points guarantee exact measurement bracket.",
            },
            {
              label: "Serialize start/end (lfence; rdtsc / rdtscp)",
              detail: "Prevents OoO engine from sliding stamp across work.",
              tag: "serial",
            },
            {
              label: "Pump periodic process_tick<true /*DryRun*/>()",
              detail: "Keeps L1i, L1d, dTLB, and BTB hot without live TX.",
            },
          ],
        },
      ],
      invariant:
        "Invariant: Use steady_clock or serialized invariant TSC for elapsed time, bind t0/t1 in separate statements, and warm cold hot-paths via DryRun templates.",
    },
    blueprint: {
      caption: "tsc_and_warmup.hpp",
      code: `#include <atomic>
#include <chrono>
#include <cstdint>

inline std::uint64_t read_tsc_serialized() noexcept {
#if defined(__x86_64__) || defined(_M_X64)
    unsigned int lo = 0, hi = 0;
    __asm__ __volatile__("lfence; rdtsc" : "=a"(lo), "=d"(hi) :: "memory");
    return (static_cast<std::uint64_t>(hi) << 32) | lo;
#elif defined(__aarch64__)
    std::uint64_t cnt = 0;
    __asm__ __volatile__("isb; mrs %0, cntvct_el0" : "=r"(cnt) :: "memory");
    return cnt;
#else
    return static_cast<std::uint64_t>(
        std::chrono::steady_clock::now().time_since_epoch().count());
#endif
}

template <bool DryRun>
inline std::uint64_t handle_signal(std::int64_t signal,
                                   std::uint64_t& live_tx_count) noexcept {
    // Separate statements enforce strict sequencing around the measured block.
    const std::uint64_t t0 = read_tsc_serialized();
    std::atomic_signal_fence(std::memory_order_acq_rel);

    const bool should_fire = (signal > 100);
    if constexpr (!DryRun) {
        if (should_fire) ++live_tx_count; // Live NIC doorbell commit
    } else {
        volatile bool sink = should_fire;
        (void)sink; // Keep optimizer from deleting DryRun warming work
    }

    std::atomic_signal_fence(std::memory_order_acq_rel);
    return read_tsc_serialized() - t0;
}`,
      invariants: [
        "Always measure intervals with `std::chrono::steady_clock` or serialized invariant TSC, never `system_clock`.",
        "Bind start and stop timestamps in separate statements—never as sibling arguments to the same function call.",
        "Serialize cycle counters (`lfence; rdtsc` / `rdtscp` on x86-64; `isb; mrs cntvct_el0` on ARM64) when timing sub-microsecond blocks.",
        "Use `if constexpr (!DryRun)` to gate *only* external side effects while warming the exact hot-path code and data.",
      ],
    },
    costProfile: [
      {
        dimension: "ACK timeout calculation",
        naive: "system_clock::now() (jumps on NTP/PTP)",
        pattern: "steady_clock::now() (strictly monotonic)",
        impact: "Zero false timeouts during clock slew",
      },
      {
        dimension: "Measurement bracket placement",
        naive: "log(now(), (work(), now())) (wrong order)",
        pattern: "Separate statements + lfence/rdtscp",
        impact: "Trustworthy sub-100 ns histograms",
      },
      {
        dimension: "First trade after quiet market",
        naive: "Cold L1i/dTLB/BTB (~2,500 ns spike)",
        pattern: "Periodic DryRun warm-path (~180 ns)",
        impact: "Eliminates idle-to-burst tail spike",
      },
    ],
    studyTopics: [
      { slug: "chrono", title: "chrono" },
      { slug: "evaluation-order", title: "Evaluation order" },
      { slug: "attributes", title: "Attributes" },
    ],
    cpprefLinks: [
      { path: "chrono/steady_clock", label: "std::chrono::steady_clock" },
      { path: "language/eval_order", label: "Order of evaluation" },
      {
        path: "language/attributes/likely",
        label: "[[likely]] / [[unlikely]]",
      },
    ],
    drills: [
      {
        id: "hft-time-system-clock-slew",
        companionId: "memory-model",
        canonicalPath: "chrono/steady_clock",
        topicSlug: "chrono",
        topicTitle: "chrono",
        trapLevel: "subtle",
        difficultyLabel: "Phone Screen",
        standardClause: "[time.clock.steady]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=time-tsc-and-determinism#trap-hft-time-system-clock-slew",
        linkLabel: "Pattern 14 · TSC clocks & warmup",
        prompt:
          "Your gateway checks order ACK timeouts using `std::chrono::system_clock::now()`. Why does an exchange NTP adjustment trigger false cancellations?",
        code: `#include <chrono>

bool timed_out(std::chrono::system_clock::time_point sent_at,
               std::chrono::milliseconds limit) {
    return (std::chrono::system_clock::now() - sent_at) > limit;
}`,
        options: [
          "`system_clock` only has 1-second resolution on Linux",
          "`system_clock` tracks wall-clock time (`is_steady == false`) and can jump forward or backward during NTP/PTP synchronization; elapsed durations must use `std::chrono::steady_clock`",
          "`system_clock::now()` always acquires a blocking kernel mutex",
          "Subtracting two `time_point`s causes signed overflow after 24 hours",
        ],
        correctIndex: 1,
        explanation:
          "Only `std::chrono::steady_clock` guarantees monotonicity (`is_steady == true`). `system_clock` can step forward or backward when the OS adjusts wall-clock time via NTP/PTP or leap seconds, causing negative latency histograms or spurious timeout cancellations.",
      },
      {
        id: "hft-time-arg-eval-order",
        companionId: "value-categories",
        canonicalPath: "language/eval_order",
        topicSlug: "evaluation-order",
        topicTitle: "Evaluation order",
        trapLevel: "standard-lawyer",
        difficultyLabel: "Onsite Loop",
        standardClause: "[expr.call]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=time-tsc-and-determinism#trap-hft-time-arg-eval-order",
        linkLabel: "Pattern 14 · TSC clocks & warmup",
        prompt:
          "In C++23, why can `measure()` below record `t_end < t_start` (negative/huge unsigned latency)?",
        code: `#include <cstdint>

std::uint64_t read_clock();
void run_engine();
void log_delta(std::uint64_t t_start, std::uint64_t t_end);

void measure() {
    log_delta(read_clock(), (run_engine(), read_clock()));
}`,
        options: [
          "C++17 guaranteed left-to-right argument evaluation, so `t_end` can never be smaller",
          "Function call arguments are **indeterminately sequenced** even in C++23 (`[expr.call]`), not left-to-right—the compiler may evaluate `(run_engine(), read_clock())` *before* the first `read_clock()`",
          "The comma operator evaluates its right operand before its left operand",
          "Only lambda arguments are indeterminately sequenced",
        ],
        correctIndex: 1,
        explanation:
          "C++17 prevented *unsequenced* interleaving UB between function arguments, making them indeterminately sequenced—meaning the compiler can choose either left-to-right OR right-to-left (and on System V x86-64 it commonly evaluates right-to-left!). Always capture `t0`, call `run_engine()`, then capture `t1` in separate statements.",
      },
      {
        id: "hft-time-cold-icache-dryrun",
        companionId: "vtable-layout",
        canonicalPath: "language/attributes/likely",
        topicSlug: "attributes",
        topicTitle: "Attributes",
        trapLevel: "cppcon-stage",
        difficultyLabel: "Desk Lead",
        standardClause: "[temp.param]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=time-tsc-and-determinism#trap-hft-time-cold-icache-dryrun",
        linkLabel: "Pattern 14 · TSC clocks & warmup",
        prompt:
          "An order router logs `180 ns` tick-to-trade in continuous flood tests, yet spikes to `2,500 ns` on the first real trade after 5 seconds of quiet market. What production HFT technique directly fixes this?",
        code: `template <bool DryRun>
void process_tick(int price) {
    // identical decoding, book update & risk logic
    if constexpr (!DryRun) {
        // commit frame to NIC TX ring
    }
}`,
        options: [
          "Call `std::this_thread::yield()` during quiet periods to save power",
          "Periodically pump synthetic ticks through `process_tick<true /*DryRun*/>()` so L1i instructions, L1d book lines, dTLB entries, and BTB branch history stay hot without sending live orders",
          "Replace templates with `virtual` functions so all code shares one vtable line",
          "Compile with `-Os` to eliminate all branch prediction state",
        ],
        correctIndex: 1,
        explanation:
          "During quiet seconds, OS noise and adjacent workloads evict hot strategy instructions (L1i), order-book pages (L1d/dTLB), and indirect/conditional branch history (BTB). Running synthetic messages through a `DryRun` template instantiation exercises the exact same code and data paths while using `if constexpr (!DryRun)` to gate only the live NIC doorbell write.",
      },
    ],
  },
  {
    id: "spinlocks-and-os-bypass",
    number: 15,
    partTitle: "Bitwise/SIMD, TSC clocks, spinlocks & coroutines",
    title: "C++20 TTAS Spinlocks, Pipeline Pause & Real-Time Priority Inversion",
    shortTitle: "Spinlocks & RT threads",
    subtitle:
      "Why TAS spinlocks choke the coherence bus, why missing pause/yield stalls lock exit, and how SCHED_FIFO + user-space spinlocks permanently livelock.",
    domain: "OS & Low-Latency Locks",
    minutes: 10,
    clauses: ["[atomics.flag]", "[thread.mutex.requirements]"],
    signals: [
      {
        cue: "Code writes `while (flag.test_and_set(std::memory_order_acquire)) {}` as a 'fast' spinlock.",
        probe:
          "Checking whether you replace naive TAS with C++20 TTAS (`flag.test(std::memory_order_relaxed)`) + CPU `pause`/`yield`.",
      },
      {
        cue: "A tight spin loop omits `_mm_pause()` (x86) or `yield` (ARM64).",
        probe:
          "Probing out-of-order speculative load queues triggering memory-order violation flushes on lock release (plus SMT sibling starvation).",
      },
      {
        cue: "A real-time `SCHED_FIFO` thread shares a user-space spinlock with a normal-priority worker on the same core.",
        probe:
          "Catching permanent priority-inversion livelock because user-space atomics have zero OS priority inheritance.",
      },
    ],
    mentalModel: [
      "A naive Test-And-Set (TAS) spinlock calls `test_and_set()` continuously inside its spin loop. Because `test_and_set` is an unconditional **read-modify-write**, every spinning core demands exclusive ownership (MESI `Modified`) on every iteration—generating a cache-coherence RFO storm that starves the *lock holder* trying to call `clear()`. Switching to **Test-and-Test-and-Set (TTAS)** using C++20 `flag.test(std::memory_order_relaxed)` keeps waiting cores spinning silently in local L1 `Shared` state until the holder releases once.",
      "Always emit a hardware pause hint (`_mm_pause()` / `pause` on x86-64, `yield` on ARM64) inside spin loops. Without it, modern out-of-order engines flood the pipeline with speculative reads of the lock word; when the holder finally unlocks, the CPU suffers a **memory-order violation pipeline flush** right as you need to enter the critical section fastest.",
      "User-space spinlocks are **deadly** when threads can be preempted or share a core under real-time scheduling (`SCHED_FIFO`). Unlike `pthread_mutex_t` with `PTHREAD_PRIO_INHERIT`, the kernel cannot boost the priority of a preempted thread holding a raw `std::atomic_flag`. If a `SCHED_FIFO` thread spins waiting for a lower-priority thread on the same core, the system livelocks forever.",
    ],
    schematic: {
      title: "tas-vs-ttas-spinlock.svg",
      archBadge: "MESI Coherence & OoO Pipeline",
      lanes: [
        {
          title: "Trap: Naive TAS Spinlock + No pause",
          subtitle: "RMW spam invalidates lock holder & flushes pipeline",
          latencyLabel: "RFO storm / livelock",
          tone: "trap",
          steps: [
            {
              label: "Waiters spam flag.test_and_set(acquire)",
              detail: "Every loop iteration forces exclusive MESI RFO write.",
              tag: "M -> I",
            },
            {
              label: "No pause/yield fills OoO load buffer",
              detail: "Release triggers memory-order violation pipeline flush.",
            },
            {
              label: "SCHED_FIFO waiter + preempted holder",
              detail: "100% CPU permanent livelock; no priority inheritance.",
            },
          ],
        },
        {
          title: "HFT Pattern: C++20 TTAS + pause (Dedicated Cores)",
          subtitle: "Waiters spin locally in L1 Shared state",
          latencyLabel: "Quiet L1 S-state",
          tone: "hft",
          steps: [
            {
              label: "Inner loop polls flag.test(relaxed)",
              detail: "Read-only loads keep cache line in Shared state.",
              tag: "S-state",
            },
            {
              label: "Emit pause (x86) / yield (ARM64) per spin",
              detail: "Stops speculative flush and frees SMT execution units.",
            },
            {
              label: "Only attempt test_and_set when flag reads false",
              detail: "Pinned 1-thread-per-core isolated CPUs only.",
            },
          ],
        },
      ],
      invariant:
        "Invariant: Spinlocks must use TTAS (test(relaxed) before test_and_set(acquire)) plus CPU pause/yield, and ONLY on isolated non-preempted threads (prefer wait-free SPSC queues first).",
    },
    blueprint: {
      caption: "ttas_spinlock.hpp",
      code: `#include <atomic>

inline void cpu_pause() noexcept {
#if defined(__x86_64__) || defined(_M_X64)
    __asm__ __volatile__("pause" ::: "memory");
#elif defined(__aarch64__)
    __asm__ __volatile__("yield" ::: "memory");
#endif
}

// C++20 TTAS spinlock: read-only inner loop keeps waiters in MESI Shared state.
class TtasSpinLock {
public:
    void lock() noexcept {
        for (;;) {
            if (!flag_.test_and_set(std::memory_order_acquire)) {
                return;
            }
            while (flag_.test(std::memory_order_relaxed)) {
                cpu_pause();
            }
        }
    }

    bool try_lock() noexcept {
        return !flag_.test(std::memory_order_relaxed) &&
               !flag_.test_and_set(std::memory_order_acquire);
    }

    void unlock() noexcept {
        flag_.clear(std::memory_order_release);
    }

private:
    alignas(64) std::atomic_flag flag_ = ATOMIC_FLAG_INIT;
};`,
      invariants: [
        "Use `flag_.test(std::memory_order_relaxed)` in the inner wait loop so waiting cores stay in L1 MESI `Shared` state.",
        "Always emit `pause` (x86-64) or `yield` (ARM64) while spinning to avoid memory-order violation flushes on exit.",
        "Isolate the lock word with `alignas(64)` so unrelated data never bounces with lock acquisition.",
        "Never share a user-space spinlock between `SCHED_FIFO` and lower-priority threads sharing a CPU core.",
      ],
    },
    costProfile: [
      {
        dimension: "Contended waiting cores",
        naive: "TAS spams RFO invalidations across bus",
        pattern: "TTAS spins silently in L1 Shared state",
        impact: "Lock holder exits critical section cleanly",
      },
      {
        dimension: "Latency upon lock release",
        naive: "Memory-order flush penalty without pause",
        pattern: "cpu_pause() clears speculative load queue",
        impact: "Faster handoff + cooler power/SMT",
      },
      {
        dimension: "Preempted lower-priority holder",
        naive: "SCHED_FIFO waiter spins forever (livelock)",
        pattern: "Wait-free SPSC or OS mutex w/ PRIO_INHERIT",
        impact: "Eliminates unrecoverable hangs",
      },
    ],
    studyTopics: [
      { slug: "mutexes-and-locks", title: "Mutexes and locks" },
      { slug: "threads-and-jthread", title: "Threads and jthread" },
      {
        slug: "atomics-and-memory-ordering",
        title: "Atomics and memory ordering",
      },
    ],
    cpprefLinks: [
      { path: "atomic/atomic_flag", label: "std::atomic_flag" },
      { path: "thread/jthread", label: "std::jthread" },
      { path: "atomic/memory_order", label: "std::memory_order" },
    ],
    drills: [
      {
        id: "hft-spin-tas-cache-storm",
        companionId: "memory-model",
        canonicalPath: "atomic/atomic_flag",
        topicSlug: "mutexes-and-locks",
        topicTitle: "Mutexes and locks",
        trapLevel: "subtle",
        difficultyLabel: "Phone Screen",
        standardClause: "[atomics.flag]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=spinlocks-and-os-bypass#trap-hft-spin-tas-cache-storm",
        linkLabel: "Pattern 15 · Spinlocks & RT threads",
        prompt:
          "Under 4-core contention, why does `while (flag.test_and_set(acquire)) {}` drastically outperform poorly compared to adding a C++20 `while (flag.test(relaxed)) {}` inner loop?",
        code: `#include <atomic>

void lock_tas(std::atomic_flag& flag) noexcept {
    while (flag.test_and_set(std::memory_order_acquire)) {}
}`,
        options: [
          "`test_and_set` makes a kernel syscall on every failed attempt",
          "`test_and_set` is an unconditional RMW **write**, forcing exclusive MESI `Modified` ownership and invalidating every other core's cache line on every loop; `test(relaxed)` spins quietly in L1 `Shared` state",
          "`test(relaxed)` guarantees fair FIFO ordering among waiters",
          "`std::atomic_flag` is only lock-free when using `test()`",
        ],
        correctIndex: 1,
        explanation:
          "Even when `flag` is already set, `test_and_set` performs a hardware write/RMW that broadcasts an invalidation (RFO) across all cores. With TTAS, waiting cores execute read-only `flag.test(memory_order_relaxed)` in their own L1 cache (`Shared` state), touching the bus only once when the lock holder calls `clear(release)`.",
      },
      {
        id: "hft-spin-cpu-pause-violation",
        companionId: "memory-model",
        canonicalPath: "atomic/atomic_flag",
        topicSlug: "atomics-and-memory-ordering",
        topicTitle: "Atomics and memory ordering",
        trapLevel: "standard-lawyer",
        difficultyLabel: "Onsite Loop",
        standardClause: "[atomics.flag]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=spinlocks-and-os-bypass#trap-hft-spin-cpu-pause-violation",
        linkLabel: "Pattern 15 · Spinlocks & RT threads",
        prompt:
          "Why does omitting x86 `pause` (or ARM64 `yield`) inside a tight spin loop hurt **exit latency** the moment the lock holder releases the lock?",
        code: `#include <atomic>

void spin_hot(std::atomic_flag& flag) noexcept {
    while (flag.test(std::memory_order_relaxed)) {
        // intentionally no pause/yield
    }
}`,
        options: [
          "The CPU automatically drops clock frequency to 100 MHz without `pause`",
          "Without `pause`, the out-of-order engine queues dozens of speculative loads of `flag`, triggering a costly **memory-order violation pipeline flush** when the lock is released (and starving SMT sibling threads)",
          "GCC optimizes away the entire loop if `pause` is missing",
          "`pause` acts as a hardware `mfence` required for correctness",
        ],
        correctIndex: 1,
        explanation:
          "`pause` is a microarchitectural hint, not a correctness barrier. Without it, a tight read loop packs the reorder buffer with speculative reads of the lock line; when the holder writes `0`, the CPU detects a memory-order violation across in-flight loads and flushes the entire pipeline just as the waiter tries to acquire the lock.",
      },
      {
        id: "hft-spin-sched-fifo-livelock",
        companionId: "memory-model",
        canonicalPath: "thread/jthread",
        topicSlug: "threads-and-jthread",
        topicTitle: "Threads and jthread",
        trapLevel: "cppcon-stage",
        difficultyLabel: "Desk Lead",
        standardClause: "[thread.mutex.requirements]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=spinlocks-and-os-bypass#trap-hft-spin-sched-fifo-livelock",
        linkLabel: "Pattern 15 · Spinlocks & RT threads",
        prompt:
          "A trading thread runs at real-time priority `SCHED_FIFO` pinned to core 2, sharing a custom `TtasSpinLock` with a normal-priority logging thread that occasionally runs on core 2. What catastrophic failure can occur?",
        code: `// Worker A (normal priority, core 2): lock.lock(); /* preempted! */
// Worker B (SCHED_FIFO, core 2):      lock.lock(); // spins forever`,
        options: [
          "The Linux kernel automatically detects the spinlock and boosts Worker A's priority",
          "**Permanent livelock (priority inversion):** Worker B never sleeps so the scheduler never hands core 2 back to preempted Worker A—and user-space atomics have no `PTHREAD_PRIO_INHERIT` support",
          "Worker B throws `std::system_error` after 10 ms",
          "The spinlock automatically degrades to a `std::mutex`",
        ],
        correctIndex: 1,
        explanation:
          "Unlike kernel-assisted mutexes configured with `PTHREAD_PRIO_INHERIT`, the OS cannot tell that a `SCHED_FIFO` thread is spinning on an atomic variable held by a lower-priority thread. Because `SCHED_FIFO` preempts normal threads indefinitely until it blocks or yields, core 2 spins at 100% CPU forever.",
      },
    ],
  },
  {
    id: "lambdas-coroutines-and-captures",
    number: 16,
    partTitle: "Bitwise/SIMD, TSC clocks, spinlocks & coroutines",
    title: "Lambdas, Coroutine Frame Allocations & Async Capture Traps",
    shortTitle: "Lambdas & coroutines",
    subtitle:
      "Implicit this capture under [=], the lethal temporary capturing-lambda coroutine UAF, HALO elision limits, and arena-backed promise_type::operator new.",
    domain: "Lambdas & Coroutines",
    minutes: 13,
    clauses: ["[expr.prim.lambda.capture]", "[dcl.fct.def.coroutine]"],
    signals: [
      {
        cue: "A lambda uses `[=]` inside a class method and is handed to an async callback or timer queue.",
        probe:
          "Catching that `[=]` captures the raw **`this` pointer** by value (deprecated in C++20!), not the individual member fields.",
      },
      {
        cue: "Code immediately invokes a capturing lambda coroutine: `[id]() -> Task { co_await ... }()`.",
        probe:
          "Testing whether you know the closure object dies outside the coroutine frame at the first suspension point (instant use-after-free!).",
      },
      {
        cue: "Interviewer asks why C++20 coroutines allocate on the heap and how HFT code makes them zero-allocation.",
        probe:
          "Probing HALO (Heap Allocation eLision Optimization) constraints and overriding `promise_type::operator new` with an arena.",
      },
    ],
    mentalModel: [
      "Inside a member function, `[=]` looks like 'copy everything I touch'—it is **not**. It captures the enclosing **`this` pointer by value** (deprecated in C++20, `P0806R2`), so reading `account_id_` inside the lambda dereferences a dangling `this` once the object dies. Capture members explicitly by init-capture (`[id = account_id_]`) or `[*this]` when copying the whole object is cheap.",
      "Combining **capturing lambdas with C++20 coroutines** (`auto t = [order_id]() -> Task { co_await io; send(order_id); }();`) is one of the nastiest UAF traps in modern C++. Function *parameters* are copied into the coroutine frame, **lambda captures are not**—they live inside the temporary closure object on the caller's stack! As soon as `co_await` suspends and the full-expression ends, the closure is destroyed, and resuming the coroutine reads freed stack memory.",
      "By default, C++20 coroutine frames are allocated via global `::operator new`. Compilers can apply **HALO** (Heap Allocation eLision) *only* when the coroutine call is inlined and its lifetime is strictly nested inside the caller's frame. Whenever a `Task` escapes to an event loop, override **`promise_type::operator new`** to allocate frames from a pre-allocated slab or arena instead of the global heap.",
    ],
    schematic: {
      title: "lambda-coro-uaf-vs-arena.svg",
      archBadge: "Coroutine Frame Lifetime & Allocation",
      lanes: [
        {
          title: "Trap: [id]() -> Task { co_await ... }()",
          subtitle: "Closure dies outside frame + default ::operator new",
          latencyLabel: "UAF + heap alloc",
          tone: "trap",
          steps: [
            {
              label: "Temporary closure stores id on caller stack",
              detail: "NOT copied into the heap coroutine frame.",
            },
            {
              label: "co_await suspends -> semicolon destroys closure",
              detail: "Coroutine frame holds dangling pointer to closure.",
              tag: "UAF",
            },
            {
              label: "Default frame uses global ::operator new",
              detail: "HALO disabled once handle escapes into event loop.",
            },
          ],
        },
        {
          title: "HFT Pattern: Pass Params + Arena promise_type",
          subtitle: "State lives inside arena-allocated coroutine frame",
          latencyLabel: "Safe + 0 global heap",
          tone: "hft",
          steps: [
            {
              label: "Pass order_id as a coroutine parameter",
              detail: "Parameter is copied directly inside the coroutine frame.",
              tag: "owned",
            },
            {
              label: "In lambdas, use init-capture [id = account_id_]",
              detail: "Never rely on implicit [=] capturing raw this.",
            },
            {
              label: "Override promise_type::operator new(size, Arena&)",
              detail: "Routes escaped frames into pre-faulted slab memory.",
              tag: "arena",
            },
          ],
        },
      ],
      invariant:
        "Invariant: Never invoke a capturing lambda as a coroutine—pass state as parameters. Override promise_type::operator new to eliminate heap allocations when HALO cannot apply.",
    },
    blueprint: {
      caption: "arena_coroutine_task.hpp",
      code: `#include <coroutine>
#include <cstddef>
#include <cstdint>

struct SlabArena {
    alignas(64) std::byte buf[4096]{};
    std::size_t offset = 0;

    void* alloc(std::size_t n) noexcept {
        const std::size_t aligned = (n + 15) & ~std::size_t{15};
        if (offset + aligned > sizeof(buf)) return nullptr;
        void* p = buf + offset;
        offset += aligned;
        return p;
    }
};

struct ArenaTask {
    struct promise_type {
        // Routes coroutine frame directly into caller-supplied SlabArena (no malloc).
        static void* operator new(std::size_t n, SlabArena& arena, std::uint64_t) noexcept {
            return arena.alloc(n);
        }
        static void operator delete(void*, std::size_t) noexcept {}

        ArenaTask get_return_object() noexcept {
            return {std::coroutine_handle<promise_type>::from_promise(*this)};
        }
        std::suspend_always initial_suspend() noexcept { return {}; }
        std::suspend_always final_suspend() noexcept { return {}; }
        void return_void() noexcept {}
        void unhandled_exception() noexcept {}
    };

    std::coroutine_handle<promise_type> handle;
};

// Pass order_id as a parameter so it lives inside the coroutine frame, not a lambda closure.
inline ArenaTask send_async(SlabArena& arena, std::uint64_t order_id) {
    (void)arena;
    (void)order_id;
    co_return;
}`,
      invariants: [
        "Always copy needed state into coroutine *parameters* rather than capturing inside a temporary lambda coroutine.",
        "Use explicit init-capture (`[id = member_]`) or `[*this]` instead of implicit `[=]` inside member functions.",
        "Override `promise_type::operator new` / `operator delete` to back non-HALO coroutines with a slab/pool allocator.",
        "Pass `noexcept` on `initial_suspend`, `final_suspend`, and `unhandled_exception` (when compiling without exceptions).",
      ],
    },
    costProfile: [
      {
        dimension: "Escaping coroutine frame alloc",
        naive: "Global ::operator new per async request",
        pattern: "promise_type::operator new into SlabArena",
        impact: "Zero malloc contention on event loop",
      },
      {
        dimension: "State lifetime across co_await",
        naive: "[id]() -> Task { co_await ... }() (UAF)",
        pattern: "Task fn(uint64_t id) (copied into frame)",
        impact: "Memory-safe across arbitrary suspensions",
      },
      {
        dimension: "Async lambda inside class method",
        naive: "[=]() { return member_; } (raw this ptr)",
        pattern: "[m = member_]() { return m; }",
        impact: "Eliminates dangling object dereference",
      },
    ],
    studyTopics: [
      { slug: "lambdas", title: "Lambdas" },
      { slug: "coroutines", title: "Coroutines" },
      {
        slug: "coroutine-library-and-generators",
        title: "Coroutine library and generators",
      },
    ],
    cpprefLinks: [
      { path: "language/lambda", label: "Lambda expressions" },
      { path: "coroutine/coroutine_handle", label: "std::coroutine_handle" },
      { path: "language/storage_duration", label: "Storage duration" },
    ],
    drills: [
      {
        id: "hft-lambda-implicit-this-dangling",
        companionId: "lambda-closures",
        canonicalPath: "language/lambda",
        topicSlug: "lambdas",
        topicTitle: "Lambdas",
        trapLevel: "subtle",
        difficultyLabel: "Phone Screen",
        standardClause: "[expr.prim.lambda.capture]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=lambdas-coroutines-and-captures#trap-hft-lambda-implicit-this-dangling",
        linkLabel: "Pattern 16 · Lambdas & coroutines",
        prompt:
          "An engineer writes `[=]` expecting `account_id_` to be copied into the returned callback. Why does calling the callback after `Session` dies trigger a use-after-free?",
        code: `#include <cstdint>

struct Session {
    std::uint64_t account_id_ = 77;

    auto make_callback() const {
        return [=]() { return account_id_; };
    }
};`,
        options: [
          "`account_id_` is copied by value; this code is completely safe",
          "`[=]` inside a member function captures the raw **`this` pointer** by value (deprecated in C++20), *not* `account_id_`—use `[id = account_id_]` or `[*this]`",
          "`const` member functions cannot capture member variables by value",
          "`auto` return type forces dangling references on lambdas",
        ],
        correctIndex: 1,
        explanation:
          "Default copy-capture `[=]` never copies individual data members; it captures the enclosing `this` pointer by value (`this->account_id_`). When the `Session` is destroyed, invoking the callback dereferences dangling `this`. C++20 deprecated implicit `this` capture via `[=]` (`P0806R2`); use `[id = account_id_]`.",
      },
      {
        id: "hft-coro-capturing-lambda-uaf",
        companionId: "coroutine-frame",
        canonicalPath: "coroutine/coroutine_handle",
        topicSlug: "coroutines",
        topicTitle: "Coroutines",
        trapLevel: "standard-lawyer",
        difficultyLabel: "Onsite Loop",
        standardClause: "[dcl.fct.def.coroutine]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=lambdas-coroutines-and-captures#trap-hft-coro-capturing-lambda-uaf",
        linkLabel: "Pattern 16 · Lambdas & coroutines",
        prompt:
          "What is the subtle lifetime bug when immediately invoking a capturing lambda that is a C++20 coroutine?",
        code: `#include <coroutine>
#include <cstdint>

struct Task {
    struct promise_type {
        Task get_return_object() noexcept { return {}; }
        std::suspend_always initial_suspend() noexcept { return {}; }
        std::suspend_always final_suspend() noexcept { return {}; }
        void return_void() noexcept {}
        void unhandled_exception() noexcept {}
    };
};

Task spawn(std::uint64_t order_id) {
    return [order_id]() -> Task {
        co_return; // if suspended here and resumed later, order_id dangles!
    }();
}`,
        options: [
          "Lambda captures are always deep-copied into the coroutine frame",
          "The coroutine frame stores a pointer to the **temporary lambda closure object**, NOT a copy of `order_id`; once the coroutine suspends and the full-expression ends, the closure dies—causing UAF on resume unless `order_id` is passed as a parameter",
          "C++20 forbids lambdas from returning coroutine types",
          "Only reference captures `[&order_id]` dangle in coroutine lambdas",
        ],
        correctIndex: 1,
        explanation:
          "A lambda's `operator()` is a member function taking an implicit `this` pointer to the closure object. Coroutines copy their *parameters* (including `this`, the pointer!) into the coroutine frame—never the pointed-to closure object itself! Once `spawn()` returns, resuming the coroutine reads freed stack memory. Pass `order_id` as a coroutine parameter instead.",
      },
      {
        id: "hft-coro-halo-and-promise-new",
        companionId: "coroutine-frame",
        canonicalPath: "coroutine/coroutine_handle",
        topicSlug: "coroutine-library-and-generators",
        topicTitle: "Coroutine library and generators",
        trapLevel: "cppcon-stage",
        difficultyLabel: "Desk Lead",
        standardClause: "[dcl.fct.def.coroutine]",
        filterGroupId: "track:hft-interview",
        href: "/interview?pattern=lambdas-coroutines-and-captures#trap-hft-coro-halo-and-promise-new",
        linkLabel: "Pattern 16 · Lambdas & coroutines",
        prompt:
          "Your event loop stores suspended `Task` handles inside a queue. Why does Clang/GCC still call `::operator new` despite HALO, and how do you eliminate the global heap call deterministically?",
        code: `#include <cstddef>

struct Task {
    struct promise_type {
        static void* operator new(std::size_t n); // custom arena hook
        static void operator delete(void* p, std::size_t n) noexcept;
        // ...
    };
};`,
        options: [
          "HALO always works even across separately compiled event loops",
          "HALO (Heap Allocation eLision) requires the coroutine call to be inlined *and* its lifetime strictly nested inside the caller; escaping handles force dynamic allocation unless you override `promise_type::operator new` to pull from a pre-allocated slab/arena",
          "Coroutines allocate frames on the caller's stack whenever `-fno-exceptions` is enabled",
          "Adding `inline` to a coroutine guarantees zero heap allocations in C++23",
        ],
        correctIndex: 1,
        explanation:
          "HALO is an opportunistic compiler optimization, not a language guarantee: the moment a coroutine handle outlives its caller (e.g. pushed into an epoll/io_uring ready queue), the compiler cannot place the frame on the caller's stack and falls back to `::operator new`. Overriding `promise_type::operator new` / `delete` gives deterministic zero-malloc arena allocation.",
      },
    ],
  },
];

export const HFT_SIGNAL_CHEATSHEET: HftSignalCheatRow[] = [
  {
    id: "sig-move-1",
    promptCue: "Custom buffer class slows down on std::vector::push_back growth",
    symptom: "Unexpected deep copies / malloc burst during resize",
    patternId: "move-and-noexcept",
    patternNumber: 1,
    patternShortTitle: "Move & noexcept",
    quickRule: "Mark move ctor/assign noexcept so move_if_noexcept steals pointers.",
  },
  {
    id: "sig-move-2",
    promptCue: "Factory writes `return std::move(local_obj);`",
    symptom: "Extra move constructor call on return path",
    patternId: "move-and-noexcept",
    patternNumber: 1,
    patternShortTitle: "Move & noexcept",
    quickRule: "Return local id-expression bare to permit NRVO and implicit move.",
  },
  {
    id: "sig-mem-1",
    promptCue: "Flag uses `memory_order_relaxed` to publish a struct or double",
    symptom: "Passes x86 tests, UB data race, breaks on ARM64 / -O3",
    patternId: "memory-ordering",
    patternNumber: 2,
    patternShortTitle: "Memory ordering",
    quickRule: "Pair store(release) with load(acquire) for happens-before publication.",
  },
  {
    id: "sig-mem-2",
    promptCue: "Dekker / store-buffering test (`x=1; r1=y;` || `y=1; r2=x;`)",
    symptom: "Both threads observe 0 even with acquire-release on x86-64",
    patternId: "memory-ordering",
    patternNumber: 2,
    patternShortTitle: "Memory ordering",
    quickRule: "StoreLoad crosses private store buffers; only seq_cst forbids (0, 0).",
  },
  {
    id: "sig-cache-1",
    promptCue: "Adjacent worker counters scale poorly across cores",
    symptom: "High L1 misses / MESI RFO HITM traffic in perf c2c",
    patternId: "cache-line-geometry",
    patternNumber: 3,
    patternShortTitle: "Cache & false sharing",
    quickRule: "Pad contended write slots to alignas(64) (or 128B on Xeon pairs).",
  },
  {
    id: "sig-cache-2",
    promptCue: "Already-padded SPSC ring still misses on every push()",
    symptom: "True sharing caused by reading remote atomic tail_ every op",
    patternId: "cache-line-geometry",
    patternNumber: 3,
    patternShortTitle: "Cache & false sharing",
    quickRule: "Keep non-atomic cached_tail_ local; refresh only when ring looks full.",
  },
  {
    id: "sig-lf-1",
    promptCue: "Treiber stack push sets `n->next = old` before CAS loop",
    symptom: "Silent node loss under concurrent pushes or ABA corruption",
    patternId: "lock-free-and-aba",
    patternNumber: 4,
    patternShortTitle: "Lock-free & ABA",
    quickRule: "Refresh n->next inside the CAS loop; tag/reclaim against ABA.",
  },
  {
    id: "sig-lf-2",
    promptCue: "16-byte `std::atomic<TaggedPtr>` for lock-free ABA tagging",
    symptom: "Hidden global spinlock calls into libatomic without -mcx16",
    patternId: "lock-free-and-aba",
    patternNumber: 4,
    patternShortTitle: "Lock-free & ABA",
    quickRule: "Guard every custom atomic with static_assert(is_always_lock_free).",
  },
  {
    id: "sig-wire-1",
    promptCue: "Raw NIC byte buffer cast straight to `const Msg*`",
    symptom: "Strict aliasing UB, missing object lifetime, or SIGBUS",
    patternId: "wire-parsing-and-aliasing",
    patternNumber: 5,
    patternShortTitle: "Wire parsing & UB",
    quickRule: "Check bounds + alignment; use start_lifetime_as or memcpy fallback.",
  },
  {
    id: "sig-wire-2",
    promptCue: "Inspecting float bits via pointer cast or inactive union member",
    symptom: "TBAA miscompilation under -O2/-O3",
    patternId: "wire-parsing-and-aliasing",
    patternNumber: 5,
    patternShortTitle: "Wire parsing & UB",
    quickRule: "Use constexpr std::bit_cast<uint32_t>(f) instead of type punning.",
  },
  {
    id: "sig-disp-1",
    promptCue: "Hot feed handler dispatches via `virtual on_msg()`",
    symptom: "vptr chase, BTB mispredict flushes, no cross-call inlining",
    patternId: "static-dispatch",
    patternNumber: 6,
    patternShortTitle: "Static dispatch",
    quickRule: "Use C++20 concepts + C++23 deducing this or sealed CRTP.",
  },
  {
    id: "sig-disp-2",
    promptCue: "`(ptr != nullptr) & (ptr->qty > 0)` 'branchless' guard",
    symptom: "Crash on null pointer because bitwise & never short-circuits",
    patternId: "static-dispatch",
    patternNumber: 6,
    patternShortTitle: "Static dispatch",
    quickRule: "Keep && for pointer guards; apply [[likely]]/[[unlikely]] hints.",
  },
  {
    id: "sig-alloc-1",
    promptCue: "`std::pmr::vector<std::string>` still triggers operator new",
    symptom: "Spikes during order-symbol bursts despite stack arena",
    patternId: "zero-allocation-arenas",
    patternNumber: 7,
    patternShortTitle: "Arenas & SBO traps",
    quickRule: "Use pmr::string inside pmr::vector + null_memory_resource upstream.",
  },
  {
    id: "sig-alloc-2",
    promptCue: "`std::memcpy` relocating `std::string` array for speed",
    symptom: "Corrupted short strings on Linux GCC libstdc++",
    patternId: "zero-allocation-arenas",
    patternNumber: 7,
    patternShortTitle: "Arenas & SBO traps",
    quickRule: "libstdc++ SSO points inside _M_local_buf; never memcpy non-trivial types.",
  },
  {
    id: "sig-abi-1",
    promptCue: "Small 8-byte wrapper adds empty `~Id() {}` destructor",
    symptom: "Struct spills to stack via hidden pointer instead of %rdi/%rax",
    patternId: "forwarding-and-abi",
    patternNumber: 8,
    patternShortTitle: "Forwarding & ABI",
    quickRule: "Keep special members `= default` and assert is_trivially_copyable_v.",
  },
  {
    id: "sig-abi-2",
    promptCue: "Template `Wrapper(T&&)` alongside `Wrapper(const Wrapper&)`",
    symptom: "Copying a non-const Wrapper fails inside forwarding ctor",
    patternId: "forwarding-and-abi",
    patternNumber: 8,
    patternShortTitle: "Forwarding & ABI",
    quickRule: "Constrain with requires (!same_as<remove_cvref_t<T>, Wrapper>).",
  },
  {
    id: "sig-flat-1",
    promptCue: "`unordered_map<std::string, V>::find(string_view)` allocates",
    symptom: "Temp std::string heap allocation on every symbol lookup",
    patternId: "flat-containers-and-invalidation",
    patternNumber: 9,
    patternShortTitle: "Flat containers",
    quickRule: "Add using is_transparent = void on BOTH Hash and KeyEqual.",
  },
  {
    id: "sig-flat-2",
    promptCue: "Migrating from `unordered_map` to C++23 `flat_map`",
    symptom: "Element refs dangle on insert; clear() retains huge bucket count",
    patternId: "flat-containers-and-invalidation",
    patternNumber: 9,
    patternShortTitle: "Flat containers",
    quickRule: "Never hold refs across flat_map mutations; swap map after bursts.",
  },
  {
    id: "sig-view-1",
    promptCue: "Passing `string_view::substr().data()` into `strtol`/`atof`",
    symptom: "Reads past slice boundary and touches global locale lock",
    patternId: "dangling-views-and-lifetimes",
    patternNumber: 10,
    patternShortTitle: "Views & lifetimes",
    quickRule: "Use std::from_chars(sv.data(), sv.data() + sv.size(), out).",
  },
  {
    id: "sig-view-2",
    promptCue: "`const std::string_view& sv = make_string();` or C++20 range-for",
    symptom: "Use-after-free immediately after semicolon / before iter 0",
    patternId: "dangling-views-and-lifetimes",
    patternNumber: 10,
    patternShortTitle: "Views & lifetimes",
    quickRule: "Lifetime extension never chains through converting constructors.",
  },
  {
    id: "sig-ce-1",
    promptCue: "Global mutable sequence counter with runtime init order risk",
    symptom: "SIOF crash or magic-static __cxa_guard_acquire overhead",
    patternId: "compile-time-and-consteval",
    patternNumber: 11,
    patternShortTitle: "consteval & statics",
    quickRule: "Use constinit for mutable static init; consteval for .rodata tables.",
  },
  {
    id: "sig-ce-2",
    promptCue: "`if constexpr (std::is_constant_evaluated())` inside helper",
    symptom: "Runtime SIMD else-branch silently deleted forever",
    patternId: "compile-time-and-consteval",
    patternNumber: 11,
    patternShortTitle: "consteval & statics",
    quickRule: "Replace with C++23 `if consteval`.",
  },
  {
    id: "sig-err-1",
    promptCue: "Throwing on 0.5% order rejects or inside `~Guard()`",
    symptom: "5–30 µs DWARF unwind tail or instant std::terminate()",
    patternId: "error-handling-zero-exception",
    patternNumber: 12,
    patternShortTitle: "Zero-exception errors",
    quickRule: "Destructors are noexcept(true); return trivial error enums.",
  },
  {
    id: "sig-err-2",
    promptCue: "`std::expected<uint64_t, std::string>` on hot return path",
    symptom: "Even 99.99% OK calls spill return value onto stack memory",
    patternId: "error-handling-zero-exception",
    patternNumber: 12,
    patternShortTitle: "Zero-exception errors",
    quickRule: "Keep E a trivial uint8_t enum so expected stays in %rax/%rdx.",
  },
  {
    id: "sig-bit-1",
    promptCue: "`(1ULL << bits) - 1` or `(pos + qty) < pos` on signed int",
    symptom: "Shift-width UB wraps mod 64; -O2 deletes signed overflow check",
    patternId: "bitwise-and-simd",
    patternNumber: 13,
    patternShortTitle: "Bitwise & SIMD",
    quickRule: "Guard shift < width; check pos > INT_MAX - qty before adding.",
  },
  {
    id: "sig-bit-2",
    promptCue: "Finding best price across 64 ticks or vectorizing `double*`",
    symptom: "Linear branchy scan or runtime pointer-overlap prologue",
    patternId: "bitwise-and-simd",
    patternNumber: 13,
    patternShortTitle: "Bitwise & SIMD",
    quickRule: "Use std::countr_zero bitmap + __restrict__/assume_aligned<64>.",
  },
  {
    id: "sig-time-1",
    promptCue: "`system_clock` timeout or `log(now(), (work(), now()))`",
    symptom: "NTP slew breaks timeout; right-to-left args give negative delta",
    patternId: "time-tsc-and-determinism",
    patternNumber: 14,
    patternShortTitle: "TSC clocks & warmup",
    quickRule: "Use steady_clock / serialized rdtsc in separate statements.",
  },
  {
    id: "sig-time-2",
    promptCue: "180 ns flood benchmark vs 2,500 ns after 5 s market silence",
    symptom: "Cold L1i, L1d, dTLB, and BTB eviction between bursts",
    patternId: "time-tsc-and-determinism",
    patternNumber: 14,
    patternShortTitle: "TSC clocks & warmup",
    quickRule: "Warm exact hot path periodically via template <bool DryRun>.",
  },
  {
    id: "sig-spin-1",
    promptCue: "`while (flag.test_and_set(acquire)) {}` without `pause`",
    symptom: "RFO storm starves lock holder; pipeline flush on unlock",
    patternId: "spinlocks-and-os-bypass",
    patternNumber: 15,
    patternShortTitle: "Spinlocks & RT threads",
    quickRule: "Use C++20 TTAS flag.test(relaxed) + cpu_pause() in inner loop.",
  },
  {
    id: "sig-spin-2",
    promptCue: "User-space spinlock shared with `SCHED_FIFO` on same core",
    symptom: "100% CPU permanent livelock on preemption",
    patternId: "spinlocks-and-os-bypass",
    patternNumber: 15,
    patternShortTitle: "Spinlocks & RT threads",
    quickRule: "User-space spinlocks lack PRIO_INHERIT; use wait-free SPSC.",
  },
  {
    id: "sig-coro-1",
    promptCue: "`[=]() { return member_; }` or `[id]() -> Task { co_await ... }()`",
    symptom: "Raw this pointer or closure object destroyed before resume (UAF)",
    patternId: "lambdas-coroutines-and-captures",
    patternNumber: 16,
    patternShortTitle: "Lambdas & coroutines",
    quickRule: "Use [m = member_] for lambdas; pass coroutine state as parameters.",
  },
  {
    id: "sig-coro-2",
    promptCue: "Async C++20 coroutine handle escapes into event loop",
    symptom: "HALO defeated; global ::operator new on every request",
    patternId: "lambdas-coroutines-and-captures",
    patternNumber: 16,
    patternShortTitle: "Lambdas & coroutines",
    quickRule: "Override promise_type::operator new into a pre-allocated slab.",
  },
];

export const HFT_INTERVIEW_QUIZZES: QuizQuestion[] =
  HFT_INTERVIEW_PATTERNS.flatMap((pattern) => pattern.drills);

export function searchHftPatterns(query: string): HftInterviewPattern[] {
  const q = query.trim().toLowerCase();
  if (!q) return HFT_INTERVIEW_PATTERNS;

  return HFT_INTERVIEW_PATTERNS.filter((p) => {
    const haystack = [
      p.title,
      p.shortTitle,
      p.subtitle,
      p.domain,
      p.clauses.join(" "),
      p.signals.map((s) => `${s.cue} ${s.probe}`).join(" "),
      p.drills.map((d) => `${d.prompt} ${d.standardClause}`).join(" "),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}
