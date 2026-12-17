"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  Maximize2,
  Minimize2,
  RotateCcw,
  Square,
  X,
} from "lucide-react";
import { AiMarkdown } from "@/components/AiMarkdown";
import { GeminiKeyBanner } from "@/components/GeminiKeyBanner";
import { useProgress } from "@/components/ProgressProvider";
import { SocratesAvatar } from "@/components/SocratesAvatar";
import {
  openSocraticTutor,
  SOCRATIC_OPEN_EVENT,
  useSocraticTutor,
  type SocraticTopicDescriptor,
} from "@/components/SocraticTutorContext";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  buildAiHeaders,
  copyTextWithGesture,
  fetchAiStatus,
  prefetchMarkdown,
  useSessionGeminiKey,
} from "@/lib/ai-client";
import {
  LEVEL_NAMES,
  MAX_ANSWER_CHARS,
  MAX_LEVEL,
  reconcileSession,
  sanitizeSession,
  skillsAtTarget,
  TARGET_LEVEL,
  type LevelChange,
  type MessageVerdict,
  type SkillRef,
  type SocraticPhase,
  type SocraticSession,
} from "@/lib/socratic";
import {
  buildCopyableTutorPrompt,
  type SocraticAction,
} from "@/lib/socratic-prompt";
import { cn } from "@/lib/utils";

const PHASE_TEXT: Record<SocraticPhase, string> = {
  diagnostic: "Finding your starting point",
  teaching: "Learning",
  final: "Final assessment",
  done: "Finished",
};

const PHASE_BADGE: Record<SocraticPhase, string> = {
  diagnostic: "Diagnostic",
  teaching: "In progress",
  final: "Final check",
  done: "Mastered",
};

const VERDICT_META: Record<
  MessageVerdict,
  { label: string; className: string }
> = {
  correct: {
    label: "Correct",
    className:
      "border-[color:var(--right)]/30 bg-right-wash text-[color:var(--right)]",
  },
  partial: {
    label: "Partially right",
    className: "border-sun/60 bg-sun-wash text-ink",
  },
  incorrect: {
    label: "Not yet",
    className: "border-[color:var(--wrong)]/30 bg-wrong-wash text-wrong",
  },
  explained: {
    label: "Explained",
    className: "border-line-strong bg-paper-sunk text-ink-soft",
  },
  clarify: {
    label: "Clarification",
    className: "border-line bg-paper-sunk text-ink-soft",
  },
  diagnostic: {
    label: "Diagnostic",
    className: "border-line bg-paper-sunk text-ink-faint",
  },
};

function SkillPanel({
  session,
  change,
}: {
  session: SocraticSession;
  change: LevelChange | null;
}) {
  return (
    <ul className="space-y-1.5 pt-2" aria-label="Skill levels">
      {session.skills.map((skill) => {
        const level = skill.level ?? 0;
        // During the assessment the next question should not announce its skill.
        const current =
          session.phase === "teaching" && session.focusId === skill.id;
        const moved = change?.skillId === skill.id ? change : null;
        return (
          <li
            key={skill.id}
            className="flex items-center gap-x-3 text-xs"
            aria-current={current ? "step" : undefined}
          >
            <span
              className={cn(
                "min-w-0 flex-1 truncate",
                current ? "font-medium text-ink" : "text-ink-soft"
              )}
              title={skill.label}
            >
              {skill.label}
            </span>
            <span className="hidden shrink-0 gap-0.5 sm:flex" aria-hidden>
              {Array.from({ length: MAX_LEVEL }, (_, i) => (
                <span
                  key={i}
                  className={cn(
                    "h-1.5 w-3.5 rounded-full",
                    i >= level
                      ? "bg-ink/10"
                      : level >= TARGET_LEVEL
                        ? "bg-[color:var(--right)]"
                        : "bg-sun-deep"
                  )}
                />
              ))}
            </span>
            <span
              className={cn(
                "w-28 shrink-0 text-end",
                moved && moved.from !== null && moved.to < moved.from
                  ? "text-wrong"
                  : moved
                    ? "font-medium text-ink"
                    : "text-ink-faint"
              )}
            >
              {skill.level === null ? "Not checked" : LEVEL_NAMES[level]}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const OPTIMISTIC_BUTTON_TEXT: Partial<Record<SocraticAction, string>> = {
  tell: "Just tell me.",
  skip: "I don't know.",
  easier: "Easier, please.",
  harder: "Harder, please.",
};

interface SendingState {
  text: string;
  action: SocraticAction;
  startedAt: number;
  stage: "grading" | "crafting";
  skillLabel?: string | null;
  earlyVerdict?: MessageVerdict | null;
  earlyChange?: LevelChange | null;
  explain?: boolean;
  finished?: boolean;
}

function VerdictPills({
  verdict,
  levelChange,
  animated = false,
}: {
  verdict?: MessageVerdict | null;
  levelChange?: LevelChange | null;
  animated?: boolean;
}) {
  if (!verdict && !levelChange) return null;
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-1.5",
        animated && "animate-in fade-in slide-in-from-bottom-1 duration-200"
      )}
    >
      {verdict ? (
        <span
          className={cn(
            "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
            VERDICT_META[verdict].className
          )}
        >
          {VERDICT_META[verdict].label}
        </span>
      ) : null}
      {levelChange ? (
        <span className="inline-flex items-center rounded-full border border-line bg-paper-raised px-2 py-0.5 font-mono text-[11px] text-ink-soft">
          {levelChange.label}:{" "}
          {levelChange.from === null ? "New" : `Lv ${levelChange.from}`} → Lv{" "}
          {levelChange.to}
        </span>
      ) : null}
    </div>
  );
}

function thinkingHeadAndPhrases(
  sending: SendingState,
  topicTitle: string,
  skillCount: number
): { headline: string; phrases: string[] } {
  if (sending.action === "start") {
    return {
      headline: "Opening diagnostic",
      phrases: [
        `Mapping the ${skillCount} skills in ${topicTitle}…`,
        "Choosing an opening diagnostic question…",
        "Setting up your baseline check…",
      ],
    };
  }
  if (sending.stage === "grading") {
    return {
      headline: "Examining your answer",
      phrases: [
        "Weighing your reasoning against the article…",
        "Checking edge cases and lifetime guarantees…",
        "Separating exact C++ semantics from hand-waving…",
        "Verifying whether the claim holds independently…",
      ],
    };
  }
  if (sending.explain || sending.action === "tell") {
    return {
      headline: "Writing explanation",
      phrases: [
        "Tracing the exact mechanism step by step…",
        "Preparing a concise explanation and check…",
      ],
    };
  }
  if (sending.finished) {
    return {
      headline: "Wrapping up mastery",
      phrases: [
        "Reviewing your skill map for final mastery…",
        "Composing your mastery wrap-up…",
      ],
    };
  }
  if (sending.action === "easier" || sending.action === "harder") {
    return {
      headline: "Adjusting difficulty",
      phrases: [
        sending.action === "easier"
          ? "Stepping back to a narrower concrete case…"
          : "Raising the bar with a subtler edge case…",
        "Adjusting question scope on your skill map…",
      ],
    };
  }
  if (sending.action === "skip") {
    return {
      headline: "Moving to next skill",
      phrases: [
        "Recording your baseline for this skill…",
        "Picking the next diagnostic probe…",
      ],
    };
  }
  return {
    headline: "Framing follow-up",
    phrases: [
      "Choosing the sharpest follow-up question…",
      "Probing one notch deeper without giving it away…",
      "Drafting a concrete C++ case to test this…",
    ],
  };
}

function thinkingSteps(sending: SendingState, skillCount: number, elapsedMs: number) {
  if (sending.action === "answer") {
    return [
      {
        label: "Blind grading",
        state: sending.stage === "grading" ? ("active" as const) : ("done" as const),
      },
      {
        label: sending.finished
          ? "Final summary"
          : sending.explain
            ? "Writing explanation"
            : "Framing question",
        state: sending.stage === "crafting" ? ("active" as const) : ("pending" as const),
      },
    ];
  }
  if (sending.action === "start") {
    const stepOneDone = elapsedMs >= 1600;
    return [
      {
        label: `Mapping ${skillCount} skills`,
        state: stepOneDone ? ("done" as const) : ("active" as const),
      },
      {
        label: "First diagnostic",
        state: stepOneDone ? ("active" as const) : ("pending" as const),
      },
    ];
  }
  return [
    { label: "Recorded", state: "done" as const },
    {
      label:
        sending.action === "tell" || sending.explain
          ? "Writing explanation"
          : "Next question",
      state: "active" as const,
    },
  ];
}

function SocratesThinkingCard({
  sending,
  topicTitle,
  skillCount,
  onStop,
}: {
  sending: SendingState;
  topicTitle: string;
  skillCount: number;
  onStop: () => void;
}) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - sending.startedAt);
    }, 100);
    return () => window.clearInterval(id);
  }, [sending.startedAt]);

  const { headline, phrases } = thinkingHeadAndPhrases(
    sending,
    topicTitle,
    skillCount
  );
  const phraseIndex = Math.floor(elapsedMs / 2400) % phrases.length;
  const steps = thinkingSteps(sending, skillCount, elapsedMs);
  const isVerifiedRight = sending.earlyVerdict === "correct";

  return (
    <div
      role="status"
      aria-live="polite"
      className="relative overflow-hidden rounded-2xl border border-line bg-paper-raised shadow-[0_1px_2px_rgb(0_0_0/0.03)]"
    >
      <div className="h-0.5 w-full overflow-hidden bg-paper-sunk" aria-hidden>
        <div
          className={cn(
            "animate-socrates-sheen h-full w-1/2 bg-gradient-to-r from-transparent to-transparent",
            isVerifiedRight ? "via-[color:var(--right)]" : "via-sun-deep"
          )}
        />
      </div>

      <div className="space-y-3 px-4 py-3.5">
        <div className="flex items-start gap-3">
          <div className="relative flex size-10 shrink-0 items-center justify-center">
            <span
              className={cn(
                "absolute inset-0 rounded-full",
                isVerifiedRight
                  ? "bg-right-wash/80"
                  : "bg-sun/15 dark:bg-sun/10"
              )}
              aria-hidden
            />
            <svg
              viewBox="0 0 40 40"
              className="animate-socrates-orbit pointer-events-none absolute inset-0 size-full"
              aria-hidden
            >
              <circle
                cx="20"
                cy="20"
                r="18"
                fill="none"
                stroke={isVerifiedRight ? "var(--right)" : "var(--sun-deep)"}
                strokeWidth="2"
                strokeLinecap="round"
                strokeDasharray="34 79"
              />
            </svg>
            <SocratesAvatar size="md" decorative />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[13px] font-medium text-ink">
                {headline}
              </span>
              <div className="flex shrink-0 items-center gap-2">
                <span className="font-mono text-[11px] text-ink-faint tabular-nums">
                  {(elapsedMs / 1000).toFixed(1)}s
                </span>
                <button
                  type="button"
                  onClick={onStop}
                  className="cursor-pointer rounded-full border border-line bg-paper-sunk px-2 py-0.5 text-[10px] font-medium text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
                >
                  Stop
                </button>
              </div>
            </div>
            <p
              key={`${sending.stage}-${phraseIndex}`}
              className="animate-in fade-in text-xs leading-relaxed text-ink-soft duration-300"
            >
              {phrases[phraseIndex]}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {steps.map((step) => (
            <span
              key={step.label}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] transition-colors",
                step.state === "done"
                  ? "border-[color:var(--right)]/30 bg-right-wash/70 text-[color:var(--right)]"
                  : step.state === "active"
                    ? "border-sun/60 bg-sun-wash font-medium text-ink"
                    : "border-line bg-paper-sunk text-ink-faint"
              )}
            >
              {step.state === "done" ? (
                <Check className="size-3" aria-hidden />
              ) : (
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    step.state === "active"
                      ? "animate-pulse bg-sun-deep motion-reduce:animate-none"
                      : "bg-ink/20"
                  )}
                  aria-hidden
                />
              )}
              <span>{step.label}</span>
            </span>
          ))}
        </div>

        {sending.earlyVerdict || sending.earlyChange ? (
          <div className="pt-0.5">
            <VerdictPills
              verdict={sending.earlyVerdict}
              levelChange={sending.earlyChange}
              animated
            />
          </div>
        ) : null}

        <div
          className="space-y-2 rounded-xl border border-line/70 bg-paper-sunk/60 px-3 py-2.5"
          aria-hidden
        >
          <div className="h-2 w-[88%] animate-pulse rounded-full bg-ink/[0.08] motion-reduce:animate-none" />
          <div className="h-2 w-[72%] animate-pulse rounded-full bg-ink/[0.07] motion-reduce:animate-none" />
          <div className="h-2 w-[46%] animate-pulse rounded-full bg-ink/[0.06] motion-reduce:animate-none" />
        </div>
      </div>
    </div>
  );
}

export {
  openSocraticTutor,
  SOCRATIC_OPEN_EVENT,
  type SocraticTopicDescriptor,
};

/** Compact pill button paired with PageAiHeaderBar in the topic header. */
export function SocraticHeaderButton() {
  return (
    <button
      type="button"
      onClick={() => openSocraticTutor()}
      className="group inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-paper-raised pr-3 pl-1 text-xs font-medium text-ink transition-colors hover:border-ink/40 hover:bg-sun-wash/70"
    >
      <SocratesAvatar size="xs" decorative />
      <span>Socratic Tutor</span>
    </button>
  );
}

async function buildFallbackTutorPrompt(
  promptEndpoint: string,
  title: string,
  skills: SkillRef[]
): Promise<string> {
  const article = await prefetchMarkdown(promptEndpoint);
  if (!article) throw new Error("Could not load the article.");
  return buildCopyableTutorPrompt(title, skills, article);
}

export const JANE_STREET_SKILL_URL =
  "https://github.com/janestreet/agent_skills/tree/master/socratic-tutor";

export function JaneStreetAttribution({ className }: { className?: string }) {
  return (
    <p className={cn("text-[11px] leading-relaxed text-ink-faint", className)}>
      Method adapted from{" "}
      <a
        href={JANE_STREET_SKILL_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="underline decoration-line-strong underline-offset-2 transition-colors hover:text-ink"
      >
        Jane Street&rsquo;s socratic-tutor skill
      </a>{" "}
      (MIT).
    </p>
  );
}

/** Interactive popover body for a single topic, rendered inside GlobalSocraticTutor. */
export function SocraticTutorDrawerBody({
  slug,
  title,
  skills,
  open,
  onClose,
  onSwitchTopic,
  expanded = false,
  onToggleExpand,
}: {
  slug: string;
  title: string;
  skills: SkillRef[];
  open: boolean;
  onClose: () => void;
  onSwitchTopic?: () => void;
  expanded?: boolean;
  onToggleExpand?: () => void;
}) {
  const {
    hydrated,
    tutorSessions,
    saveTutorSession,
    completedTopics,
    markTopicCompleted,
  } = useProgress();
  const session = useMemo(
    () =>
      hydrated && tutorSessions[slug]
        ? reconcileSession(tutorSessions[slug], skills)
        : null,
    [hydrated, tutorSessions, slug, skills]
  );
  const { key, persistence, setKey, clearKey } = useSessionGeminiKey();

  const [skillsOpen, setSkillsOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [draft, setDraft] = useState("");
  /** What the reader just sent and live turn progress while waiting. */
  const [sending, setSending] = useState<SendingState | null>(null);
  const [change, setChange] = useState<LevelChange | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // The sheet mounts its content after `open` changes, so a resumed session is scrolled
  // to the current question here; the effect below handles new messages.
  const attachBottom = useCallback((el: HTMLDivElement | null) => {
    bottomRef.current = el;
    el?.scrollIntoView({ block: "end" });
  }, []);

  const ready = configured === true || Boolean(key.trim());
  const busy = sending !== null;
  const messageCount = session?.messages.length ?? 0;
  const promptEndpoint = `/api/notebook/topic/${slug}?answers=0`;
  const topicCompleted = hydrated && completedTopics.includes(slug);
  const hasEarlyVerdict = Boolean(sending?.earlyVerdict);
  const sendingStage = sending?.stage ?? null;

  useEffect(() => {
    if (!open || configured !== null) return;
    let cancelled = false;
    fetchAiStatus()
      .then((s) => !cancelled && setConfigured(s.configured))
      .catch(() => !cancelled && setConfigured(false));
    return () => {
      cancelled = true;
    };
  }, [open, configured]);

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ block: "end" });
  }, [open, messageCount, busy, sendingStage, hasEarlyVerdict, error]);

  useEffect(() => {
    if (!open) abortRef.current?.abort();
  }, [open]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const send = async (action: SocraticAction, message = "") => {
    if (busy) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setError(null);
    setConfirmReset(false);
    setSending({
      text: message,
      action,
      startedAt: Date.now(),
      stage: action === "answer" ? "grading" : "crafting",
    });
    try {
      const res = await fetch("/api/ai/socratic", {
        method: "POST",
        headers: {
          ...buildAiHeaders(key),
          Accept: "text/event-stream, application/json",
        },
        body: JSON.stringify({ slug, action, message, session }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
          code?: string;
        } | null;
        if (data?.code === "MISSING_API_KEY") setConfigured(false);
        throw new Error(data?.error || `Request failed (${res.status}).`);
      }

      let data: {
        session?: unknown;
        change?: LevelChange | null;
      } | null = null;

      if (
        res.headers.get("content-type")?.includes("text/event-stream") &&
        res.body
      ) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        const handleBlock = (block: string) => {
          const lines = block.split("\n");
          let eventName = "message";
          const dataLines: string[] = [];

          for (const line of lines) {
            if (line.startsWith("event:")) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith("data:")) {
              dataLines.push(line.slice(5).trim());
            }
          }
          if (dataLines.length === 0) return;

          let parsed: Record<string, unknown>;
          try {
            parsed = JSON.parse(dataLines.join("\n")) as Record<string, unknown>;
          } catch {
            return;
          }

          if (eventName === "stage") {
            setSending((prev) =>
              prev
                ? {
                    ...prev,
                    stage: parsed.stage === "grading" ? "grading" : "crafting",
                    skillLabel:
                      typeof parsed.skillLabel === "string"
                        ? parsed.skillLabel
                        : prev.skillLabel,
                    explain:
                      typeof parsed.explain === "boolean"
                        ? parsed.explain
                        : prev.explain,
                    finished:
                      typeof parsed.finished === "boolean"
                        ? parsed.finished
                        : prev.finished,
                  }
                : prev
            );
          } else if (eventName === "graded") {
            const earlyChange =
              (parsed.change as LevelChange | null | undefined) ?? null;
            setSending((prev) =>
              prev
                ? {
                    ...prev,
                    earlyVerdict:
                      (parsed.verdict as MessageVerdict | null | undefined) ??
                      null,
                    earlyChange,
                    explain:
                      typeof parsed.explain === "boolean"
                        ? parsed.explain
                        : prev.explain,
                    finished:
                      typeof parsed.finished === "boolean"
                        ? parsed.finished
                        : prev.finished,
                  }
                : prev
            );
            if (earlyChange !== null) {
              setChange(earlyChange);
            }
          } else if (eventName === "done") {
            data = parsed as {
              session?: unknown;
              change?: LevelChange | null;
            };
          } else if (eventName === "error") {
            throw new Error(
              typeof parsed.error === "string"
                ? parsed.error
                : "Could not reach the tutor."
            );
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
          let sep = buffer.indexOf("\n\n");
          while (sep !== -1) {
            const block = buffer.slice(0, sep);
            buffer = buffer.slice(sep + 2);
            if (block.trim()) handleBlock(block);
            sep = buffer.indexOf("\n\n");
          }
        }
        if (buffer.trim()) handleBlock(buffer);
      } else {
        data = (await res.json().catch(() => null)) as {
          session?: unknown;
          change?: LevelChange | null;
        } | null;
      }

      const next = sanitizeSession(data?.session);
      if (!next) throw new Error("The tutor's reply could not be read. Try again.");
      saveTutorSession(slug, next);
      setChange(data?.change ?? null);
    } catch (err) {
      // Nothing was recorded, so give the reader their answer back to resend.
      if (message) setDraft((d) => d || message);
      if ((err as Error).name !== "AbortError") {
        setError((err as Error).message || "Could not reach the tutor.");
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setSending(null);
    }
  };

  const submit = () => {
    const text = draft.trim();
    if (!text || busy || !ready || !session?.pending) return;
    setDraft("");
    void send("answer", text);
  };

  const restart = () => {
    abortRef.current?.abort();
    saveTutorSession(slug, null);
    setChange(null);
    setConfirmReset(false);
    setError(null);
    setDraft("");
  };

  const buildPrompt = () =>
    buildFallbackTutorPrompt(promptEndpoint, title, skills);

  const independentCount = session ? skillsAtTarget(session) : 0;
  const progress = session
    ? `${independentCount} of ${session.skills.length} skills independent`
    : null;

  let lastTutorIndex = -1;
  if (session) {
    for (let i = session.messages.length - 1; i >= 0; i--) {
      if (session.messages[i].role === "tutor") {
        lastTutorIndex = i;
        break;
      }
    }
  }

  return (
    <>
      <div className="space-y-2.5 border-t-2 border-t-[color:var(--sun)] border-b border-line bg-paper-raised px-5 pt-4 pb-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <SocratesAvatar size="md" decorative className="mt-0.5" />
            <div className="min-w-0 space-y-0.5">
              <h2 className="truncate font-display text-lg font-[450] tracking-[-0.02em] text-ink">
                {title}
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                <span>
                  {session
                    ? `${PHASE_TEXT[session.phase]} · ${progress}`
                    : "Socratic tutor"}
                </span>
                {session && session.nudge !== 0 ? (
                  <span className="rounded-full border border-line bg-paper-sunk px-2 py-0.5 font-mono text-[10px] text-ink-soft">
                    {session.nudge === -1 ? "Easier" : "Harder"}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {onSwitchTopic ? (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => {
                  abortRef.current?.abort();
                  onSwitchTopic();
                }}
                className="cursor-pointer"
              >
                <ArrowLeft aria-hidden />
                Topics
              </Button>
            ) : null}
            {session ? (
              confirmReset ? (
                <div className="flex items-center gap-1 rounded-full border border-line bg-paper-sunk px-1.5 py-0.5">
                  <span className="pl-1 text-[11px] text-ink-soft">
                    Reset?
                  </span>
                  <button
                    type="button"
                    onClick={restart}
                    className="cursor-pointer rounded-full px-2 py-0.5 text-[11px] font-medium text-wrong hover:bg-wrong-wash"
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="cursor-pointer rounded-full px-2 py-0.5 text-[11px] text-ink-soft hover:bg-ink/5 hover:text-ink"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => setConfirmReset(true)}
                  className="cursor-pointer"
                >
                  <RotateCcw aria-hidden />
                  Start over
                </Button>
              )
            ) : null}
            {onToggleExpand ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={onToggleExpand}
                aria-label={expanded ? "Restore compact size" : "Expand tutor"}
                title={expanded ? "Compact view" : "Expand"}
                className="hidden cursor-pointer sm:inline-flex"
              >
                {expanded ? (
                  <Minimize2 className="size-3.5" aria-hidden />
                ) : (
                  <Maximize2 className="size-3.5" aria-hidden />
                )}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                abortRef.current?.abort();
                onClose();
              }}
              aria-label="Close tutor"
              className="cursor-pointer"
            >
              <X className="size-4" aria-hidden />
            </Button>
          </div>
        </div>

        {session ? (
          <div>
            <button
              type="button"
              onClick={() => setSkillsOpen((o) => !o)}
              aria-expanded={skillsOpen}
              className="flex w-full cursor-pointer items-center justify-between rounded-lg px-1 py-1 text-xs font-medium text-ink-soft transition-colors hover:text-ink"
            >
              <span className="tabular-nums">
                Skills · {independentCount}/{session.skills.length} independent
              </span>
              <ChevronDown
                className={cn(
                  "size-3.5 transition-transform duration-150",
                  skillsOpen && "rotate-180"
                )}
                aria-hidden
              />
            </button>
            {skillsOpen ? <SkillPanel session={session} change={change} /> : null}
          </div>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        <GeminiKeyBanner
          configured={configured}
          sessionKey={key}
          persistence={persistence}
          onSaveKey={(k, p) => {
            setKey(k, p);
            setError(null);
          }}
          onClearKey={clearKey}
          fallbackPrompt={buildPrompt}
          onWarmFallback={() => void prefetchMarkdown(promptEndpoint)}
          compact
        />

        {!session ? (
          <div className="space-y-3 rounded-2xl border border-line bg-paper-raised p-4 text-sm leading-relaxed text-ink-soft">
            <p>
              It starts with a few questions to see what you already know. It
              will not hand you the answer when you are wrong; it asks a narrower
              question instead.
            </p>
            <p>
              Levels only go up after repeated independent answers, so expect
              around 20 questions. Your place is saved in this browser and you
              can stop at any time.
            </p>
            <Button
              type="button"
              size="sm"
              disabled={!ready || busy}
              onClick={() => void send("start")}
              className="cursor-pointer"
            >
              {busy ? "Starting…" : "Start diagnostic"}
            </Button>
            <JaneStreetAttribution className="border-t border-line pt-2.5" />
          </div>
        ) : null}

        {session?.messages.map((msg, i) =>
          msg.role === "user" ? (
            <div key={i} className="flex justify-end">
              <div className="max-w-[85%] rounded-2xl bg-sun-wash px-3.5 py-2.5 text-sm leading-relaxed [overflow-wrap:anywhere] whitespace-pre-wrap text-ink">
                {msg.text}
              </div>
            </div>
          ) : (
            <div key={i} className="space-y-2">
              {msg.verdict || msg.levelChange ? (
                <div className="px-1">
                  <VerdictPills
                    verdict={msg.verdict}
                    levelChange={msg.levelChange}
                  />
                </div>
              ) : null}
              {msg.text ? (
                <div className="px-1 text-ink-soft">
                  <AiMarkdown content={msg.text} />
                </div>
              ) : null}
              {msg.question ? (
                <div
                  className={cn(
                    "rounded-2xl border border-line bg-paper-raised px-4 py-3",
                    i === lastTutorIndex &&
                      session.phase !== "done" &&
                      "border-l-[3px] border-l-sun"
                  )}
                >
                  <AiMarkdown content={msg.question} />
                </div>
              ) : null}
            </div>
          )
        )}

        {sending && (sending.text || OPTIMISTIC_BUTTON_TEXT[sending.action]) ? (
          <div className="flex justify-end">
            <div className="max-w-[85%] rounded-2xl bg-sun-wash px-3.5 py-2.5 text-sm leading-relaxed [overflow-wrap:anywhere] whitespace-pre-wrap text-ink">
              {sending.text || OPTIMISTIC_BUTTON_TEXT[sending.action]}
            </div>
          </div>
        ) : null}
        {sending ? (
          <SocratesThinkingCard
            key={sending.startedAt}
            sending={sending}
            topicTitle={title}
            skillCount={session?.skills.length ?? skills.length}
            onStop={() => abortRef.current?.abort()}
          />
        ) : null}
        {error ? (
          <p
            role="alert"
            className="rounded-2xl border border-[color:var(--wrong)]/25 bg-wrong-wash px-3.5 py-2.5 text-xs text-wrong"
          >
            {error}
          </p>
        ) : null}
        <div ref={attachBottom} />
      </div>

      {session && session.phase === "done" ? (
        <div className="space-y-3 border-t border-line bg-paper-raised px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-ink">
                All skills reached independent mastery
              </p>
              <p className="text-xs text-ink-soft">
                You passed every skill check and the integrative synthesis.
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center rounded-full bg-right-wash px-2.5 py-0.5 text-xs font-medium text-[color:var(--right)]">
              Done
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={topicCompleted ? "outline" : "default"}
              disabled={topicCompleted}
              onClick={() => markTopicCompleted(slug)}
              className="cursor-pointer"
            >
              {topicCompleted
                ? "Topic marked complete ✓"
                : "Mark topic complete"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={restart}
              className="cursor-pointer"
            >
              Start a fresh session
            </Button>
          </div>
          <JaneStreetAttribution />
        </div>
      ) : session ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="space-y-2 border-t border-line bg-paper-raised px-5 py-3.5"
        >
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                session.phase === "diagnostic"
                  ? (["skip", "I don't know"] as const)
                  : (["tell", "Just tell me"] as const),
                ["easier", "Easier"] as const,
                ["harder", "Harder"] as const,
              ] as const
            ).map(([action, label]) => {
              const isActiveNudge =
                (action === "easier" && session.nudge === -1) ||
                (action === "harder" && session.nudge === 1);
              return (
                <Button
                  key={action}
                  type="button"
                  variant={isActiveNudge ? "secondary" : "outline"}
                  size="xs"
                  disabled={busy || !ready || isActiveNudge}
                  onClick={() => void send(action)}
                  className={cn(
                    "cursor-pointer",
                    isActiveNudge &&
                      "border-sun/60 bg-sun-wash text-ink opacity-100"
                  )}
                >
                  {label}
                </Button>
              );
            })}
          </div>
          <div className="flex items-end gap-2">
            <Textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  submit();
                }
              }}
              maxLength={MAX_ANSWER_CHARS}
              aria-label="Your answer"
              placeholder="Your answer, and why…"
              rows={2}
              className="max-h-40 min-h-11 resize-none rounded-2xl border-line-strong bg-paper px-3.5 py-2.5 text-sm text-ink"
            />
            {busy ? (
              <Button
                type="button"
                size="icon"
                variant="outline"
                onClick={() => abortRef.current?.abort()}
                aria-label="Stop"
                className="cursor-pointer"
              >
                <Square className="size-3.5" aria-hidden />
              </Button>
            ) : (
              <Button
                type="submit"
                size="icon"
                disabled={!draft.trim() || !ready}
                aria-label="Send answer"
                className="cursor-pointer"
              >
                <ArrowUp className="size-4" aria-hidden />
              </Button>
            )}
          </div>
          <p className="text-[11px] text-ink-faint">
            AI questions and grading can be wrong. The article is the source to
            trust.
          </p>
          <JaneStreetAttribution />
        </form>
      ) : null}
    </>
  );
}

/** "Teach me this": inline topic card wired into the unified global tutor drawer. */
export function SocraticTutor({
  slug,
  title,
  skills,
}: {
  slug: string;
  title: string;
  skills: SkillRef[];
}) {
  const { hydrated, tutorSessions } = useProgress();
  const { registerPageTopic, openTutor } = useSocraticTutor();
  const [copyState, setCopyState] = useState<"idle" | "done" | "error">("idle");

  useEffect(() => {
    registerPageTopic({ slug, title, skills });
    return () => registerPageTopic(null);
  }, [registerPageTopic, slug, title, skills]);

  const session = useMemo(
    () =>
      hydrated && tutorSessions[slug]
        ? reconcileSession(tutorSessions[slug], skills)
        : null,
    [hydrated, tutorSessions, slug, skills]
  );

  const promptEndpoint = `/api/notebook/topic/${slug}?answers=0`;

  const copyPrompt = async () => {
    const ok = await copyTextWithGesture(
      buildFallbackTutorPrompt(promptEndpoint, title, skills)
    );
    setCopyState(ok ? "done" : "error");
    window.setTimeout(() => setCopyState("idle"), 2400);
  };

  const independentCount = session ? skillsAtTarget(session) : 0;
  const progress = session
    ? `${independentCount} of ${session.skills.length} skills independent`
    : null;

  return (
    <section
      aria-labelledby="socratic-tutor-heading"
      className={cn(
        "max-w-[var(--measure)] space-y-3.5 rounded-[var(--radius-panel)] border border-line border-l-4 bg-paper-raised px-5 py-4.5 shadow-[0_1px_2px_rgb(0_0_0/0.03)]",
        session?.phase === "done"
          ? "border-l-[var(--right)]"
          : "border-l-sun"
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="socratic-tutor-heading"
          className="flex items-center gap-2 text-sm font-medium text-ink"
        >
          <SocratesAvatar size="sm" decorative />
          <span>Learn this by answering</span>
        </h2>

        {session ? (
          <span
            className={cn(
              "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium",
              session.phase === "done"
                ? "bg-right-wash text-[color:var(--right)]"
                : "bg-sun-wash text-ink"
            )}
          >
            {PHASE_BADGE[session.phase]}
          </span>
        ) : null}
      </div>

      <p className="text-sm leading-relaxed text-ink-soft">
        A Socratic tutor maps what you know, then asks one question at a time
        until you can explain all {skills.length} skills on your own.
      </p>

      {session ? (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1" aria-hidden>
            {session.skills.map((skill) => {
              const lvl = skill.level;
              return (
                <span
                  key={skill.id}
                  title={`${skill.label}: ${lvl === null ? "Not checked" : LEVEL_NAMES[lvl]}`}
                  className={cn(
                    "h-1.5 flex-1 rounded-full transition-colors",
                    lvl !== null && lvl >= TARGET_LEVEL
                      ? "bg-[color:var(--right)]"
                      : lvl !== null && lvl > 0
                        ? "bg-sun"
                        : "bg-line"
                  )}
                />
              );
            })}
          </div>
          <p className="font-mono text-[11px] text-ink-faint tabular-nums">
            {progress}
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          onClick={() => openTutor({ slug, title, skills })}
          className="group cursor-pointer gap-2"
        >
          <SocratesAvatar size="xs" decorative className="-ml-1 border-paper/25" />
          <span>
            {session?.phase === "done"
              ? "Review result"
              : session
                ? "Continue session"
                : "Teach me this"}
          </span>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onMouseEnter={() => void prefetchMarkdown(promptEndpoint)}
          onFocus={() => void prefetchMarkdown(promptEndpoint)}
          onClick={() => void copyPrompt()}
          className="cursor-pointer"
        >
          {copyState === "done" ? <Check aria-hidden /> : <Copy aria-hidden />}
          <span aria-live="polite">
            {copyState === "done"
              ? "Copied, paste it into a chat"
              : copyState === "error"
                ? "Copy failed"
                : "Copy tutor prompt"}
          </span>
        </Button>
      </div>

      <div className="space-y-1">
        <p className="text-xs leading-relaxed text-ink-faint">
          Uses your own free Gemini key inside this browser, or copy the prompt to
          run in Claude, ChatGPT, or Gemini.
        </p>
        <JaneStreetAttribution />
      </div>
    </section>
  );
}
