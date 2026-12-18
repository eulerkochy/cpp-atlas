"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Sparkles,
  Users,
} from "lucide-react";
import {
  useStudyWorkbench,
  type PageTakeaway,
} from "@/components/StudyWorkbenchContext";
import {
  CAST_BY_ID,
  CPP_CAST,
  resolveCastStoryboard,
  type BeatMood,
  type CastStoryboard,
} from "@/data/cpp-cast";
import { cn } from "@/lib/utils";

const MOOD_CLASS: Record<BeatMood, string> = {
  explain: "animate-cast-talk",
  aha: "animate-cast-aha",
  warn: "animate-cast-warn",
  cheer: "animate-cast-cheer",
};

const MOOD_BADGE: Record<BeatMood, string> = {
  explain: "bg-sun-wash text-ink",
  aha: "bg-right-wash text-[color:var(--right)]",
  warn: "bg-wrong-wash text-wrong",
  cheer: "bg-sun text-ink",
};

function CppCastStageInner({
  storyboard,
  variant = "inline",
  topicTitle,
}: {
  storyboard: CastStoryboard;
  variant: "inline" | "footer";
  topicTitle?: string;
}) {
  const { openAi } = useStudyWorkbench();
  const [activeIndex, setActiveIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [showAllCast, setShowAllCast] = useState(false);

  const beats = storyboard.beats;
  const safeIndex = beats.length > 0 ? activeIndex % beats.length : 0;
  const currentBeat = beats[safeIndex];

  useEffect(() => {
    if (!playing || hovered || beats.length <= 1) return;
    const timer = window.setInterval(() => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
      }
      setActiveIndex((idx) => (idx + 1) % beats.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [playing, hovered, beats.length]);

  if (!currentBeat) return null;

  const speaker = CAST_BY_ID[currentBeat.speakerId];
  const speakerIdx = Math.max(
    0,
    storyboard.castIds.indexOf(currentBeat.speakerId)
  );
  const pointerPercent =
    storyboard.castIds.length > 1
      ? ((speakerIdx + 0.5) / storyboard.castIds.length) * 100
      : 50;

  const jumpToCastMember = (castId: (typeof storyboard.castIds)[number]) => {
    const idx = beats.findIndex((b) => b.speakerId === castId);
    if (idx >= 0) {
      setActiveIndex(idx);
    }
  };

  return (
    <section
      aria-label={storyboard.heading}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn(
        "rounded-[var(--radius-panel)] border border-line bg-paper-raised overflow-hidden",
        variant === "inline" ? "max-w-[var(--measure)]" : "w-full"
      )}
    >
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-paper-sunk/60 px-4 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex size-2 rounded-full bg-sun-deep shrink-0" />
          <span className="truncate text-xs font-semibold tracking-[-0.01em] text-ink">
            {storyboard.heading}
          </span>
        </div>
        <span className="font-mono text-[11px] text-ink-faint tabular-nums">
          {safeIndex + 1} / {beats.length}
        </span>
      </div>

      {/* Speech bubble + miniature stage */}
      <div className="space-y-3 p-4 sm:px-5 sm:py-4">
        {/* Speech Bubble */}
        <div
          key={`${currentBeat.speakerId}-${safeIndex}`}
          className="relative rounded-2xl border border-line-strong bg-paper px-4 py-3 shadow-xs animate-in fade-in slide-in-from-bottom-1 duration-200"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-ink">
                {speaker.name}
              </span>
              <span className="text-[11px] text-ink-faint">
                {speaker.role}
              </span>
            </div>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 font-mono text-[10px] font-medium",
                MOOD_BADGE[currentBeat.mood]
              )}
            >
              {currentBeat.cue}
            </span>
          </div>

          <p className="text-[0.9rem] leading-relaxed text-ink-body">
            {currentBeat.speech}
          </p>

          {currentBeat.codePill ? (
            <div className="mt-2 overflow-x-auto">
              <code className="inline-block rounded-lg border border-line bg-paper-sunk px-2.5 py-1 font-mono text-[11.5px] text-ink">
                {currentBeat.codePill}
              </code>
            </div>
          ) : null}

          {/* Dynamic pointer notch aimed toward active speaker */}
          <span
            aria-hidden
            style={{ left: `${pointerPercent}%` }}
            className="hidden sm:block absolute -bottom-1.5 size-3 -translate-x-1/2 rotate-45 border-r border-b border-line-strong bg-paper"
          />
        </div>

        {/* Warm sketchbook stage floor so ink stick-figures are crisp in light & dark mode */}
        <div className="rounded-2xl border border-line bg-[#fbfaf6] dark:bg-[#f4f0e4] px-3 pt-3 pb-2.5 text-[#111111]">
          <div
            className="grid gap-2 items-end"
            style={{
              gridTemplateColumns: `repeat(${storyboard.castIds.length}, minmax(0, 1fr))`,
            }}
          >
            {storyboard.castIds.map((id) => {
              const member = CAST_BY_ID[id];
              const isSpeaking = id === currentBeat.speakerId;
              const beatIdx = beats.findIndex((b) => b.speakerId === id);

              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    if (beatIdx >= 0) jumpToCastMember(id);
                  }}
                  aria-pressed={isSpeaking}
                  title={`${member.name} — ${member.role}`}
                  className={cn(
                    "group relative flex flex-col items-center gap-1 rounded-xl px-1.5 py-1.5 transition-all duration-200",
                    beatIdx >= 0 ? "cursor-pointer" : "cursor-default",
                    isSpeaking
                      ? "bg-[#ffc93a]/30 ring-1 ring-[#f0a800]/50"
                      : "opacity-75 hover:opacity-100 hover:bg-black/[0.04]"
                  )}
                >
                  <div
                    className={cn(
                      "relative size-14 sm:size-16 transition-transform duration-200",
                      isSpeaking
                        ? MOOD_CLASS[currentBeat.mood]
                        : "animate-cast-idle"
                    )}
                  >
                    <Image
                      src={member.image}
                      alt={member.name}
                      width={128}
                      height={128}
                      className="size-full object-contain select-none"
                    />
                  </div>
                  <span
                    className={cn(
                      "max-w-full truncate text-[11px] leading-tight",
                      isSpeaking
                        ? "font-semibold text-[#000000]"
                        : "font-medium text-[#000000]/65"
                    )}
                  >
                    {member.name}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-1 h-px w-full bg-black/10" aria-hidden />
        </div>
      </div>

      {/* Controls & Expandable All-20 Gallery */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-paper-sunk/40 px-4 py-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? "Pause animation" : "Play animation"}
            className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full border border-line bg-paper-raised text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
          >
            {playing ? (
              <Pause className="size-3" aria-hidden />
            ) : (
              <Play className="size-3" aria-hidden />
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              setActiveIndex((idx) => (idx - 1 + beats.length) % beats.length)
            }
            aria-label="Previous explanation step"
            className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full border border-line bg-paper-raised text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
          >
            <ChevronLeft className="size-3.5" aria-hidden />
          </button>

          <button
            type="button"
            onClick={() => setActiveIndex((idx) => (idx + 1) % beats.length)}
            aria-label="Next explanation step"
            className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full border border-line bg-paper-raised text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
          >
            <ChevronRight className="size-3.5" aria-hidden />
          </button>

          <div className="ml-1 flex items-center gap-1">
            {beats.map((b, i) => (
              <button
                key={`${b.speakerId}-${i}`}
                type="button"
                onClick={() => setActiveIndex(i)}
                aria-label={`Step ${i + 1}: ${CAST_BY_ID[b.speakerId].name}`}
                className={cn(
                  "h-1.5 cursor-pointer rounded-full transition-all",
                  i === safeIndex
                    ? "w-4 bg-sun-deep"
                    : "w-1.5 bg-line-strong hover:bg-ink-soft"
                )}
              />
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              openAi(
                undefined,
                `Explain "${currentBeat.cue}" from ${topicTitle ?? storyboard.heading} in more depth: ${currentBeat.speech}`,
                { autoSend: true }
              )
            }
            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-line-strong bg-paper-raised px-2.5 text-[11px] font-medium text-ink transition-colors hover:bg-sun-wash/60"
          >
            <Sparkles className="size-3 text-sun-deep" aria-hidden />
            <span>Ask AI</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAllCast((v) => !v)}
            aria-expanded={showAllCast}
            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-line bg-paper-raised px-2.5 text-[11px] font-medium text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
          >
            <Users className="size-3" aria-hidden />
            <span>All 20 guides</span>
            <ChevronDown
              className={cn(
                "size-3 transition-transform duration-150",
                showAllCast && "rotate-180"
              )}
              aria-hidden
            />
          </button>
        </div>
      </div>

      {showAllCast ? (
        <div className="border-t border-line bg-[#fbfaf6] dark:bg-[#f4f0e4] p-4 text-[#111111]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#000000]">
              The 20 Miniature C++ Atlas Guides
            </p>
            <span className="text-[11px] text-[#000000]/60">
              Illustrated with Nano Banana
            </span>
          </div>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5 md:grid-cols-10">
            {CPP_CAST.map((member) => {
              const onStage = storyboard.castIds.includes(member.id);
              return (
                <div
                  key={member.id}
                  title={`${member.name} · ${member.role} — "${member.motto}"`}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-xl p-1.5 text-center transition-colors",
                    onStage
                      ? "bg-[#ffc93a]/30 ring-1 ring-[#f0a800]/50"
                      : "bg-black/[0.025]"
                  )}
                >
                  <div className="size-11 animate-cast-idle">
                    <Image
                      src={member.image}
                      alt={member.name}
                      width={96}
                      height={96}
                      className="size-full object-contain"
                    />
                  </div>
                  <span className="w-full truncate text-[10px] font-semibold leading-tight text-[#000000]">
                    {member.name}
                  </span>
                  <span className="w-full truncate text-[9px] leading-tight text-[#000000]/60">
                    {member.role.split("&")[0].trim()}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </section>
  );
}

export function CppCastStage({
  variant = "inline",
  topicSlug,
  trackId,
  title,
  summary,
  clauses,
  takeaways,
}: {
  variant?: "inline" | "footer";
  topicSlug?: string;
  trackId?: string;
  title?: string;
  summary?: string;
  clauses?: string[];
  takeaways?: PageTakeaway[];
}) {
  const pathname = usePathname() || "/";
  const { pageContext } = useStudyWorkbench();

  const storyboard = useMemo(
    () =>
      resolveCastStoryboard({
        pathname,
        pageContext,
        topicSlug,
        trackId,
        title,
        summary,
        clauses,
        takeaways,
      }),
    [pathname, pageContext, topicSlug, trackId, title, summary, clauses, takeaways]
  );

  return (
    <CppCastStageInner
      key={`${pathname}:${topicSlug ?? ""}`}
      storyboard={storyboard}
      variant={variant}
      topicTitle={title ?? pageContext?.aiContext.title}
    />
  );
}

/**
 * Renders the contextual animated C++ legend cast on every non-topic page
 * (topic pages already embed CppCastStage inline at the top of the article).
 */
export function GlobalCppCastStage() {
  const pathname = usePathname() || "/";
  if (
    pathname === "/" ||
    pathname === "/scroll" ||
    pathname.startsWith("/scroll/") ||
    (pathname.startsWith("/topics/") && pathname !== "/topics")
  ) {
    return null;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <CppCastStage variant="footer" />
    </div>
  );
}
