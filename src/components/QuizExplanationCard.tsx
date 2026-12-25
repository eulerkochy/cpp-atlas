"use client";

import { ExternalLink, RotateCcw, Sparkles } from "lucide-react";
import { CastCameo } from "@/components/CastCameo";
import { CompilerVerdicts } from "@/components/CompilerVerdicts";
import { InlineCodeText } from "@/components/InlineCodeText";
import { ReviewQueueNote } from "@/components/ReviewQueueNote";
import { useStudyWorkbench } from "@/components/StudyWorkbenchContext";
import { Button } from "@/components/ui/button";
import { pickCastMemberForSlot, type CastMember } from "@/data/cpp-cast";
import type { AiPageContext } from "@/lib/ai-links";
import { cn } from "@/lib/utils";
import { standardRefToUrl, type QuizCompilerFacts } from "@/types/topics";

function hasStandardRef(clause: string): boolean {
  return (
    /\[[a-zA-Z0-9._-]+\]/.test(clause) ||
    /\b[a-z]+(?:\.[a-z0-9_]+)+\b/.test(clause)
  );
}

/**
 * Splits a multi-sentence quiz explanation into scannable sentences while
 * respecting inline backtick code spans, [standard.clauses], e.g./i.e., and decimals.
 */
function splitExplanationSentences(text: string): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];

  const sentences: string[] = [];
  let start = 0;
  let inBacktick = false;
  let bracketDepth = 0;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === "`") {
      inBacktick = !inBacktick;
      continue;
    }
    if (!inBacktick) {
      if (ch === "[") bracketDepth++;
      else if (ch === "]" && bracketDepth > 0) bracketDepth--;
    }
    if (inBacktick || bracketDepth > 0) continue;

    if (ch === "." || ch === "!" || ch === "?") {
      const next = cleaned[i + 1];
      const after = cleaned[i + 2];
      if (next !== " " || !after) continue;
      // Ignore abbreviations like "e.g.", "i.e.", "vs.", or "C++17." mid-clause
      const tail = cleaned.slice(Math.max(0, i - 4), i + 1).toLowerCase();
      if (
        tail.endsWith("e.g.") ||
        tail.endsWith("i.e.") ||
        tail.endsWith("etc.") ||
        tail.endsWith("vs.")
      ) {
        continue;
      }
      // Split only if next sentence begins with uppercase, backtick, bracket, quote, or emphasis
      if (/[A-Z`["'*]/.test(after)) {
        const piece = cleaned.slice(start, i + 1).trim();
        if (piece) sentences.push(piece);
        start = i + 2;
      }
    }
  }

  const rest = cleaned.slice(start).trim();
  if (rest) sentences.push(rest);
  return sentences;
}

export interface QuizExplanationCardProps {
  correct: boolean;
  correctLetter: string;
  correctOptionText: string;
  selectedLetter?: string;
  selectedOptionText?: string;
  prompt: string;
  code?: string;
  explanation: string;
  refs?: string[];
  compilers?: QuizCompilerFacts;
  cppconNote?: string;
  showReviewQueueNote?: boolean;
  onRetry?: () => void;
  topicSlug?: string;
  topicTitle?: string;
  castMember?: CastMember;
  questionId?: string;
  trackId?: string;
}

export function QuizExplanationCard({
  correct,
  correctLetter,
  correctOptionText,
  selectedLetter,
  selectedOptionText,
  prompt,
  code,
  explanation,
  refs = [],
  compilers,
  cppconNote,
  showReviewQueueNote = false,
  onRetry,
  topicSlug,
  topicTitle,
  castMember,
  questionId,
  trackId,
}: QuizExplanationCardProps) {
  const { openAi } = useStudyWorkbench();
  const speaker =
    castMember ??
    pickCastMemberForSlot({
      seed: questionId || prompt,
      trackId,
      topicSlug,
    });
  const sentences = splitExplanationSentences(explanation);
  const takeaway = sentences[0] ?? explanation;
  const details = sentences.slice(1);

  const handleWalkthrough = () => {
    const fallbackCtx: AiPageContext | undefined = topicSlug
      ? {
          kind: "topic",
          title: topicTitle || topicSlug,
          urlPath: `/topics/${topicSlug}`,
          markdownEndpoint: `/api/notebook/topic/${topicSlug}`,
          slug: topicSlug,
          clauses: refs,
        }
      : undefined;

    const lines = [
      "Walk me through this quiz question step-by-step so the underlying mental model sticks:",
      "",
      `Question: ${prompt}`,
    ];
    if (code) {
      lines.push("", "```cpp", code, "```");
    }
    if (!correct && selectedOptionText) {
      lines.push(
        "",
        `I picked (${selectedLetter ?? "?"}): ${selectedOptionText}`,
        `The correct answer is (${correctLetter}): ${correctOptionText}`,
        "",
        "Please trace why my pick breaks down in practice or under the ISO C++ rules, explain the exact execution/ordering mechanism for the right answer, and end with one quick follow-up check."
      );
    } else {
      lines.push(
        "",
        `Correct answer (${correctLetter}): ${correctOptionText}`,
        "",
        "Give me the concrete execution trace / hardware-or-standard intuition behind why this holds and what common mistake the distractors exploit."
      );
    }

    openAi(fallbackCtx, lines.join("\n"), { autoSend: true });
  };

  return (
    <div
      className={cn(
        "space-y-3 rounded-2xl border px-4 py-4 text-[0.92rem] leading-relaxed",
        correct
          ? "border-[color:var(--right)]/25 bg-right-wash/55"
          : "border-wrong/25 bg-wrong-wash/55"
      )}
    >
      {/* Header row: verdict + standard clauses + retry */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <p
            className={cn(
              "font-semibold",
              correct ? "text-[color:var(--right)]" : "text-wrong"
            )}
          >
            {correct
              ? "Correct."
              : `Not quite — Answer is ${correctLetter}.`}
          </p>

          {refs.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1">
              {refs.map((clause) =>
                hasStandardRef(clause) ? (
                  <a
                    key={clause}
                    href={standardRefToUrl(clause)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-[var(--radius-chip)] border border-line bg-paper/90 px-2 py-0.5 font-mono text-[11px] text-ink-soft transition-colors hover:border-ink/40 hover:text-ink"
                  >
                    <span>{clause}</span>
                    <ExternalLink className="size-2.5" aria-hidden />
                  </a>
                ) : (
                  <span
                    key={clause}
                    className="rounded-[var(--radius-chip)] border border-line bg-paper/90 px-2 py-0.5 font-mono text-[11px] text-ink-soft"
                  >
                    {clause}
                  </span>
                )
              )}
            </div>
          ) : null}
        </div>

        {!correct && onRetry ? (
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={onRetry}
            className="cursor-pointer bg-paper/80"
          >
            <RotateCcw className="size-3" aria-hidden />
            <span>Try again</span>
          </Button>
        ) : null}
      </div>

      {/* Wrong-pick contrast box */}
      {!correct && selectedOptionText ? (
        <div className="space-y-1.5 rounded-xl border border-line bg-paper/80 px-3 py-2.5 text-xs">
          <div className="flex items-baseline gap-2 text-ink-soft">
            <span className="shrink-0 font-mono font-semibold text-wrong">
              Your pick ({selectedLetter}):
            </span>
            <span className="min-w-0">
              <InlineCodeText text={selectedOptionText} />
            </span>
          </div>
          <div className="flex items-baseline gap-2 text-ink">
            <span className="shrink-0 font-mono font-semibold text-[color:var(--right)]">
              Correct ({correctLetter}):
            </span>
            <span className="min-w-0 font-medium">
              <InlineCodeText text={correctOptionText} />
            </span>
          </div>
        </div>
      ) : null}

      {/* Highlighted Key Takeaway with character reaction */}
      <div
        className={cn(
          "flex items-start gap-3 rounded-xl border-l-[3px] bg-paper/85 px-3.5 py-2.5 text-[0.93rem] leading-snug text-ink",
          correct ? "border-l-[var(--right)]" : "border-l-sun-deep"
        )}
      >
        <CastCameo
          member={speaker}
          size="sm"
          mood={correct ? "cheer" : "warn"}
          className="mt-0.5"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="font-mono text-[11px] font-semibold tracking-wider text-ink-soft uppercase">
            {speaker.name} ·{" "}
            {correct ? "Spot on!" : "Classic trap — here's the rule:"}
          </div>
          <div className="font-medium">
            <InlineCodeText text={takeaway} />
          </div>
        </div>
      </div>

      {/* Supporting reasoning */}
      {details.length === 1 ? (
        <p className="text-ink-body">
          <InlineCodeText text={details[0]} />
        </p>
      ) : details.length > 1 ? (
        <ul className="space-y-1.5 pl-4 text-ink-body list-disc marker:text-ink-faint">
          {details.map((sentence, idx) => (
            <li key={idx} className="leading-relaxed">
              <InlineCodeText text={sentence} />
            </li>
          ))}
        </ul>
      ) : null}

      {compilers ? <CompilerVerdicts facts={compilers} /> : null}

      {cppconNote ? (
        <p className="rounded-xl bg-sun-wash/75 px-3 py-2 text-xs leading-relaxed text-ink">
          <strong className="font-semibold">CppCon talk note: </strong>
          <InlineCodeText text={cppconNote} />
        </p>
      ) : null}

      {showReviewQueueNote ? <ReviewQueueNote /> : null}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5">
        <button
          type="button"
          onClick={handleWalkthrough}
          className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-paper-raised px-3 text-xs font-medium text-ink transition-colors hover:border-ink/40 hover:bg-sun-wash/60"
        >
          <Sparkles className="size-3 text-sun-deep" aria-hidden />
          <span>Walk me through this with AI</span>
        </button>
      </div>
    </div>
  );
}
