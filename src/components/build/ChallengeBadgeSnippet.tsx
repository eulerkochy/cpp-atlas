"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import type { RailChallengeInfo } from "@/components/build/CourseRailShell";
import { useBuildDone } from "@/components/build/StageDone";

export function ChallengeBadgeSnippet({
  challenge,
}: {
  challenge: Pick<RailChallengeInfo, "slug" | "title" | "stages">;
}) {
  const { done, hydrated } = useBuildDone();
  const [copied, setCopied] = useState(false);

  const completedCount = hydrated
    ? challenge.stages.filter((s) => done.has(`${challenge.slug}/${s.slug}`))
        .length
    : 0;

  const badgePath =
    completedCount > 0
      ? `/api/badge/${challenge.slug}?stages=${completedCount}`
      : `/api/badge/${challenge.slug}`;
  const badgeUrl = `https://cppatlas.com${badgePath}`;
  const challengeUrl = `https://cppatlas.com/build/${challenge.slug}`;
  const markdown = `[![C++ Atlas ${challenge.title}](${badgeUrl})](${challengeUrl})`;

  function copyMarkdown() {
    try {
      void navigator.clipboard.writeText(markdown);
    } catch {
      // ignore clipboard errors
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="space-y-2.5">
      <div className="overflow-x-auto">
        {/* eslint-disable-next-line @next/next/no-img-element -- dynamic SVG API badge */}
        <img
          src={badgePath}
          alt={`C++ Atlas ${challenge.title} progress badge`}
          className="h-6 w-auto max-w-full"
        />
      </div>
      <button
        type="button"
        onClick={copyMarkdown}
        className="inline-flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-paper-raised px-3 text-xs font-medium text-ink transition-colors hover:border-ink"
      >
        {copied ? (
          <>
            <Check className="size-3.5" aria-hidden />
            <span>Copied README Markdown</span>
          </>
        ) : (
          <>
            <Copy className="size-3.5" aria-hidden />
            <span>Copy README Markdown</span>
          </>
        )}
      </button>
    </div>
  );
}
