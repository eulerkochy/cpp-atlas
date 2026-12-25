"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  Clock,
  ExternalLink,
  Radar,
  RotateCcw,
  Search,
  Shuffle,
  TerminalSquare,
} from "lucide-react";
import { CppCodeBlock } from "@/components/CppCodeBlock";
import { HftHardwareSchematic } from "@/components/HftHardwareSchematic";
import { InlineCodeText } from "@/components/InlineCodeText";
import { useProgress } from "@/components/ProgressProvider";
import { QuizModule } from "@/components/QuizModule";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  HFT_INTERVIEW_PATTERNS,
  HFT_INTERVIEW_QUIZZES,
  HFT_SIGNAL_CHEATSHEET,
  type HftInterviewStage,
  type HftPatternId,
} from "@/data/hft-interview";
import { cn } from "@/lib/utils";
import { standardRefToUrl } from "@/types/topics";

type CourseView = "curriculum" | "signals" | "gauntlet";
type ProgressFilter = "all" | "unanswered" | "missed" | "saved";
type StageFilter = "all" | HftInterviewStage;

const DEFAULT_PATTERN_ID: HftPatternId = "move-and-noexcept";
const URL_EVENT = "cppatlas:interview-url";

const VALID_VIEWS = new Set<CourseView>(["curriculum", "signals", "gauntlet"]);
const VALID_PATTERNS = new Set<string>(HFT_INTERVIEW_PATTERNS.map((p) => p.id));

const DRILL_TO_PATTERN = new Map<string, HftPatternId>();
for (const pattern of HFT_INTERVIEW_PATTERNS) {
  for (const drill of pattern.drills) {
    DRILL_TO_PATTERN.set(drill.id, pattern.id);
  }
}

function readUrlState(): { patternId: HftPatternId; view: CourseView } {
  if (typeof window === "undefined") {
    return { patternId: DEFAULT_PATTERN_ID, view: "curriculum" };
  }
  const params = new URLSearchParams(window.location.search);
  const rawPattern = params.get("pattern");
  const rawView = params.get("view");
  return {
    patternId:
      rawPattern && VALID_PATTERNS.has(rawPattern)
        ? (rawPattern as HftPatternId)
        : DEFAULT_PATTERN_ID,
    view:
      rawView && VALID_VIEWS.has(rawView as CourseView)
        ? (rawView as CourseView)
        : "curriculum",
  };
}

function readPatternFromUrl(): HftPatternId {
  return readUrlState().patternId;
}

function readViewFromUrl(): CourseView {
  return readUrlState().view;
}

function subscribeUrlState(callback: () => void): () => void {
  window.addEventListener("popstate", callback);
  window.addEventListener(URL_EVENT, callback);
  return () => {
    window.removeEventListener("popstate", callback);
    window.removeEventListener(URL_EVENT, callback);
  };
}

function updateUrlState(next: { patternId?: HftPatternId; view?: CourseView }) {
  if (typeof window === "undefined") return;
  const current = readUrlState();
  const patternId = next.patternId ?? current.patternId;
  const view = next.view ?? current.view;
  const url = new URL(window.location.href);

  if (view === "curriculum") url.searchParams.delete("view");
  else url.searchParams.set("view", view);

  if (patternId === DEFAULT_PATTERN_ID && view === "curriculum") {
    url.searchParams.delete("pattern");
  } else if (view === "curriculum") {
    url.searchParams.set("pattern", patternId);
  } else {
    url.searchParams.delete("pattern");
  }

  window.history.replaceState(null, "", url);
  window.dispatchEvent(new Event(URL_EVENT));
}

function scrollToWorkspace() {
  if (typeof window === "undefined") return;
  const el = document.getElementById("course-workspace");
  if (el) {
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

export function InterviewCourseClient() {
  const { hydrated, answeredQuizzes, bookmarkedQuizzes } = useProgress();

  const activePatternId = useSyncExternalStore(
    subscribeUrlState,
    readPatternFromUrl,
    () => DEFAULT_PATTERN_ID
  );
  const activeView = useSyncExternalStore(
    subscribeUrlState,
    readViewFromUrl,
    () => "curriculum" as CourseView
  );

  // Signal view search
  const [signalQuery, setSignalQuery] = useState("");

  // Gauntlet filters
  const [stageFilter, setStageFilter] = useState<StageFilter>("all");
  const [gauntletPattern, setGauntletPattern] = useState<"all" | HftPatternId>(
    "all"
  );
  const [progressFilter, setProgressFilter] = useState<ProgressFilter>("all");
  const [mockIds, setMockIds] = useState<string[] | null>(null);

  // Handle deep links like /interview#trap-hft-memorder-storeload-dekker
  useEffect(() => {
    const syncHash = () => {
      const hash = window.location.hash;
      const match = hash.match(/^#trap-(hft-[a-z0-9-]+)$/);
      if (!match) return;
      const drillId = match[1];
      const owner = DRILL_TO_PATTERN.get(drillId);
      if (owner && readViewFromUrl() === "curriculum") {
        if (readPatternFromUrl() !== owner) {
          updateUrlState({ patternId: owner, view: "curriculum" });
        }
      }
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const target = document.getElementById(`trap-${drillId}`);
          if (target) {
            target.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        });
      });
    };

    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  const totalDrills = HFT_INTERVIEW_QUIZZES.length;

  const { solvedCount, missedCount, savedCount, patternMastery, masteredPatterns } =
    useMemo(() => {
      const mastery = new Map<HftPatternId, { solved: number; total: number }>();
      let solved = 0;
      let missed = 0;
      let saved = 0;
      let cleared = 0;

      for (const pattern of HFT_INTERVIEW_PATTERNS) {
        let patternSolved = 0;
        for (const drill of pattern.drills) {
          if (hydrated) {
            const rec = answeredQuizzes[drill.id];
            if (rec?.correct) {
              solved++;
              patternSolved++;
            } else if (rec && !rec.correct) {
              missed++;
            }
            if (bookmarkedQuizzes.includes(drill.id)) {
              saved++;
            }
          }
        }
        mastery.set(pattern.id, {
          solved: patternSolved,
          total: pattern.drills.length,
        });
        if (patternSolved === pattern.drills.length) cleared++;
      }

      return {
        solvedCount: solved,
        missedCount: missed,
        savedCount: saved,
        patternMastery: mastery,
        masteredPatterns: cleared,
      };
    }, [hydrated, answeredQuizzes, bookmarkedQuizzes]);

  const progressPct =
    totalDrills > 0 ? Math.round((solvedCount / totalDrills) * 100) : 0;

  const activeIndex = Math.max(
    0,
    HFT_INTERVIEW_PATTERNS.findIndex((p) => p.id === activePatternId)
  );
  const activePattern = HFT_INTERVIEW_PATTERNS[activeIndex];
  const prevPattern =
    activeIndex > 0 ? HFT_INTERVIEW_PATTERNS[activeIndex - 1] : null;
  const nextPattern =
    activeIndex < HFT_INTERVIEW_PATTERNS.length - 1
      ? HFT_INTERVIEW_PATTERNS[activeIndex + 1]
      : null;

  const filteredSignals = useMemo(() => {
    const q = signalQuery.trim().toLowerCase();
    if (!q) return HFT_SIGNAL_CHEATSHEET;
    return HFT_SIGNAL_CHEATSHEET.filter(
      (row) =>
        row.promptCue.toLowerCase().includes(q) ||
        row.symptom.toLowerCase().includes(q) ||
        row.patternShortTitle.toLowerCase().includes(q) ||
        row.quickRule.toLowerCase().includes(q)
    );
  }, [signalQuery]);

  const filteredDrills = useMemo(() => {
    if (mockIds) {
      return mockIds
        .map((id) => HFT_INTERVIEW_QUIZZES.find((q) => q.id === id))
        .filter((q): q is (typeof HFT_INTERVIEW_QUIZZES)[number] => Boolean(q));
    }

    return HFT_INTERVIEW_QUIZZES.filter((q) => {
      if (stageFilter !== "all" && q.difficultyLabel !== stageFilter) {
        return false;
      }
      if (gauntletPattern !== "all") {
        const owner = DRILL_TO_PATTERN.get(q.id);
        if (owner !== gauntletPattern) return false;
      }
      if (progressFilter !== "all" && hydrated) {
        const rec = answeredQuizzes[q.id];
        if (progressFilter === "unanswered" && rec) return false;
        if (progressFilter === "missed" && (!rec || rec.correct)) return false;
        if (progressFilter === "saved" && !bookmarkedQuizzes.includes(q.id)) {
          return false;
        }
      }
      return true;
    });
  }, [
    mockIds,
    stageFilter,
    gauntletPattern,
    progressFilter,
    hydrated,
    answeredQuizzes,
    bookmarkedQuizzes,
  ]);

  const handleSelectPattern = (id: HftPatternId, scroll = false) => {
    updateUrlState({ patternId: id, view: "curriculum" });
    if (scroll) {
      scrollToWorkspace();
    }
  };

  const handleStartMockLoop = () => {
    // Pick up to 1 drill per shuffled pattern, yielding 5 drills spanning distinct patterns.
    const patternPool = [...HFT_INTERVIEW_PATTERNS];
    for (let i = patternPool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [patternPool[i], patternPool[j]] = [patternPool[j], patternPool[i]];
    }
    const chosen = patternPool.slice(0, 5).map((pattern) => {
      const idx = Math.floor(Math.random() * pattern.drills.length);
      return pattern.drills[idx].id;
    });
    setMockIds(chosen);
    updateUrlState({ view: "gauntlet" });
    scrollToWorkspace();
  };

  const handleResetGauntlet = () => {
    setMockIds(null);
    setStageFilter("all");
    setGauntletPattern("all");
    setProgressFilter("all");
  };

  const hasGauntletFilters =
    mockIds !== null ||
    stageFilter !== "all" ||
    gauntletPattern !== "all" ||
    progressFilter !== "all";

  const syllabusGroups = useMemo(() => {
    const groups: { title: string; patterns: typeof HFT_INTERVIEW_PATTERNS }[] =
      [];
    for (const pattern of HFT_INTERVIEW_PATTERNS) {
      const last = groups[groups.length - 1];
      if (!last || last.title !== pattern.partTitle) {
        groups.push({ title: pattern.partTitle, patterns: [pattern] });
      } else {
        last.patterns.push(pattern);
      }
    }
    return groups;
  }, []);

  return (
    <div id="course-workspace" className="scroll-mt-24 space-y-8">
      {/* Top Course Progress & View Switcher */}
      <div className="space-y-4 rounded-[var(--radius-panel)] border border-line bg-paper-raised p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="tablist"
            aria-label="Interview course views"
            className="flex flex-wrap items-center gap-1.5"
          >
            {(
              [
                {
                  id: "curriculum",
                  label: "Course curriculum",
                  icon: BookOpen,
                },
                {
                  id: "signals",
                  label: "Spot the signal",
                  icon: Radar,
                },
                {
                  id: "gauntlet",
                  label: `All ${totalDrills} tricky drills`,
                  icon: TerminalSquare,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => updateUrlState({ view: tab.id })}
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm transition-colors cursor-pointer",
                    isSelected
                      ? "bg-sun font-medium text-[color:var(--on-sun)]"
                      : "border border-line bg-paper text-ink-soft hover:border-line-strong hover:text-ink"
                  )}
                >
                  <Icon className="size-3.5 shrink-0" aria-hidden />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleStartMockLoop}
              className="cursor-pointer rounded-full"
            >
              <Shuffle className="size-3.5" aria-hidden />
              <span>Mock 5-question HFT loop</span>
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-line pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-ink-soft tabular-nums">
            <span className="font-medium text-ink">
              {solvedCount} / {totalDrills} drills solved
            </span>
            <span>
              {masteredPatterns} / {HFT_INTERVIEW_PATTERNS.length} patterns
              mastered
            </span>
            {missedCount > 0 ? (
              <span className="text-wrong">{missedCount} missed</span>
            ) : null}
            {savedCount > 0 ? <span>{savedCount} saved</span> : null}
          </div>
          <div className="flex w-full items-center gap-3 sm:w-56">
            <Progress
              value={progressPct}
              aria-label="HFT interview course mastery"
              className="h-2 flex-1"
            />
            <span className="w-9 text-right font-mono text-xs text-ink-soft tabular-nums">
              {progressPct}%
            </span>
          </div>
        </div>
      </div>

      {/* View 1: Course Curriculum */}
      {activeView === "curriculum" ? (
        <div className="lg:grid lg:grid-cols-[17.5rem_minmax(0,1fr)] lg:items-start lg:gap-8">
          {/* Mobile horizontal syllabus strip */}
          <div className="mb-6 lg:hidden">
            <div className="mb-2 text-xs font-medium text-ink-soft">
              Jump to pattern
            </div>
            <div className="flex gap-2 overflow-x-auto pb-2">
              {HFT_INTERVIEW_PATTERNS.map((p) => {
                const stat = patternMastery.get(p.id) ?? {
                  solved: 0,
                  total: p.drills.length,
                };
                const isActive = p.id === activePattern.id;
                const isDone = stat.solved === stat.total && stat.total > 0;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-current={isActive ? "step" : undefined}
                    onClick={() => handleSelectPattern(p.id)}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition-colors cursor-pointer",
                      isActive
                        ? "border-ink/20 bg-sun font-medium text-[color:var(--on-sun)]"
                        : "border-line bg-paper-raised text-ink-soft hover:border-line-strong hover:text-ink"
                    )}
                  >
                    <span className="font-mono">{p.number}</span>
                    <span>{p.shortTitle}</span>
                    <span
                      className={cn(
                        "font-mono tabular-nums",
                        isDone && !isActive && "text-[color:var(--right)]"
                      )}
                    >
                      {stat.solved}/{stat.total}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Desktop sticky syllabus rail */}
          <aside
            aria-label="Course syllabus"
            className="hidden lg:sticky lg:top-20 lg:block"
          >
            <div className="max-h-[calc(100vh-6rem)] overflow-y-auto rad-pane-scroll rounded-[var(--radius-panel)] border border-line bg-paper-raised p-3">
              <div className="px-2.5 pt-1 pb-2 text-xs font-medium text-ink-soft">
                {HFT_INTERVIEW_PATTERNS.length} HFT interview patterns
              </div>
              <div className="space-y-3.5">
                {syllabusGroups.map((group) => (
                  <div key={group.title} className="space-y-1">
                    <div className="border-t border-line px-2.5 pt-2.5 pb-1 text-[11px] font-medium text-ink-faint">
                      {group.title}
                    </div>
                    <ol className="space-y-0.5">
                      {group.patterns.map((p) => {
                        const stat = patternMastery.get(p.id) ?? {
                          solved: 0,
                          total: p.drills.length,
                        };
                        const isActive = p.id === activePattern.id;
                        const isDone =
                          stat.solved === stat.total && stat.total > 0;
                        return (
                          <li key={p.id}>
                            <button
                              type="button"
                              aria-current={isActive ? "step" : undefined}
                              onClick={() => handleSelectPattern(p.id, true)}
                              className={cn(
                                "flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer",
                                isActive
                                  ? "bg-sun-wash text-ink"
                                  : "text-ink-soft hover:bg-ink/[0.04] hover:text-ink"
                              )}
                            >
                              <span
                                className={cn(
                                  "mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-semibold",
                                  isActive
                                    ? "bg-sun text-[color:var(--on-sun)]"
                                    : isDone
                                      ? "bg-right-wash text-[color:var(--right)]"
                                      : "border border-line-strong bg-paper text-ink-soft"
                                )}
                              >
                                {isDone && !isActive ? (
                                  <Check className="size-3" aria-hidden />
                                ) : (
                                  p.number
                                )}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span
                                  className={cn(
                                    "block text-[0.84rem] leading-snug",
                                    isActive
                                      ? "font-semibold text-ink"
                                      : "font-medium"
                                  )}
                                >
                                  {p.shortTitle}
                                </span>
                                <span className="mt-0.5 flex items-center justify-between gap-2 font-mono text-[11px] text-ink-faint tabular-nums">
                                  <span>{p.minutes} min</span>
                                  <span
                                    className={cn(
                                      isDone &&
                                        "font-medium text-[color:var(--right)]"
                                    )}
                                  >
                                    {stat.solved}/{stat.total}
                                  </span>
                                </span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                ))}
              </div>
            </div>
          </aside>

          {/* Active Pattern Chapter */}
          <article className="min-w-0 space-y-10">
            {/* Chapter Header */}
            <header className="space-y-4 rounded-[var(--radius-window)] border border-line bg-paper-raised p-6 sm:p-8">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex h-6 items-center rounded-[var(--radius-chip)] bg-sun px-2.5 font-mono font-semibold text-[color:var(--on-sun)]">
                  Pattern {activePattern.number} of{" "}
                  {HFT_INTERVIEW_PATTERNS.length}
                </span>
                <span className="inline-flex h-6 items-center rounded-[var(--radius-chip)] border border-line bg-paper-sunk px-2.5 text-ink-soft">
                  {activePattern.domain}
                </span>
                <span className="inline-flex h-6 items-center gap-1 rounded-[var(--radius-chip)] border border-line bg-paper px-2.5 font-mono text-ink-soft">
                  <Clock className="size-3" aria-hidden />
                  <span>{activePattern.minutes} min read</span>
                </span>
              </div>

              <div className="space-y-2.5">
                <h2 className="font-display text-[clamp(1.75rem,3.6vw,2.45rem)] leading-[1.12] font-[450] tracking-[-0.025em] text-ink text-balance">
                  {activePattern.title}
                </h2>
                <p className="max-w-[66ch] text-[1.05rem] leading-relaxed text-ink-soft">
                  {activePattern.subtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activePattern.clauses.map((clause) => (
                  <a
                    key={clause}
                    href={standardRefToUrl(clause)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-[var(--radius-chip)] border border-line bg-paper px-2 py-0.5 font-mono text-xs text-ink-soft transition-colors hover:border-ink/40 hover:text-ink"
                  >
                    <span>{clause}</span>
                    <ExternalLink className="size-2.5" aria-hidden />
                  </a>
                ))}
              </div>

              <nav
                aria-label="Chapter sections"
                className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-4 text-xs font-medium text-ink-soft"
              >
                <a
                  href="#signals"
                  className="underline decoration-line-strong underline-offset-4 hover:text-ink hover:decoration-ink"
                >
                  Interview signals
                </a>
                <a
                  href="#mental-model"
                  className="underline decoration-line-strong underline-offset-4 hover:text-ink hover:decoration-ink"
                >
                  Hardware model
                </a>
                <a
                  href="#blueprint"
                  className="underline decoration-line-strong underline-offset-4 hover:text-ink hover:decoration-ink"
                >
                  C++23 blueprint
                </a>
                <a
                  href="#cost-profile"
                  className="underline decoration-line-strong underline-offset-4 hover:text-ink hover:decoration-ink"
                >
                  Hot-path cost profile
                </a>
                <a
                  href="#drills"
                  className="underline decoration-line-strong underline-offset-4 hover:text-ink hover:decoration-ink"
                >
                  Tricky drills ({activePattern.drills.length})
                </a>
              </nav>
            </header>

            {/* Section 1: Interview Signals */}
            <section id="signals" className="scroll-mt-28 space-y-4">
              <div className="space-y-1">
                <h3 className="font-display text-2xl font-[450] tracking-[-0.02em] text-ink">
                  How to spot this pattern
                </h3>
                <p className="text-sm text-ink-soft">
                  Recognize the cue in the interviewer&apos;s prompt and the
                  underlying invariant they are testing.
                </p>
              </div>
              <div className="grid gap-3.5 md:grid-cols-3">
                {activePattern.signals.map((signal) => (
                  <div
                    key={signal.cue}
                    className="flex flex-col rounded-[var(--radius-panel)] border border-line bg-paper-raised p-4 sm:p-5"
                  >
                    <p className="text-sm font-medium leading-relaxed text-ink">
                      <InlineCodeText text={signal.cue} />
                    </p>
                    <p className="mt-3 border-t border-line pt-3 text-xs leading-relaxed text-ink-soft">
                      <InlineCodeText text={signal.probe} />
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Section 2: Hardware & Abstract-Machine Mental Model */}
            <section id="mental-model" className="scroll-mt-28 space-y-5">
              <h3 className="font-display text-2xl font-[450] tracking-[-0.02em] text-ink">
                Hardware and abstract-machine model
              </h3>
              <div className="max-w-[70ch] space-y-3.5 text-[1rem] leading-[1.72] text-ink-body">
                {activePattern.mentalModel.map((para, idx) => (
                  <p key={idx}>
                    <InlineCodeText text={para} />
                  </p>
                ))}
              </div>
              <HftHardwareSchematic schematic={activePattern.schematic} />
            </section>

            {/* Section 3: Production C++23 Blueprint */}
            <section id="blueprint" className="scroll-mt-28 space-y-4">
              <div className="space-y-1">
                <h3 className="font-display text-2xl font-[450] tracking-[-0.02em] text-ink">
                  Production C++23 blueprint
                </h3>
                <p className="text-sm text-ink-soft">
                  Reusable template you can sketch cleanly on a whiteboard or
                  open straight in Compiler Explorer.
                </p>
              </div>
              <CppCodeBlock
                code={activePattern.blueprint.code}
                caption={activePattern.blueprint.caption}
              />
              <div className="rounded-[var(--radius-panel)] border border-line bg-paper-sunk/70 p-4 sm:p-5">
                <div className="mb-2.5 text-xs font-semibold text-ink">
                  Key invariants to state aloud in the interview
                </div>
                <ul className="space-y-2 text-sm leading-relaxed text-ink-body list-disc pl-5 marker:text-ink-faint">
                  {activePattern.blueprint.invariants.map((item, idx) => (
                    <li key={idx}>
                      <InlineCodeText text={item} />
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            {/* Section 4: Hot-Path Cost Profile & Deep-Dive Links */}
            <section id="cost-profile" className="scroll-mt-28 space-y-4">
              <h3 className="font-display text-2xl font-[450] tracking-[-0.02em] text-ink">
                Hot-path cost profile
              </h3>
              <div className="overflow-x-auto rounded-[var(--radius-panel)] border border-line bg-paper-raised">
                <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line bg-paper-sunk/60 text-xs font-medium text-ink-soft">
                      <th className="px-4 py-3">Dimension</th>
                      <th className="px-4 py-3">Naive C++</th>
                      <th className="px-4 py-3">HFT Pattern</th>
                      <th className="px-4 py-3">p99.9 Impact</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {activePattern.costProfile.map((row) => (
                      <tr key={row.dimension}>
                        <td className="px-4 py-3 font-medium text-ink">
                          {row.dimension}
                        </td>
                        <td className="px-4 py-3 text-ink-soft">
                          <InlineCodeText text={row.naive} />
                        </td>
                        <td className="px-4 py-3 text-ink">
                          <InlineCodeText text={row.pattern} />
                        </td>
                        <td className="px-4 py-3 text-ink-soft">
                          {row.impact}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 pt-1 text-sm">
                <span className="text-xs font-medium text-ink-faint">
                  Go deeper in Atlas:
                </span>
                {activePattern.studyTopics.map((topic) => (
                  <Link
                    key={topic.slug}
                    href={`/topics/${topic.slug}`}
                    className="inline-flex items-center gap-1 font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
                  >
                    <BookOpen className="size-3.5 text-ink-soft" aria-hidden />
                    <span>{topic.title}</span>
                  </Link>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
                <span className="font-medium text-ink-faint">
                  Offline cppreference:
                </span>
                {activePattern.cpprefLinks.map((ref) => (
                  <Link
                    key={ref.path}
                    href={`/w/cpp/${ref.path}`}
                    className="inline-flex items-center gap-1 font-mono text-ink-soft underline decoration-line-strong underline-offset-3 hover:text-ink hover:decoration-ink"
                  >
                    <span>{ref.label}</span>
                    <ArrowUpRight className="size-3" aria-hidden />
                  </Link>
                ))}
              </div>
            </section>

            {/* Section 5: Graduated Tricky Interview Drills */}
            <section id="drills" className="scroll-mt-28 space-y-4">
              <div className="space-y-1">
                <h3 className="font-display text-2xl font-[450] tracking-[-0.02em] text-ink">
                  Graduated tricky interview drills
                </h3>
                <p className="text-sm text-ink-soft">
                  Ordered from Phone Screen to Onsite Loop to Desk Lead. Every
                  snippet opens in Compiler Explorer, and missed questions drop
                  straight into your{" "}
                  <Link
                    href="/review"
                    className="text-ink underline decoration-line-strong underline-offset-3 hover:decoration-ink"
                  >
                    spaced-review queue
                  </Link>
                  .
                </p>
              </div>
              <QuizModule questions={activePattern.drills} />
            </section>

            {/* Chapter Prev / Next Navigation */}
            <nav
              aria-label="Chapter navigation"
              className="grid gap-4 border-t border-line pt-6 sm:grid-cols-2"
            >
              {prevPattern ? (
                <button
                  type="button"
                  onClick={() => handleSelectPattern(prevPattern.id, true)}
                  className="group flex flex-col items-start rounded-[var(--radius-panel)] border border-line bg-paper-raised p-4 text-left transition-colors hover:border-line-strong hover:bg-paper cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5 text-xs text-ink-faint">
                    <ArrowLeft className="size-3.5" aria-hidden />
                    <span>Previous pattern</span>
                  </span>
                  <span className="mt-1 font-display text-lg font-[450] text-ink">
                    {prevPattern.number}. {prevPattern.shortTitle}
                  </span>
                </button>
              ) : (
                <div />
              )}
              {nextPattern ? (
                <button
                  type="button"
                  onClick={() => handleSelectPattern(nextPattern.id, true)}
                  className="group flex flex-col items-end rounded-[var(--radius-panel)] border border-line bg-paper-raised p-4 text-right transition-colors hover:border-line-strong hover:bg-paper cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5 text-xs text-ink-faint">
                    <span>Next pattern</span>
                    <ArrowRight className="size-3.5" aria-hidden />
                  </span>
                  <span className="mt-1 font-display text-lg font-[450] text-ink">
                    {nextPattern.number}. {nextPattern.shortTitle}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    updateUrlState({ view: "gauntlet" });
                    scrollToWorkspace();
                  }}
                  className="group flex flex-col items-end rounded-[var(--radius-panel)] border border-line bg-sun-wash/60 p-4 text-right transition-colors hover:border-line-strong hover:bg-sun-wash cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5 text-xs text-ink-soft">
                    <span>Course complete</span>
                    <ArrowRight className="size-3.5" aria-hidden />
                  </span>
                  <span className="mt-1 font-display text-lg font-[450] text-ink">
                    Run all {totalDrills} tricky drills
                  </span>
                </button>
              )}
            </nav>
          </article>
        </div>
      ) : null}

      {/* View 2: Spot the Signal Cheatsheet */}
      {activeView === "signals" ? (
        <section aria-label="Spot the signal diagnostic matrix" className="space-y-5">
          <div className="flex flex-col gap-3 rounded-[var(--radius-panel)] border border-line bg-paper-raised p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div>
              <h2 className="font-display text-2xl font-[450] tracking-[-0.02em] text-ink">
                Rapid pattern recognition
              </h2>
              <p className="mt-1 text-sm text-ink-soft">
                Match an interview prompt or latency symptom to its underlying
                pattern, then click any row to open that chapter.
              </p>
            </div>
            <div className="relative w-full sm:w-80">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 size-3.5 -translate-y-1/2 text-ink-faint"
                aria-hidden
              />
              <Input
                value={signalQuery}
                onChange={(e) => setSignalQuery(e.target.value)}
                aria-label="Filter interview signals"
                placeholder="Search relaxed, ABA, SSO, noexcept…"
                className="h-9 rounded-full border-line-strong bg-paper pl-9 text-sm text-ink placeholder:text-ink-faint"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-[var(--radius-panel)] border border-line bg-paper-raised">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-paper-sunk/60 text-xs font-medium text-ink-soft">
                  <th className="px-4 py-3">Interview prompt cue</th>
                  <th className="px-4 py-3">Failure symptom</th>
                  <th className="px-4 py-3">Pattern</th>
                  <th className="px-4 py-3">First rule to invoke</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredSignals.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => handleSelectPattern(row.patternId, true)}
                    className="group cursor-pointer transition-colors hover:bg-sun-wash/35"
                  >
                    <td className="px-4 py-3.5 font-medium text-ink">
                      <InlineCodeText text={row.promptCue} />
                    </td>
                    <td className="px-4 py-3.5 text-ink-soft">
                      {row.symptom}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectPattern(row.patternId, true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-[var(--radius-chip)] bg-sun-wash px-2.5 py-1 text-xs font-medium text-ink transition-colors group-hover:bg-sun group-hover:text-[color:var(--on-sun)] cursor-pointer"
                      >
                        <span className="font-mono">{row.patternNumber}.</span>
                        <span>{row.patternShortTitle}</span>
                      </button>
                    </td>
                    <td className="px-4 py-3.5 text-xs leading-relaxed text-ink-body">
                      <InlineCodeText text={row.quickRule} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredSignals.length === 0 ? (
              <div className="p-8 text-center text-sm text-ink-soft">
                No signals match &ldquo;{signalQuery}&rdquo;.
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* View 3: All Tricky Drills Gauntlet */}
      {activeView === "gauntlet" ? (
        <section aria-label="All tricky HFT interview drills" className="space-y-6">
          <div className="space-y-4 rounded-[var(--radius-panel)] border border-line bg-paper-raised p-4 sm:p-5">
            {mockIds ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-sun-wash px-4 py-3 text-sm text-ink">
                <p className="font-medium">
                  Mock HFT loop active: 5 drills sampled across 5 distinct
                  patterns.
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={handleStartMockLoop}
                    className="cursor-pointer bg-paper"
                  >
                    <Shuffle className="size-3" aria-hidden />
                    <span>Resample</span>
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    onClick={() => setMockIds(null)}
                    className="cursor-pointer"
                  >
                    Exit mock loop
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-xs font-medium text-ink-faint">
                    Stage:
                  </span>
                  {(
                    [
                      "all",
                      "Phone Screen",
                      "Onsite Loop",
                      "Desk Lead",
                    ] as const
                  ).map((stage) => {
                    const active = stageFilter === stage;
                    return (
                      <button
                        key={stage}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setStageFilter(stage)}
                        className={cn(
                          "inline-flex h-8 items-center rounded-full px-3 text-xs transition-colors cursor-pointer",
                          active
                            ? "bg-sun font-medium text-[color:var(--on-sun)]"
                            : "border border-line bg-paper text-ink-soft hover:border-line-strong hover:text-ink"
                        )}
                      >
                        {stage === "all" ? "All stages" : stage}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-xs font-medium text-ink-faint">
                    Pattern:
                  </span>
                  <button
                    type="button"
                    aria-pressed={gauntletPattern === "all"}
                    onClick={() => setGauntletPattern("all")}
                    className={cn(
                      "inline-flex h-7 items-center rounded-full px-3 text-xs transition-colors cursor-pointer",
                      gauntletPattern === "all"
                        ? "bg-ink font-medium text-paper"
                        : "border border-line bg-paper text-ink-soft hover:border-line-strong hover:text-ink"
                    )}
                  >
                    All patterns
                  </button>
                  {HFT_INTERVIEW_PATTERNS.map((p) => {
                    const active = gauntletPattern === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setGauntletPattern(p.id)}
                        className={cn(
                          "inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs transition-colors cursor-pointer",
                          active
                            ? "bg-ink font-medium text-paper"
                            : "border border-line bg-paper text-ink-soft hover:border-line-strong hover:text-ink"
                        )}
                      >
                        <span className="font-mono text-[11px]">{p.number}.</span>
                        <span>{p.shortTitle}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: "all", label: "All" },
                        { id: "unanswered", label: "Unanswered" },
                        { id: "missed", label: "Missed" },
                        { id: "saved", label: "Saved" },
                      ] as const
                    ).map((pf) => {
                      const active = progressFilter === pf.id;
                      return (
                        <button
                          key={pf.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setProgressFilter(pf.id)}
                          className={cn(
                            "inline-flex h-7 items-center rounded-full px-3 text-xs transition-colors cursor-pointer",
                            active
                              ? "bg-sun-wash font-medium text-ink ring-1 ring-ink/15"
                              : "border border-line bg-paper text-ink-soft hover:border-line-strong hover:text-ink"
                          )}
                        >
                          {pf.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-3 text-xs text-ink-soft tabular-nums">
                    <span>
                      Showing {filteredDrills.length} of {totalDrills} drills
                    </span>
                    {hasGauntletFilters ? (
                      <button
                        type="button"
                        onClick={handleResetGauntlet}
                        className="inline-flex items-center gap-1 text-ink underline decoration-line-strong underline-offset-3 hover:decoration-ink cursor-pointer"
                      >
                        <RotateCcw className="size-3" aria-hidden />
                        <span>Reset</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="mx-auto max-w-4xl">
            <QuizModule questions={filteredDrills} showTopicLink />
          </div>
        </section>
      ) : null}
    </div>
  );
}
