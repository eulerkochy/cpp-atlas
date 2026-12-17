"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Copy, ExternalLink, Terminal } from "lucide-react";
import { CourseRailShell, type RailChallengeInfo } from "@/components/build/CourseRailShell";
import { StageDoneButton, useBuildDone } from "@/components/build/StageDone";
import { cn } from "@/lib/utils";

const adjacentLink =
  "group rounded-xl border border-line bg-paper-raised p-4 transition-colors hover:border-line-strong";
const adjacentTitle =
  "mt-1 font-display text-base font-[500] text-ink decoration-sun decoration-2 underline-offset-4 group-hover:underline";

const APP_INSTALL_URL = "https://github.com/apps/c-atlas-grader/installations/new";

/** The first page of every challenge: get the template, the submit loop and the App working. */
export function SetupWorkspace({ challenge, children }: { challenge: RailChallengeInfo; children: ReactNode }) {
  const { done, hydrated } = useBuildDone();
  const setupId = `${challenge.slug}/setup`;
  const isDone = hydrated && done.has(setupId);
  const first = challenge.stages[0];
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  function copyText(text: string, key: string) {
    try {
      void navigator.clipboard.writeText(text);
    } catch {
      // ignore clipboard restrictions
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
  }

  const commands = [
    { key: "doctor", cmd: "./cppatlas doctor", note: "Optional: checks a local toolchain" },
    { key: "submit", cmd: "./cppatlas submit", note: "Grades stage 1 remotely" },
    { key: "commit", cmd: 'git add .cppatlas.json && git commit -m "stage 1" && git push', note: "Records progress" },
  ];

  const rightRail = (
    <div className="space-y-6">
      <div className="space-y-2.5">
        <a
          href={challenge.repoUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-11 w-full items-center justify-between rounded-xl bg-ink px-4 text-sm font-medium text-paper transition-opacity hover:opacity-90"
        >
          <span>Use the template</span>
          <ExternalLink className="size-4" aria-hidden />
        </a>
        <a
          href={APP_INSTALL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-line-strong bg-paper-raised px-4 text-sm font-medium text-ink transition-colors hover:border-ink"
        >
          <span>Install c-atlas-grader</span>
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
        <p className="text-xs leading-relaxed text-ink-soft">
          The App is optional. It grades every push and posts a{" "}
          <code className="font-mono text-[0.92em] text-ink">cppatlas / {challenge.slug}</code> check.
          When installing, choose <span className="text-ink">Only select repositories</span>{" "}
          and pick your challenge repository.
        </p>
      </div>

      <div className="space-y-3 border-t border-line pt-5">
        <h2 className="text-sm font-semibold text-ink">Commands</h2>
        <ul className="space-y-2">
          {commands.map((c) => (
            <li key={c.key} className="rounded-lg border border-line bg-paper-sunk/60 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <code className="truncate font-mono text-[0.78rem] text-ink">{c.cmd}</code>
                <button
                  type="button"
                  onClick={() => copyText(c.cmd, c.key)}
                  aria-label={`Copy ${c.cmd}`}
                  className="shrink-0 cursor-pointer rounded border border-line-strong p-1 text-ink-soft hover:text-ink"
                >
                  {copiedKey === c.key ? <Check className="size-3" aria-hidden /> : <Copy className="size-3" aria-hidden />}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-ink-faint">{c.note}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-2 border-t border-line pt-5">
        <StageDoneButton id={setupId} className="w-full justify-center rounded-xl" />
        <p className="text-xs leading-relaxed text-ink-faint">Mark it once the stage 1 log prints.</p>
      </div>
    </div>
  );

  const bottomDock = (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[var(--instrument-bg)] text-[#e4ecf9] dark:bg-[#050914]">
      <div className="flex h-10 items-center justify-between gap-3 px-4 font-mono text-xs sm:px-5">
        <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-white">
          <Terminal className="size-3.5 shrink-0 text-sun" aria-hidden />
          <span className="truncate">$ ./cppatlas submit</span>
        </span>
        <span className="hidden truncate text-white/65 sm:inline">
          Setup · clone the template, submit once, commit .cppatlas.json
        </span>
      </div>
    </div>
  );

  return (
    <CourseRailShell
      challenge={challenge}
      activeStageSlug="setup"
      activeLabel="Setup"
      rightRail={rightRail}
      bottomDock={bottomDock}
    >
      <header className="sunlight sunlight-banner relative isolate overflow-hidden rounded-[var(--radius-window)] border border-line p-6 sm:p-7">
        <div
          aria-hidden
          className="dapple pointer-events-none absolute top-[-6rem] right-[-5rem] h-[15rem] w-[20rem] opacity-25"
        />
        <div className="relative z-10 space-y-4">
          <div className="flex flex-wrap items-center gap-2.5 text-sm">
            <span className="font-medium text-ink-soft">Before stage 1</span>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
                isDone
                  ? "border border-[color:var(--right)]/25 bg-right-wash text-[color:var(--right)]"
                  : "bg-ink text-paper"
              )}
            >
              {isDone ? "Completed" : "Start here"}
            </span>
          </div>
          <h1 className="font-display text-[clamp(2rem,4vw,2.75rem)] leading-[1.06] font-[500] tracking-[-0.03em] text-ink text-balance">
            Nail the setup
          </h1>
          <p className="max-w-[60ch] text-[1.08rem] leading-relaxed text-ink-soft">
            Get your copy of the template, a working <code className="font-mono text-[0.92em] text-ink">./cppatlas submit</code>{" "}
            loop and graded pushes before you write any C++.
          </p>
        </div>
      </header>

      <div className="mt-8 [&_.prose-atlas>*:first-child]:mt-0">{children}</div>

      <nav aria-label="Adjacent pages" className="mt-12 grid gap-4 border-t border-line pt-8 sm:grid-cols-2">
        <Link href={`/build/${challenge.slug}`} className={adjacentLink}>
          <span className="inline-flex items-center gap-1.5 text-xs text-ink-faint">
            <ArrowLeft className="size-3.5" aria-hidden />
            <span>Overview</span>
          </span>
          <div className={adjacentTitle}>About this challenge</div>
        </Link>
        {first ? (
          <Link href={`/build/${challenge.slug}/${first.slug}`} className={`${adjacentLink} sm:text-right`}>
            <span className="inline-flex items-center gap-1.5 text-xs text-ink-faint sm:justify-end">
              <span>Next stage</span>
              <ArrowRight className="size-3.5" aria-hidden />
            </span>
            <div className={adjacentTitle}>
              {first.number}. {first.title}
            </div>
          </Link>
        ) : null}
      </nav>
    </CourseRailShell>
  );
}
