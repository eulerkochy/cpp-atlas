"use client";

import { ArrowRight } from "lucide-react";
import { useBuildDone } from "@/components/build/StageDone";
import { cn } from "@/lib/utils";

export interface BuildCatalogStageItem {
  number: number;
  slug: string;
  title: string;
}

export function BuildCatalogProgress({
  challengeSlug,
  stages,
}: {
  challengeSlug: string;
  stages: BuildCatalogStageItem[];
}) {
  const { done, hydrated } = useBuildDone();
  const total = stages.length;
  const completedStages = stages.map(
    (s) => hydrated && done.has(`${challengeSlug}/${s.slug}`)
  );
  const doneCount = completedStages.filter(Boolean).length;
  const nextIdx = completedStages.findIndex((c) => !c);
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  const ctaLabel =
    doneCount > 0 && nextIdx !== -1
      ? `Continue stage ${stages[nextIdx].number}`
      : doneCount > 0 && doneCount === total
        ? "Review solution"
        : "Start building";

  return (
    <div className="space-y-3.5">
      {total > 0 ? (
        <div
          role="progressbar"
          aria-label="Challenge completion"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          className="flex items-center gap-1"
        >
          {stages.map((stage, i) => {
            const isDone = completedStages[i];
            const isNext = doneCount > 0 && i === nextIdx;
            return (
              <span
                key={stage.slug}
                title={`Stage ${stage.number}: ${stage.title}`}
                className={cn(
                  "h-1.5 flex-1 rounded-full transition-colors",
                  isDone
                    ? "bg-[color:var(--right)]"
                    : isNext
                      ? "bg-sun"
                      : "bg-line"
                )}
              />
            );
          })}
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="inline-flex items-center gap-1.5 font-medium text-ink">
          <span>{ctaLabel}</span>
          <ArrowRight
            className="size-3.5 transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </span>
        <span className="font-mono text-xs text-ink-soft tabular-nums">
          {doneCount > 0 ? `${doneCount}/${total} stages` : `${total} stages`}
        </span>
      </div>
    </div>
  );
}
