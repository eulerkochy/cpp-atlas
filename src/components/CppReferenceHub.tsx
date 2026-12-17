"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { openGlobalSearch } from "@/components/CommandPalette";
import { SearchShortcutHint } from "@/components/SearchShortcutHint";
import { cn } from "@/lib/utils";

type StdTag = "C++11" | "C++14" | "C++17" | "C++20" | "C++23" | "C++26" | "TS";

type StdFilter = "all" | "11+" | "20+" | "23" | "26";

interface RefItem {
  label: string;
  href: string;
  code?: boolean;
  std?: StdTag;
  note?: string;
}

interface RefCard {
  id: string;
  title: string;
  href: string;
  std?: StdTag;
  summary: string;
  items: RefItem[];
}

interface RefBand {
  id: string;
  title: string;
  subtitle: string;
  cards: RefCard[];
}

const STANDARD_LINKS: { label: string; href: string }[] = [
  { label: "C++11", href: "/w/cpp/11" },
  { label: "C++14", href: "/w/cpp/14" },
  { label: "C++17", href: "/w/cpp/17" },
  { label: "C++20", href: "/w/cpp/20" },
  { label: "C++23", href: "/w/cpp/23" },
  { label: "C++26", href: "/w/cpp/26" },
];

const QUICK_LOOKUPS: { label: string; href: string }[] = [
  { label: "Compiler support", href: "/w/cpp/compiler_support" },
  { label: "Standard headers", href: "/w/cpp/header" },
  { label: "Named requirements", href: "/w/cpp/named_req" },
  { label: "std Symbol Index", href: "/w/cpp/symbol_index" },
  { label: "Full index", href: "/w/cpp/index" },
];

const BANDS: RefBand[] = [
  {
    id: "core",
    title: "Core Language & Support",
    subtitle: "Grammar, type system, expressions, templates, diagnostics, and compile-time reflection tools.",
    cards: [
      {
        id: "language",
        title: "Language",
        href: "/w/cpp/language",
        summary: "Lexing, expressions, statements, classes, templates, and exceptions.",
        items: [
          { label: "Keywords", href: "/w/cpp/keyword" },
          { label: "Preprocessor", href: "/w/cpp/preprocessor" },
          { label: "ASCII chart", href: "/w/cpp/language/ascii" },
          { label: "Basic concepts", href: "/w/cpp/language/basic_concepts" },
          { label: "Comments", href: "/w/cpp/comment" },
          { label: "Names & lookup", href: "/w/cpp/language/lookup" },
          { label: "Types", href: "/w/cpp/language/type" },
          { label: "Fundamental types", href: "/w/cpp/language/types" },
          { label: "main()", href: "/w/cpp/language/main_function", code: true },
          { label: "Expressions", href: "/w/cpp/language/expressions" },
          { label: "Value categories", href: "/w/cpp/language/value_category" },
          { label: "Evaluation order", href: "/w/cpp/language/eval_order" },
          { label: "Operators & precedence", href: "/w/cpp/language/operator_precedence" },
          { label: "Conversions", href: "/w/cpp/language/expressions#Conversions" },
          { label: "Literals", href: "/w/cpp/language/expressions#Literals" },
          { label: "Statements", href: "/w/cpp/language/statements" },
          { label: "if / switch", href: "/w/cpp/language/if" },
          { label: "for", href: "/w/cpp/language/for", code: true },
          { label: "range-for", href: "/w/cpp/language/range-for", code: true, std: "C++11" },
          { label: "while / do", href: "/w/cpp/language/while" },
          { label: "Declarations", href: "/w/cpp/language/declarations" },
          { label: "Initialization", href: "/w/cpp/language/initialization" },
          { label: "Functions", href: "/w/cpp/language/functions" },
          { label: "Overloading", href: "/w/cpp/language/overload_resolution" },
          { label: "Classes", href: "/w/cpp/language/classes" },
          { label: "Unions", href: "/w/cpp/language/union" },
          { label: "Templates", href: "/w/cpp/language/templates" },
          { label: "Exceptions", href: "/w/cpp/language/exceptions" },
          { label: "Freestanding", href: "/w/cpp/freestanding" },
        ],
      },
      {
        id: "support-concepts",
        title: "Language Support & Concepts",
        href: "/w/cpp/utility#Language_support",
        summary: "Runtime primitives, coroutines, type info, concepts, and feature-test macros.",
        items: [
          { label: "Program utilities", href: "/w/cpp/utility/program" },
          { label: "Signals & jumps", href: "/w/cpp/utility/program#Signals" },
          { label: "Basic memory (new)", href: "/w/cpp/memory/new" },
          { label: "Variadic functions", href: "/w/cpp/utility/variadic" },
          { label: "source_location", href: "/w/cpp/utility/source_location", code: true, std: "C++20" },
          { label: "Coroutine support", href: "/w/cpp/coroutine", std: "C++20" },
          { label: "Three-way comparison", href: "/w/cpp/utility#Three-way_comparison", std: "C++20" },
          { label: "Type support", href: "/w/cpp/types" },
          { label: "type_info", href: "/w/cpp/types/type_info", code: true },
          { label: "numeric_limits", href: "/w/cpp/types/numeric_limits", code: true },
          { label: "exception", href: "/w/cpp/error/exception", code: true },
          { label: "initializer_list", href: "/w/cpp/utility/initializer_list", code: true, std: "C++11" },
          { label: "Concepts library", href: "/w/cpp/concepts", std: "C++20" },
          { label: "Language feature tests", href: "/w/cpp/feature_test", std: "C++20" },
          { label: "Library feature tests", href: "/w/cpp/utility/feature_test", std: "C++20" },
        ],
      },
      {
        id: "diagnostics-meta",
        title: "Diagnostics & Metaprogramming",
        href: "/w/cpp/error",
        summary: "Error reporting, stack traces, debugging support, type traits, and compile-time ratios.",
        items: [
          { label: "Assertions", href: "/w/cpp/error#Assertions" },
          { label: "System error", href: "/w/cpp/error#System_error", std: "C++11" },
          { label: "Exception categories", href: "/w/cpp/error#Exception_categories" },
          { label: "Error numbers", href: "/w/cpp/error#Error_numbers" },
          { label: "basic_stacktrace", href: "/w/cpp/utility/basic_stacktrace", code: true, std: "C++23" },
          { label: "Debugging support", href: "/w/cpp/error#Debugging_support", std: "C++26" },
          { label: "Metaprogramming", href: "/w/cpp/meta", std: "C++11" },
          { label: "Type traits", href: "/w/cpp/meta#Type_traits", std: "C++11" },
          { label: "ratio", href: "/w/cpp/numeric/ratio", code: true, std: "C++11" },
          { label: "integer_sequence", href: "/w/cpp/utility/integer_sequence", code: true, std: "C++14" },
        ],
      },
    ],
  },
  {
    id: "containers-memory",
    title: "Containers, Memory & Utilities",
    subtitle: "Data structures, ownership and allocators, vocabulary types, and bit utilities.",
    cards: [
      {
        id: "containers",
        title: "Containers",
        href: "/w/cpp/container",
        summary: "Sequence, associative, unordered hash tables, adaptors, and non-owning spans.",
        items: [
          { label: "vector", href: "/w/cpp/container/vector", code: true },
          { label: "deque", href: "/w/cpp/container/deque", code: true },
          { label: "array", href: "/w/cpp/container/array", code: true, std: "C++11" },
          { label: "list", href: "/w/cpp/container/list", code: true },
          { label: "forward_list", href: "/w/cpp/container/forward_list", code: true, std: "C++11" },
          { label: "map", href: "/w/cpp/container/map", code: true },
          { label: "multimap", href: "/w/cpp/container/multimap", code: true },
          { label: "set", href: "/w/cpp/container/set", code: true },
          { label: "multiset", href: "/w/cpp/container/multiset", code: true },
          { label: "unordered_map", href: "/w/cpp/container/unordered_map", code: true, std: "C++11" },
          { label: "unordered_multimap", href: "/w/cpp/container/unordered_multimap", code: true, std: "C++11" },
          { label: "unordered_set", href: "/w/cpp/container/unordered_set", code: true, std: "C++11" },
          { label: "unordered_multiset", href: "/w/cpp/container/unordered_multiset", code: true, std: "C++11" },
          { label: "Container adaptors", href: "/w/cpp/container#Container_adaptors" },
          { label: "span", href: "/w/cpp/container/span", code: true, std: "C++20" },
          { label: "mdspan", href: "/w/cpp/container/mdspan", code: true, std: "C++23" },
        ],
      },
      {
        id: "memory",
        title: "Memory Management",
        href: "/w/cpp/memory",
        summary: "Smart pointers, allocator traits, and polymorphic memory resources.",
        items: [
          { label: "Allocators", href: "/w/cpp/memory#Allocators" },
          { label: "Smart pointers", href: "/w/cpp/memory#Smart_pointers" },
          { label: "Memory resources", href: "/w/cpp/memory#Memory_resources", std: "C++17" },
          { label: "Dynamic memory (new/delete)", href: "/w/cpp/memory/new" },
        ],
      },
      {
        id: "utilities",
        title: "General Utilities",
        href: "/w/cpp/utility#General-purpose_utilities",
        summary: "Vocabulary types, function objects, hashing, pairs, tuples, and bit operations.",
        items: [
          { label: "Function objects", href: "/w/cpp/utility/functional" },
          { label: "hash", href: "/w/cpp/utility/hash", code: true, std: "C++11" },
          { label: "Swap", href: "/w/cpp/utility#Swap" },
          { label: "Type operations", href: "/w/cpp/utility#Type_operations", std: "C++11" },
          { label: "Integer comparison", href: "/w/cpp/utility#Integer_comparison_functions", std: "C++20" },
          { label: "pair", href: "/w/cpp/utility/pair", code: true },
          { label: "tuple", href: "/w/cpp/utility/tuple", code: true, std: "C++11" },
          { label: "optional", href: "/w/cpp/utility/optional", code: true, std: "C++17" },
          { label: "expected", href: "/w/cpp/utility/expected", code: true, std: "C++23" },
          { label: "variant", href: "/w/cpp/utility/variant", code: true, std: "C++17" },
          { label: "any", href: "/w/cpp/utility/any", code: true, std: "C++17" },
          { label: "bitset", href: "/w/cpp/utility/bitset", code: true },
          { label: "Bit manipulation", href: "/w/cpp/utility/bit", std: "C++20" },
        ],
      },
    ],
  },
  {
    id: "ranges-strings-numerics",
    title: "Ranges, Algorithms, Strings & Numerics",
    subtitle: "Iterators, lazy range pipelines, text formatting, math, SIMD, and chrono.",
    cards: [
      {
        id: "algorithms-ranges",
        title: "Iterators, Ranges & Algorithms",
        href: "/w/cpp/algorithm",
        summary: "Iterator concepts, lazy views, generators, and parallel or constrained algorithms.",
        items: [
          { label: "Iterators library", href: "/w/cpp/iterator" },
          { label: "Ranges library", href: "/w/cpp/ranges", std: "C++20" },
          { label: "Range factories", href: "/w/cpp/ranges#Range_factories", std: "C++20" },
          { label: "Range adaptors", href: "/w/cpp/ranges#Range_adaptors", std: "C++20" },
          { label: "generator", href: "/w/cpp/coroutine/generator", code: true, std: "C++23" },
          { label: "Algorithms library", href: "/w/cpp/algorithm" },
          { label: "Numeric algorithms", href: "/w/cpp/numeric#Numeric_algorithms" },
          { label: "Execution policies", href: "/w/cpp/algorithm#Execution_policies", std: "C++17" },
          { label: "Constrained algorithms", href: "/w/cpp/algorithm/ranges", std: "C++20" },
        ],
      },
      {
        id: "strings-text",
        title: "Strings & Text Processing",
        href: "/w/cpp/string",
        summary: "Owned strings, views, formatting, locales, text encodings, and regex.",
        items: [
          { label: "basic_string", href: "/w/cpp/string/basic_string", code: true },
          { label: "char_traits", href: "/w/cpp/string/char_traits", code: true },
          { label: "basic_string_view", href: "/w/cpp/string/basic_string_view", code: true, std: "C++17" },
          { label: "Text processing", href: "/w/cpp/text" },
          { label: "Primitive numeric conversions", href: "/w/cpp/text#Primitive_numeric_conversions", std: "C++17" },
          { label: "Formatting", href: "/w/cpp/utility/format", std: "C++20" },
          { label: "locale", href: "/w/cpp/locale/locale", code: true },
          { label: "Character classification", href: "/w/cpp/locale#Character_classification_and_conversion" },
          { label: "text_encoding", href: "/w/cpp/text/text_encoding", code: true, std: "C++26" },
          { label: "Regular expressions", href: "/w/cpp/regex", std: "C++11" },
          { label: "basic_regex", href: "/w/cpp/regex/basic_regex", code: true },
          { label: "ECMAScript grammar", href: "/w/cpp/regex/ecmascript" },
          { label: "Null-terminated byte strings", href: "/w/cpp/string/byte" },
          { label: "Multibyte strings", href: "/w/cpp/string/multibyte" },
          { label: "Wide strings", href: "/w/cpp/string/wide" },
        ],
      },
      {
        id: "numerics-chrono",
        title: "Numerics & Date/Time",
        href: "/w/cpp/numeric",
        summary: "Math functions, linear algebra, SIMD, RNG, floating-point env, and chrono.",
        items: [
          { label: "Common math", href: "/w/cpp/numeric/math" },
          { label: "Special functions", href: "/w/cpp/numeric/special_functions", std: "C++17" },
          { label: "Mathematical constants", href: "/w/cpp/numeric/constants", std: "C++20" },
          { label: "Linear algebra (linalg)", href: "/w/cpp/numeric/linalg", std: "C++26" },
          { label: "Data-parallel (SIMD)", href: "/w/cpp/numeric/simd", std: "C++26" },
          { label: "Random numbers", href: "/w/cpp/numeric/random" },
          { label: "Floating-point env", href: "/w/cpp/numeric/fenv", std: "C++11" },
          { label: "complex", href: "/w/cpp/numeric/complex", code: true },
          { label: "valarray", href: "/w/cpp/numeric/valarray", code: true },
          { label: "Date & time (chrono)", href: "/w/cpp/chrono" },
          { label: "Calendar", href: "/w/cpp/chrono#Calendar", std: "C++20" },
          { label: "Time zone", href: "/w/cpp/chrono#Time_zone", std: "C++20" },
        ],
      },
    ],
  },
  {
    id: "io-concurrency-ts",
    title: "I/O, Concurrency & Technical Specifications",
    subtitle: "Streams, std::print, filesystem, threads, atomics, std::execution, and TS extensions.",
    cards: [
      {
        id: "io-fs",
        title: "Input/Output & Filesystem",
        href: "/w/cpp/io",
        summary: "Print functions, formatted streams, synchronized output, and path/file APIs.",
        items: [
          { label: "Print functions", href: "/w/cpp/io#Print_functions", std: "C++23" },
          { label: "Stream-based I/O", href: "/w/cpp/io#Stream-based_I.2FO" },
          { label: "I/O manipulators", href: "/w/cpp/io/manip" },
          { label: "basic_istream", href: "/w/cpp/io/basic_istream", code: true },
          { label: "basic_ostream", href: "/w/cpp/io/basic_ostream", code: true },
          { label: "Synchronized output", href: "/w/cpp/io#Synchronized_output", std: "C++20" },
          { label: "Filesystem", href: "/w/cpp/filesystem", std: "C++17" },
        ],
      },
      {
        id: "concurrency-exec",
        title: "Concurrency & Execution",
        href: "/w/cpp/thread",
        std: "C++11",
        summary: "Threads, atomics, memory order, synchronization primitives, and C++26 senders.",
        items: [
          { label: "thread", href: "/w/cpp/thread/thread", code: true },
          { label: "jthread", href: "/w/cpp/thread/jthread", code: true, std: "C++20" },
          { label: "atomic", href: "/w/cpp/atomic/atomic", code: true },
          { label: "atomic_flag", href: "/w/cpp/atomic/atomic_flag", code: true },
          { label: "atomic_ref", href: "/w/cpp/atomic/atomic_ref", code: true, std: "C++20" },
          { label: "memory_order", href: "/w/cpp/atomic/memory_order", code: true },
          { label: "Mutual exclusion", href: "/w/cpp/thread#Mutual_exclusion" },
          { label: "Semaphores", href: "/w/cpp/thread#Semaphores", std: "C++20" },
          { label: "Condition variables", href: "/w/cpp/thread#Condition_variables" },
          { label: "Futures", href: "/w/cpp/thread#Futures" },
          { label: "latch", href: "/w/cpp/thread/latch", code: true, std: "C++20" },
          { label: "barrier", href: "/w/cpp/thread/barrier", code: true, std: "C++20" },
          { label: "Safe reclamation", href: "/w/cpp/thread#Safe_Reclamation", std: "C++26" },
          { label: "Execution support", href: "/w/cpp/execution", std: "C++26" },
        ],
      },
      {
        id: "ts-links",
        title: "Technical Specs & Resources",
        href: "/w/cpp/experimental",
        summary: "Library fundamentals TS v1–v3, parallelism/concurrency/reflection TS, and external links.",
        items: [
          { label: "Library fundamentals v1", href: "/w/cpp/experimental/lib_extensions", std: "TS" },
          { label: "resource_adaptor", href: "/w/cpp/experimental/resource_adaptor", code: true, std: "TS" },
          { label: "invocation_type", href: "/w/cpp/experimental/invocation_type", code: true, std: "TS" },
          { label: "Library fundamentals v2", href: "/w/cpp/experimental/lib_extensions_2", std: "TS" },
          { label: "propagate_const", href: "/w/cpp/experimental/propagate_const", code: true, std: "TS" },
          { label: "ostream_joiner", href: "/w/cpp/experimental/ostream_joiner", code: true, std: "TS" },
          { label: "observer_ptr", href: "/w/cpp/experimental/observer_ptr", code: true, std: "TS" },
          { label: "Detection idiom", href: "/w/cpp/experimental/is_detected", std: "TS" },
          { label: "Library fundamentals v3", href: "/w/cpp/experimental/lib_extensions_3", std: "TS" },
          { label: "scope_exit / fail / success", href: "/w/cpp/experimental/scope_exit", code: true, std: "TS" },
          { label: "unique_resource", href: "/w/cpp/experimental/unique_resource", code: true, std: "TS" },
          { label: "Parallelism v2 (simd)", href: "/w/cpp/experimental/simd", std: "TS" },
          { label: "Concurrency TS", href: "/w/cpp/experimental/concurrency", std: "TS" },
          { label: "Transactional Memory", href: "/w/cpp/language/transactional_memory", std: "TS" },
          { label: "Reflection TS", href: "/w/cpp/experimental/reflect", std: "TS" },
          { label: "External links", href: "/w/cpp/links" },
          { label: "Non-ANSI/ISO Libraries", href: "/w/cpp/links/libs" },
        ],
      },
    ],
  },
];

const STD_FILTER_OPTIONS: { id: StdFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "11+", label: "C++11+" },
  { id: "20+", label: "C++20+" },
  { id: "23", label: "C++23" },
  { id: "26", label: "C++26" },
];

function matchesStdFilter(std: StdTag | undefined, filter: StdFilter): boolean {
  if (filter === "all") return true;
  if (!std || std === "TS") return false;
  if (filter === "11+") return true;
  if (filter === "20+") return std === "C++20" || std === "C++23" || std === "C++26";
  if (filter === "23") return std === "C++23";
  if (filter === "26") return std === "C++26";
  return true;
}

export function CppReferenceHub({ totalPages }: { totalPages: number }) {
  const [query, setQuery] = useState("");
  const [stdFilter, setStdFilter] = useState<StdFilter>("all");

  const normalizedQuery = query.trim().toLowerCase();

  const filteredBands = useMemo(() => {
    return BANDS.map((band) => {
      const cards = band.cards
        .map((card) => {
          const cardMatchesQuery =
            !normalizedQuery ||
            card.title.toLowerCase().includes(normalizedQuery) ||
            card.summary.toLowerCase().includes(normalizedQuery);

          const items = card.items.filter((item) => {
            const stdOk = matchesStdFilter(item.std ?? card.std, stdFilter);
            if (!stdOk) return false;
            if (!normalizedQuery) return true;
            return (
              cardMatchesQuery ||
              item.label.toLowerCase().includes(normalizedQuery) ||
              (item.std && item.std.toLowerCase().includes(normalizedQuery))
            );
          });

          if (items.length === 0) return null;
          return { ...card, items };
        })
        .filter((c): c is RefCard => c !== null);

      if (cards.length === 0) return null;
      return { ...band, cards };
    }).filter((b): b is RefBand => b !== null);
  }, [normalizedQuery, stdFilter]);

  return (
    <div className="space-y-10">
      {/* Utility & filter strip */}
      <div className="space-y-4 rounded-[var(--radius-panel)] border border-line bg-paper-raised p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-faint"
              aria-hidden
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter sections, headers, or symbols (vector, atomic, format, C++26)..."
              aria-label="Filter C++ reference sections"
              className="h-10 w-full rounded-full border border-line-strong bg-paper pr-9 pl-10 text-sm text-ink placeholder:text-ink-faint focus:border-ink focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear section filter"
                className="absolute top-1/2 right-2.5 inline-flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-ink/5 hover:text-ink"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex flex-wrap items-center gap-1 rounded-full border border-line bg-paper-sunk p-1"
              role="group"
              aria-label="Filter by standard revision"
            >
              {STD_FILTER_OPTIONS.map((opt) => {
                const active = stdFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStdFilter(opt.id)}
                    className={cn(
                      "cursor-pointer rounded-full px-3 py-1 font-mono text-xs transition-colors",
                      active
                        ? "bg-sun font-semibold text-[color:var(--on-sun)]"
                        : "text-ink-soft hover:text-ink"
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={openGlobalSearch}
              aria-keyshortcuts="Meta+K Control+K"
              className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-line-strong bg-paper px-3.5 text-xs font-medium text-ink transition-colors hover:border-ink"
            >
              <Search className="size-3.5 text-ink-soft" aria-hidden />
              <span>Search {totalPages.toLocaleString("en-US")} pages</span>
              <SearchShortcutHint className="rounded border border-line bg-paper-raised px-1.5 font-mono text-[10px] text-ink-faint" />
            </button>
          </div>
        </div>

        {/* Standards + Quick Lookup Bar */}
        <div className="flex flex-col gap-3 border-t border-line pt-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 font-mono text-xs text-ink-faint">
              Revisions
            </span>
            {STANDARD_LINKS.map((s) => (
              <Link
                key={s.href}
                href={s.href}
                className="inline-flex items-center rounded-[var(--radius-chip)] border border-line bg-paper px-2.5 py-1 font-mono text-xs text-ink transition-colors hover:border-ink"
              >
                {s.label}
              </Link>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
            {QUICK_LOOKUPS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-ink-soft underline decoration-line-strong underline-offset-4 hover:text-ink hover:decoration-ink"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Organized 4-band card grid */}
      {filteredBands.length === 0 ? (
        <div className="rounded-[var(--radius-panel)] border border-dashed border-line-strong px-6 py-12 text-center">
          <p className="text-sm text-ink-soft">
            No sections matched &ldquo;{query}&rdquo; under the current filter.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setStdFilter("all");
              }}
              className="cursor-pointer rounded-full border border-line-strong px-4 py-1.5 text-xs font-medium text-ink hover:border-ink"
            >
              Reset filter
            </button>
            <button
              type="button"
              onClick={openGlobalSearch}
              className="cursor-pointer rounded-full bg-ink px-4 py-1.5 text-xs font-medium text-paper"
            >
              Search all {totalPages.toLocaleString("en-US")} pages
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-12">
          {filteredBands.map((band) => (
            <section key={band.id} aria-labelledby={`band-${band.id}`} className="space-y-4">
              <div className="flex flex-col gap-1 border-b border-line pb-3 sm:flex-row sm:items-baseline sm:justify-between">
                <h2
                  id={`band-${band.id}`}
                  className="font-display text-2xl font-[450] tracking-[-0.02em] text-ink"
                >
                  {band.title}
                </h2>
                <p className="text-sm text-ink-soft">{band.subtitle}</p>
              </div>

              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {band.cards.map((card) => (
                  <article
                    key={card.id}
                    className="flex flex-col gap-3 rounded-[var(--radius-panel)] border border-line bg-paper-raised p-5"
                  >
                    <div className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="font-display text-xl font-[450] tracking-[-0.015em] text-ink">
                          <Link
                            href={card.href}
                            className="decoration-sun decoration-2 underline-offset-4 hover:underline"
                          >
                            {card.title}
                          </Link>
                        </h3>
                        {card.std ? (
                          <span className="shrink-0 rounded-[var(--radius-chip)] bg-sun-wash px-2 py-0.5 font-mono text-[11px] font-medium text-ink">
                            {card.std}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs leading-relaxed text-ink-soft">
                        {card.summary}
                      </p>
                    </div>

                    <ul className="mt-1 flex flex-wrap gap-1.5">
                      {card.items.map((item) => (
                        <li key={`${card.id}-${item.href}-${item.label}`}>
                          <Link
                            href={item.href}
                            className="inline-flex items-baseline gap-1.5 whitespace-nowrap rounded-[var(--radius-chip)] border border-line bg-paper px-2.5 py-1 text-[13px] text-ink-body transition-colors hover:border-line-strong hover:bg-paper-sunk hover:text-ink"
                          >
                            <span
                              className={cn(
                                item.code &&
                                  "font-mono text-[12px] text-ink"
                              )}
                            >
                              {item.label}
                            </span>
                            {item.std ? (
                              <span className="font-mono text-[10px] text-ink-faint">
                                {item.std}
                              </span>
                            ) : null}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
