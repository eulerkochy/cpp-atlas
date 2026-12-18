"use client";

import { CastCameo } from "@/components/CastCameo";
import { InlineCodeText } from "@/components/InlineCodeText";
import { QuizExplanationCard } from "@/components/QuizExplanationCard";
import { useState, type ReactNode } from "react";
import { Check, Flag, X } from "lucide-react";
import { useProgress } from "@/components/ProgressProvider";
import { QuizCodeBox } from "@/components/TopicQuizRunner";
import { Button } from "@/components/ui/button";
import { pickCastMemberForSlot } from "@/data/cpp-cast";
import { reportErrorHref } from "@/lib/report-error";
import { cn } from "@/lib/utils";
import { spotTheBugLine, type TopicQuizQuestion } from "@/types/topics";

const LETTERS = ["A", "B", "C", "D", "E"];

/** DOM id of an inline knowledge check, used by the lesson checklist to jump to it. */
export function inlineQuizAnchor(questionId: string): string {
  return `check-${questionId}`;
}

/**
 * One question from the topic's quiz.json, placed in the reading with `::quiz <id>`.
 * Answers go to the same progress store as the topic quiz, so a question answered here
 * is answered there too, and the reverse.
 */
export function InlineQuiz({
  question,
  prompt,
  topicSlug,
  topicTitle,
}: {
  question: TopicQuizQuestion;
  /** The prompt, already rendered as inline Markdown on the server. */
  prompt: ReactNode;
  topicSlug: string;
  topicTitle: string;
}) {
  const { hydrated, answeredQuizzes, recordQuizAnswer, clearQuizAnswer } =
    useProgress();
  const [selected, setSelected] = useState<number | null>(null);

  const saved = hydrated ? answeredQuizzes[question.id] : undefined;
  const checked = Boolean(saved);
  const shown = checked ? (saved?.selectedIndex ?? null) : selected;
  const host = pickCastMemberForSlot({
    seed: question.id,
    trackId: question.trackId,
    topicSlug,
  });

  const check = () => {
    if (selected === null || checked) return;
    recordQuizAnswer(question.id, selected, selected === question.answer);
  };

  const retry = () => {
    clearQuizAnswer(question.id);
    setSelected(null);
  };

  return (
    <section
      id={inlineQuizAnchor(question.id)}
      aria-label="Knowledge check"
      className={cn(
        "my-8 max-w-[var(--measure)] scroll-mt-28 space-y-4 rounded-[var(--radius-panel)] border border-l-4 bg-paper-raised px-5 py-5 sm:px-6",
        !checked && "border-line border-l-sun",
        saved?.correct && "border-line border-l-[var(--right)]",
        saved && !saved.correct && "border-line border-l-wrong"
      )}
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <CastCameo
          member={host}
          size="sm"
          mood={saved ? (saved.correct ? "cheer" : "warn") : "idle"}
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-ink-soft">
              {host.name} · Knowledge check
            </span>
            {saved?.correct ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[color:var(--right)]">
                <Check className="size-3.5" aria-hidden />
                Done
              </span>
            ) : null}
          </div>
          <p className="text-[11px] text-ink-faint">{host.role}</p>
        </div>
        <a
          href={reportErrorHref(
            `${topicTitle} quiz question ${question.id}`,
            `/topics/${topicSlug}`
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto inline-flex items-center gap-1 text-xs text-ink-faint underline-offset-3 hover:text-ink hover:underline"
        >
          <Flag className="size-3" aria-hidden />
          <span>Report</span>
        </a>
      </div>

      <p className="font-display text-[1.15rem] leading-[1.4] font-[450] text-ink">
        {prompt}
      </p>

      {question.code ? (
        <QuizCodeBox
          code={question.code}
          compact
          bugLine={spotTheBugLine(question)}
        />
      ) : null}

      <ul className="space-y-2" aria-label="Options">
        {question.options.map((opt, i) => {
          const isSelected = shown === i;
          const isAnswer = i === question.answer;
          const state = checked
            ? isAnswer
              ? "right"
              : isSelected
                ? "wrong"
                : "idle"
            : isSelected
              ? "picked"
              : "idle";
          return (
            <li key={i}>
              <button
                type="button"
                aria-pressed={isSelected}
                disabled={checked}
                onClick={() => setSelected(i)}
                className={cn(
                  "flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left text-[0.94rem] leading-snug transition-colors duration-150",
                  !checked && "cursor-pointer",
                  state === "idle" &&
                    "border-line bg-paper text-ink-body hover:border-line-strong",
                  state === "idle" && checked && "opacity-70",
                  state === "picked" && "border-ink bg-sun-wash/75 text-ink",
                  state === "right" &&
                    "border-[color:var(--right)]/40 bg-right-wash text-ink",
                  state === "wrong" && "border-wrong/40 bg-wrong-wash text-ink"
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "mt-px inline-flex size-5.5 shrink-0 items-center justify-center rounded-md border font-mono text-[11px]",
                    state === "idle" && "border-line-strong text-ink-soft",
                    state === "picked" &&
                      "border-ink bg-sun font-semibold text-ink",
                    state === "right" &&
                      "border-[var(--right)] bg-[var(--right)] text-paper-raised",
                    state === "wrong" &&
                      "border-wrong bg-wrong text-paper-raised"
                  )}
                >
                  {state === "right" ? (
                    <Check className="size-3" />
                  ) : state === "wrong" ? (
                    <X className="size-3" />
                  ) : (
                    LETTERS[i]
                  )}
                </span>
                <span className="sr-only">{LETTERS[i]}. </span>
                <span className="min-w-0 flex-1">
                  <InlineCodeText text={opt} />
                </span>
                {checked && isAnswer ? (
                  <span className="sr-only"> (correct answer)</span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>

      {!checked ? (
        <div className="flex justify-end">
          <Button
            type="button"
            size="sm"
            disabled={selected === null}
            onClick={check}
            className="cursor-pointer"
          >
            Check answer
          </Button>
        </div>
      ) : null}

      <div aria-live="polite">
        {saved ? (
          <QuizExplanationCard
            correct={saved.correct}
            correctLetter={LETTERS[question.answer] ?? "?"}
            correctOptionText={question.options[question.answer] ?? ""}
            selectedLetter={
              saved.selectedIndex !== undefined
                ? LETTERS[saved.selectedIndex]
                : undefined
            }
            selectedOptionText={
              saved.selectedIndex !== undefined
                ? question.options[saved.selectedIndex]
                : undefined
            }
            prompt={question.prompt}
            code={question.code}
            explanation={question.explanation}
            refs={question.refs}
            compilers={question.compilers}
            showReviewQueueNote={!saved.correct}
            onRetry={!saved.correct ? retry : undefined}
            topicSlug={topicSlug}
            topicTitle={topicTitle}
            castMember={host}
          />
        ) : null}
      </div>
    </section>
  );
}
