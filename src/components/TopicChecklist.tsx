"use client";

import { useEffect, useRef } from "react";
import { Check, ChevronDown, Circle, X } from "lucide-react";
import { inlineQuizAnchor } from "@/components/InlineQuiz";
import { useProgress } from "@/components/ProgressProvider";
import { switchReferenceView } from "@/components/ReferenceViews";
import { cn } from "@/lib/utils";
import { stripMarkdownInline } from "@/types/topics";

export interface ChecklistItem {
  id: string;
  prompt: string;
  /** Placed in the article with `::quiz`, so it is answered while reading. */
  inline: boolean;
}

function shorten(text: string, max = 92): string {
  const plain = stripMarkdownInline(text).replace(/\s+/g, " ").trim();
  return plain.length > max ? `${plain.slice(0, max - 1).trimEnd()}…` : plain;
}

/**
 * "To complete this topic": every question of the topic, in the order a reader meets
 * them (the ones inside the article first, then the rest of the quiz). A question is
 * ticked once answered correctly; when all are ticked the topic is marked complete.
 */
export function TopicChecklist({
  slug,
  items,
}: {
  slug: string;
  items: ChecklistItem[];
}) {
  const { hydrated, answeredQuizzes, completedTopics, markTopicCompleted } =
    useProgress();

  const doneCount = hydrated
    ? items.filter((it) => answeredQuizzes[it.id]?.correct).length
    : 0;
  const allDone = hydrated && items.length > 0 && doneCount === items.length;
  const completed = hydrated && completedTopics.includes(slug);

  // Mark the topic complete when the last question is cleared on this page, not on
  // every load: a reader who unmarks a finished topic keeps it unmarked.
  const wasAllDone = useRef<boolean | null>(null);
  useEffect(() => {
    if (!hydrated) return;
    if (wasAllDone.current === false && allDone) markTopicCompleted(slug);
    wasAllDone.current = allDone;
  }, [hydrated, allDone, slug, markTopicCompleted]);

  if (items.length === 0) return null;

  const inlineCount = items.filter((it) => it.inline).length;
  const pct = Math.round((doneCount / items.length) * 100);

  const jump = (item: ChecklistItem) => {
    if (item.inline) {
      switchReferenceView("read");
      requestAnimationFrame(() => {
        document
          .getElementById(inlineQuizAnchor(item.id))
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } else {
      switchReferenceView("quiz", true);
    }
  };

  return (
    <details
      open={!completed}
      className="group max-w-[var(--measure)] rounded-[var(--radius-panel)] border border-line bg-paper-raised"
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-3.5 [&::-webkit-details-marker]:hidden">
        <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink-soft">
          To complete this topic
        </span>
        <span
          className="h-1.5 min-w-12 flex-1 overflow-hidden rounded-full bg-paper-sunk"
          aria-hidden
        >
          <span
            className={cn(
              "block h-full rounded-full transition-[width] duration-300",
              allDone ? "bg-[var(--right)]" : "bg-sun"
            )}
            style={{ width: `${pct}%` }}
          />
        </span>
        <span className="font-mono text-xs tabular-nums text-ink-soft">
          {doneCount}/{items.length}
        </span>
        <ChevronDown
          className="size-4 text-ink-soft transition-transform duration-150 group-open:rotate-180"
          aria-hidden
        />
      </summary>

      <div className="border-t border-line px-5 pt-3 pb-4">
        <ol className="space-y-0.5">
          {items.map((item, idx) => {
            const rec = hydrated ? answeredQuizzes[item.id] : undefined;
            const showInlineBreak =
              inlineCount > 0 && !item.inline && idx === inlineCount;
            return (
              <li key={item.id}>
                {showInlineBreak ? (
                  <p className="mt-2 mb-1 font-mono text-[11px] uppercase tracking-[0.12em] text-ink-faint">
                    In the quiz
                  </p>
                ) : null}
                <button
                  type="button"
                  onClick={() => jump(item)}
                  className="group/item flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-1.5 py-1 text-left text-sm leading-snug hover:bg-paper"
                >
                  <span className="mt-0.5 shrink-0" aria-hidden>
                    {rec?.correct ? (
                      <Check className="size-4 text-[color:var(--right)]" />
                    ) : rec ? (
                      <X className="size-4 text-wrong" />
                    ) : (
                      <Circle className="size-4 text-line-strong" />
                    )}
                  </span>
                  <span
                    className={cn(
                      "min-w-0 flex-1 group-hover/item:underline decoration-line-strong underline-offset-3",
                      rec?.correct ? "text-ink-soft" : "text-ink-body"
                    )}
                  >
                    <span className="sr-only">
                      {rec?.correct
                        ? "Done: "
                        : rec
                          ? "Answered wrong, try again: "
                          : "Not answered: "}
                    </span>
                    {shorten(item.prompt)}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <p className="mt-3 text-xs text-ink-faint">
          {allDone
            ? completed
              ? "Every question answered. This topic is marked complete."
              : "Every question answered."
            : "Click an item to jump to it. The topic is marked complete when every question is answered correctly."}
        </p>
      </div>
    </details>
  );
}
