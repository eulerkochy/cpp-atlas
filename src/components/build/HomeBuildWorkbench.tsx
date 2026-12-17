"use client";

import Link from "next/link";
import { useRef, useState, type KeyboardEvent } from "react";
import { DifficultyBadge } from "@/components/build/DifficultyBadge";
import { buttonVariants } from "@/components/ui/button";
import type { StageDifficulty } from "@/lib/build-challenges";
import { cn } from "@/lib/utils";

export interface WorkbenchStage {
  number: number;
  slug: string;
  title: string;
  difficulty: StageDifficulty;
}

export interface WorkbenchChallenge {
  slug: string;
  title: string;
  tagline: string;
  standard: string;
  stages: WorkbenchStage[];
}

const SHORT_TITLES: Record<string, string> = {
  vector: "std::vector",
  chess: "UCI Chess Engine",
  allocators: "Allocators & std::pmr",
  coroutines: "Coroutines",
  execution: "C++26 Senders & Receivers",
};

const QUIET_LINK =
  "inline-flex min-h-9 items-center rounded-[var(--radius-chip)] text-sm text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

interface TerminalLine {
  text: string;
  tone?: "cmd" | "dim" | "ok";
}

const TONE_CLASS = {
  cmd: "text-white",
  dim: "text-white/55",
  ok: "text-emerald-400",
} as const;

const PASS_NOTE: Record<string, string> = {
  vector: "strong exception guarantee verified under throwing T (GCC 16.2, ASan+UBSan)",
  chess: "perft(5) = 4,865,609 nodes matched (Clang 21, ASan+UBSan)",
  allocators: "pool_resource reclaimed 10,000 blocks with 0 leaks (GCC 16.2, ASan+UBSan)",
  coroutines: "symmetric transfer depth 1,000,000 in O(1) stack (Clang 21, ASan+UBSan)",
  execution: "when_all on thread_pool finished with 0 data races (GCC 16.2, ASan+UBSan)",
};

function shortTitleFor(challenge: WorkbenchChallenge): string {
  return (
    SHORT_TITLES[challenge.slug] ??
    challenge.title.replace(/^Build your own\s+/i, "")
  );
}

function buildTerminalLines(challenge: WorkbenchChallenge): TerminalLine[] {
  const first = challenge.stages[0];
  const last = challenge.stages[challenge.stages.length - 1];
  const mid =
    challenge.stages[Math.min(Math.floor(challenge.stages.length / 2), challenge.stages.length - 1)];
  const passDetail =
    PASS_NOTE[challenge.slug] ?? "all sanitizer and behavior checks passed";

  const lines: TerminalLine[] = [
    { text: "$ ./cppatlas submit --sanitize", tone: "cmd" },
  ];

  if (first) {
    lines.push({
      text: `[tester::#${first.number}] Stage #${first.number} ${first.title}`,
      tone: "dim",
    });
    lines.push({
      text: `[tester::#${first.number}] ✓ ${first.slug} checks passed`,
    });
  }

  if (mid && mid.number !== first?.number && mid.number !== last?.number) {
    lines.push({
      text: `[tester::#${mid.number}] Stage #${mid.number} ${mid.title}`,
      tone: "dim",
    });
    lines.push({
      text: `[tester::#${mid.number}] ✓ ${mid.slug} checks passed`,
    });
  }

  if (last && last.number !== first?.number) {
    lines.push({
      text: `[tester::#${last.number}] Stage #${last.number} ${last.title}`,
      tone: "dim",
    });
    lines.push({
      text: `[tester::#${last.number}] ✓ ${passDetail}`,
    });
  } else if (first) {
    lines.push({
      text: `[tester::#${first.number}] ✓ ${passDetail}`,
    });
  }

  lines.push({
    text: `all ${challenge.stages.length} stages passed ✓ — ${challenge.slug} complete`,
    tone: "ok",
  });

  return lines;
}

export function HomeBuildWorkbench({
  challenges,
}: {
  challenges: WorkbenchChallenge[];
}) {
  const [selectedSlug, setSelectedSlug] = useState(challenges[0]?.slug ?? "");
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const activeIndex = Math.max(
    0,
    challenges.findIndex((c) => c.slug === selectedSlug)
  );
  const active = challenges[activeIndex];
  if (!active) return null;

  const terminalLines = buildTerminalLines(active);

  const onTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const last = challenges.length - 1;
    let next: number;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") {
      next = activeIndex === last ? 0 : activeIndex + 1;
    } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
      next = activeIndex === 0 ? last : activeIndex - 1;
    } else if (e.key === "Home") {
      next = 0;
    } else if (e.key === "End") {
      next = last;
    } else {
      return;
    }
    e.preventDefault();
    setSelectedSlug(challenges[next].slug);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)]">
      <div
        role="tablist"
        aria-label="Build projects"
        aria-orientation="vertical"
        className="flex flex-col gap-2.5"
      >
        {challenges.map((c, i) => {
          const isSelected = c.slug === active.slug;
          return (
            <button
              key={c.slug}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`build-tab-${c.slug}`}
              aria-selected={isSelected}
              aria-controls="build-workbench-panel"
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setSelectedSlug(c.slug)}
              onKeyDown={onTabKeyDown}
              className={cn(
                "relative flex w-full cursor-pointer items-center justify-between gap-3 overflow-hidden rounded-[var(--radius-panel)] border px-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                isSelected
                  ? "border-ink bg-paper-raised shadow-[0_1px_4px_rgb(0_0_0/0.06)]"
                  : "border-line bg-paper hover:border-line-strong hover:bg-paper-raised/60"
              )}
            >
              {isSelected ? (
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 w-1 bg-[#ffc93a]"
                />
              ) : null}
              <span className="min-w-0 truncate font-display text-[1.02rem] font-[480] tracking-[-0.015em] text-ink">
                {shortTitleFor(c)}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="rounded-[var(--radius-chip)] border border-line bg-paper-sunk px-2 py-0.5 font-mono text-[11px] text-ink-soft">
                  {c.standard}
                </span>
                <span className="text-xs text-ink-soft tabular-nums">
                  {c.stages.length} stages
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div
        id="build-workbench-panel"
        role="tabpanel"
        aria-labelledby={`build-tab-${active.slug}`}
        className="overflow-hidden rounded-[var(--radius-window)] border border-line bg-paper-raised"
      >
        <div className="border-b border-line px-5 py-5 sm:px-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1.5">
              <h3 className="font-display text-xl font-[480] tracking-[-0.02em] text-ink sm:text-[1.35rem]">
                {active.title}
              </h3>
              <p className="max-w-[60ch] text-sm leading-relaxed text-ink-soft">
                {active.tagline}
              </p>
            </div>
            <span className="shrink-0 rounded-[var(--radius-chip)] border border-line bg-paper-sunk px-2.5 py-1 font-mono text-xs text-ink-soft">
              {active.standard}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-5">
            <Link
              href={`/build/${active.slug}/setup`}
              className={buttonVariants({ size: "sm" })}
            >
              Start {active.slug}
            </Link>
            <Link href={`/build/${active.slug}`} className={QUIET_LINK}>
              Challenge overview
            </Link>
          </div>
        </div>

        <ol className="grid gap-1 p-4 sm:grid-cols-2 sm:px-5 sm:py-4">
          {active.stages.map((stage) => (
            <li key={stage.slug} className="min-w-0">
              <Link
                href={`/build/${active.slug}/${stage.slug}`}
                className="flex min-w-0 items-center gap-2.5 rounded-[var(--radius-chip)] border border-transparent px-2.5 py-2 transition-colors hover:border-line hover:bg-paper-sunk/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <span className="w-4 shrink-0 font-mono text-xs text-ink-faint tabular-nums">
                  {stage.number}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm text-ink">
                  {stage.title}
                </span>
                <DifficultyBadge difficulty={stage.difficulty} className="shrink-0" />
              </Link>
            </li>
          ))}
        </ol>

        <figure
          aria-label={`Example ./cppatlas submit output for ${active.title}`}
          className="border-t border-line bg-[var(--instrument-bg,#0f1626)] text-white/85"
        >
          <div
            aria-hidden
            className="flex items-center justify-between border-b border-white/10 px-5 py-2.5"
          >
            <div className="flex gap-1.5">
              <span className="size-2.5 rounded-full bg-white/15" />
              <span className="size-2.5 rounded-full bg-white/15" />
              <span className="size-2.5 rounded-full bg-white/15" />
            </div>
            <span className="font-mono text-[11px] text-white/50">
              {active.slug} grader
            </span>
          </div>
          <pre
            tabIndex={0}
            className="overflow-x-auto px-5 py-4 font-mono text-[0.78rem] leading-[1.65] text-white/80 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white/60"
          >
            {terminalLines.map((line, idx) => (
              <div
                key={idx}
                className={line.tone ? TONE_CLASS[line.tone] : undefined}
              >
                {line.text}
              </div>
            ))}
          </pre>
        </figure>
      </div>
    </div>
  );
}
