"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarClock, Check, RotateCcw, X } from "lucide-react";
import { InlineCodeText } from "@/components/InlineCodeText";
import { useProgress } from "@/components/ProgressProvider";
import { QuizCodeBox } from "@/components/TopicQuizRunner";
import { Button, buttonVariants } from "@/components/ui/button";
import { isDue, type ReviewEntry } from "@/lib/review-schedule";
import { cn } from "@/lib/utils";
import type { QuizQuestion } from "@/types/cpp";

const LETTERS = ["A", "B", "C", "D", "E"];

/**
 * Missed questions that are due. Older progress has wrong answers but no schedule, so
 * those count as due now.
 */
function dueIds(
  answered: Record<string, { correct: boolean }>,
  queue: Record<string, ReviewEntry>,
  now: number
): { due: string[]; upcoming: ReviewEntry[] } {
  const due: string[] = [];
  const upcoming: ReviewEntry[] = [];
  for (const [id, entry] of Object.entries(queue)) {
    if (isDue(entry, now)) due.push(id);
    else upcoming.push(entry);
  }
  for (const [id, rec] of Object.entries(answered)) {
    if (!rec.correct && !queue[id]) due.push(id);
  }
  upcoming.sort((a, b) => a.due - b.due);
  return { due, upcoming };
}

function formatWhen(due: number, now: number): string {
  const days = Math.ceil((due - now) / (24 * 60 * 60 * 1000));
  if (days <= 1) return "tomorrow";
  return `in ${days} days`;
}

export function ReviewClient() {
  const { hydrated, answeredQuizzes, reviewQueue, recordQuizAnswer } =
    useProgress();
  const [bank, setBank] = useState<Map<string, QuizQuestion> | null>(null);
  const [loadError, setLoadError] = useState(false);
  // The session's deck is fixed when it starts, so answering does not reshuffle it.
  const [deck, setDeck] = useState<string[] | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [result, setResult] = useState<boolean | null>(null);
  const [tally, setTally] = useState({ right: 0, wrong: 0 });
  // Read when the bank arrives, never during render: Cache Components prerenders this
  // component, and a clock read there would be frozen into the static shell.
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/quiz/questions")
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json() as Promise<QuizQuestion[]>;
      })
      .then((list) => {
        if (cancelled) return;
        setNow(Date.now());
        setBank(new Map(list.map((q) => [q.id, q])));
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const { due, upcoming } = useMemo(
    () =>
      now === null
        ? { due: [], upcoming: [] }
        : dueIds(answeredQuizzes, reviewQueue, now),
    [answeredQuizzes, reviewQueue, now]
  );
  const available = useMemo(
    () => (bank ? due.filter((id) => bank.has(id)) : []),
    [bank, due]
  );

  if (!hydrated || (!bank && !loadError)) {
    return <p className="py-10 text-sm text-ink-soft">Loading your queue…</p>;
  }
  if (loadError || !bank || now === null) {
    return (
      <p className="py-10 text-sm text-wrong">
        Could not load the question bank. Reload the page to try again.
      </p>
    );
  }

  if (deck === null) {
    if (available.length === 0) {
      return (
        <div className="space-y-4 rounded-[var(--radius-panel)] border border-line bg-paper-raised px-6 py-8">
          <p className="font-display text-xl text-ink">
            Nothing to review today.
          </p>
          {upcoming.length > 0 ? (
            <p className="inline-flex items-center gap-2 text-ink-body">
              <CalendarClock className="size-4" aria-hidden />
              {upcoming.length} question{upcoming.length === 1 ? "" : "s"}{" "}
              scheduled; the next one is due {formatWhen(upcoming[0].due, now)}.
            </p>
          ) : (
            <p className="text-ink-body">
              Missed questions from topic quizzes, inline checks and the quiz
              arena land here automatically.
            </p>
          )}
          <Link
            href="/quiz"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Practise in the quiz arena
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      );
    }
    return (
      <div className="space-y-4 rounded-[var(--radius-panel)] border border-line bg-paper-raised px-6 py-8">
        <p className="font-display text-xl text-ink">
          {available.length} question{available.length === 1 ? "" : "s"} due
        </p>
        {upcoming.length > 0 ? (
          <p className="text-sm text-ink-soft">
            {upcoming.length} more scheduled for later.
          </p>
        ) : null}
        <Button
          type="button"
          onClick={() => {
            const shuffled = [...available];
            for (let i = shuffled.length - 1; i > 0; i--) {
              const j = Math.floor(Math.random() * (i + 1));
              [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
            }
            setDeck(shuffled);
            setIndex(0);
          }}
          className="cursor-pointer"
        >
          Start review
          <ArrowRight className="size-3.5" aria-hidden />
        </Button>
      </div>
    );
  }

  if (index >= deck.length) {
    return (
      <div className="space-y-4 rounded-[var(--radius-panel)] border border-line bg-paper-raised px-6 py-8">
        <p className="font-display text-xl text-ink">Review done.</p>
        <p className="text-ink-body">
          {tally.right} right, {tally.wrong} missed. Right answers move to a
          longer interval; missed ones come back tomorrow.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setDeck(null);
            setTally({ right: 0, wrong: 0 });
          }}
          className="cursor-pointer"
        >
          <RotateCcw className="size-3.5" aria-hidden />
          Back to the queue
        </Button>
      </div>
    );
  }

  // The deck only holds ids found in the bank when the session started.
  const q = bank.get(deck[index]);
  if (!q) return null;
  const checked = result !== null;

  const check = () => {
    if (selected === null || checked) return;
    const correct = selected === q.correctIndex;
    setResult(correct);
    setTally((t) =>
      correct ? { ...t, right: t.right + 1 } : { ...t, wrong: t.wrong + 1 }
    );
    recordQuizAnswer(q.id, selected, correct);
  };

  const next = () => {
    setSelected(null);
    setResult(null);
    setIndex(index + 1);
  };

  return (
    <section
      aria-label="Review question"
      className="space-y-5 rounded-[var(--radius-panel)] border border-line bg-paper-raised px-5 py-6 sm:px-7"
    >
      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
        <span className="font-mono uppercase tracking-[0.14em]">
          {index + 1} / {deck.length}
        </span>
        <span aria-hidden>·</span>
        <span>{q.topicTitle}</span>
        {q.href ? (
          <Link
            href={q.href}
            className="ml-auto underline-offset-3 hover:text-ink hover:underline"
          >
            Open topic
          </Link>
        ) : null}
      </div>

      <p className="font-display text-[1.2rem] leading-[1.4] font-[450] text-ink">
        <InlineCodeText text={q.prompt} />
      </p>

      {q.code ? <QuizCodeBox key={q.id} code={q.code} /> : null}

      <ul className="space-y-2" aria-label="Options">
        {q.options.map((opt, i) => {
          const isSelected = selected === i;
          const isAnswer = i === q.correctIndex;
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
            <li key={`${q.id}-${i}`}>
              <button
                type="button"
                aria-pressed={isSelected}
                disabled={checked}
                onClick={() => setSelected(i)}
                className={cn(
                  "flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left text-[0.95rem] leading-snug transition-colors",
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
              </button>
            </li>
          );
        })}
      </ul>

      <div aria-live="polite" className="space-y-3">
        {checked ? (
          <div
            className={cn(
              "space-y-2 rounded-xl px-4 py-3.5 text-[0.92rem] leading-relaxed",
              result ? "bg-right-wash/65" : "bg-wrong-wash/65"
            )}
          >
            <p
              className={cn(
                "font-semibold",
                result ? "text-[color:var(--right)]" : "text-wrong"
              )}
            >
              {result
                ? "Correct. It comes back after a longer gap."
                : `Not quite: the answer is ${LETTERS[q.correctIndex]}. It comes back tomorrow.`}
            </p>
            <p className="text-ink-body">
              <InlineCodeText text={q.explanation} />
            </p>
          </div>
        ) : null}
        <div className="flex justify-end">
          {checked ? (
            <Button type="button" onClick={next} className="cursor-pointer">
              {index + 1 < deck.length ? "Next question" : "Finish"}
              <ArrowRight className="size-3.5" aria-hidden />
            </Button>
          ) : (
            <Button
              type="button"
              disabled={selected === null}
              onClick={check}
              className="cursor-pointer"
            >
              Check answer
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
