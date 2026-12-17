"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronUp, Copy, Flag, Terminal } from "lucide-react";
import { CourseRailShell, type RailChallengeInfo } from "@/components/build/CourseRailShell";
import { DifficultyBadge } from "@/components/build/DifficultyBadge";
import { StageDoneButton, useBuildDone } from "@/components/build/StageDone";
import type { BuildStageMeta } from "@/lib/build-challenges";
import { reportErrorHref } from "@/lib/report-error";
import { cn } from "@/lib/utils";

const adjacentLink =
  "group rounded-xl border border-line bg-paper-raised p-4 transition-colors hover:border-line-strong";
const adjacentTitle =
  "mt-1 font-display text-base font-[500] text-ink decoration-sun decoration-2 underline-offset-4 group-hover:underline";

export function StageWorkspace({
  challenge,
  stage,
  prev,
  next,
  children,
}: {
  challenge: RailChallengeInfo;
  stage: BuildStageMeta;
  prev: BuildStageMeta | null;
  next: BuildStageMeta | null;
  children: ReactNode;
}) {
  const { done, hydrated } = useBuildDone();
  const stageDoneId = `${challenge.slug}/${stage.slug}`;
  const isCompleted = hydrated && done.has(stageDoneId);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [dockHint, setDockHint] = useState<string>("");

  function copyText(text: string, key: string, hint?: string) {
    try {
      void navigator.clipboard.writeText(text);
    } catch {
      // ignore clipboard restrictions
    }
    setCopiedKey(key);
    if (hint) setDockHint(hint);
    setTimeout(() => {
      setCopiedKey((cur) => (cur === key ? null : cur));
    }, 1800);
  }

  const submitCmd = "./cppatlas submit";
  const submitOnlyCmd = `./cppatlas submit --only ${stage.number}`;
  const testStageCmd = `./cppatlas test ${stage.number}`;

  // ---------------------------------------------------------------- right rail
  const rightRail = (
    <div className="space-y-6">
      <div className="space-y-2.5">
        <button
          type="button"
          onClick={() => copyText(submitCmd, "submit-cmd", `Copied "${submitCmd}" — run inside your cloned repo.`)}
          className="flex h-11 w-full cursor-pointer items-center justify-between rounded-xl bg-ink px-4 text-sm font-medium text-paper transition-opacity hover:opacity-90"
        >
          <span>{copiedKey === "submit-cmd" ? "Copied ./cppatlas submit" : `Submit stage ${stage.number}`}</span>
          {copiedKey === "submit-cmd" ? (
            <Check className="size-4" aria-hidden />
          ) : (
            <Copy className="size-3.5 opacity-80" aria-hidden />
          )}
        </button>

        <button
          type="button"
          onClick={() =>
            copyText(submitOnlyCmd, "submit-only-cmd", `Copied "${submitOnlyCmd}" — grades only stage ${stage.number}.`)
          }
          className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-line-strong bg-paper-raised px-4 text-sm font-medium text-ink transition-colors hover:border-ink"
        >
          {copiedKey === "submit-only-cmd" ? <Check className="size-3.5" aria-hidden /> : null}
          <span>{copiedKey === "submit-only-cmd" ? `Copied ${submitOnlyCmd}` : `Run stage ${stage.number} only`}</span>
        </button>

        <p className="text-xs leading-relaxed text-ink-soft">
          Clone the template repo and run{" "}
          <code className="font-mono text-[0.92em] text-ink">./cppatlas submit</code>. Submit grades stages 1 to{" "}
          {stage.number} and advances <code className="font-mono text-[0.92em] text-ink">.cppatlas.json</code> on pass.
        </p>
      </div>

      <div className="space-y-3 border-t border-line pt-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Tests</h2>
          <span className="text-xs text-ink-soft tabular-nums">{stage.tests.length} cases</span>
        </div>

        <ul className="space-y-2">
          {stage.tests.map((testName) => {
            const showDone = isCompleted;
            return (
              <li key={testName} className="flex items-start gap-2.5 text-[0.8125rem] leading-snug">
                <span
                  aria-hidden
                  className={cn(
                    "mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full border",
                    showDone
                      ? "border-[color:var(--right)] bg-[color:var(--right)] text-paper dark:text-[#07150f]"
                      : "border-line-strong bg-transparent"
                  )}
                >
                  {showDone ? <Check className="size-2.5" strokeWidth={3} /> : null}
                </span>
                <span className={cn("min-w-0", showDone ? "text-ink" : "text-ink-soft")}>
                  {testName}
                </span>
              </li>
            );
          })}
        </ul>

        <p className="text-xs leading-relaxed text-ink-faint">
          Defined in {stage.testFile}. Run ./cppatlas submit or {testStageCmd} locally.
        </p>
      </div>

      <div className="space-y-3 border-t border-line pt-5">
        <StageDoneButton id={stageDoneId} className="w-full justify-center rounded-xl" />
      </div>

      {stage.atlasTopics.length > 0 ? (
        <div className="space-y-2.5 border-t border-line pt-5 text-sm">
          <p className="text-xs font-semibold text-ink">Read on the Atlas</p>
          <ul className="space-y-1.5">
            {stage.atlasTopics.map((t) => (
              <li key={t.slug}>
                <Link
                  href={`/topics/${t.slug}`}
                  className="text-xs text-ink-soft underline decoration-line-strong underline-offset-3 hover:text-ink hover:decoration-ink"
                >
                  {t.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );

  // --------------------------------------------------------------- bottom dock
  const dockSummary = dockHint || `Template repo · ${stage.testFile} · git push runs cppatlas / ${challenge.slug}`;

  const bottomDock = (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[var(--instrument-bg)] text-[#e4ecf9] dark:bg-[#050914]">
      {consoleOpen ? (
        <div className="border-b border-white/10 bg-[var(--instrument-surface)] px-4 py-3 sm:px-6">
          <div className="mx-auto max-w-6xl space-y-3">
          <div className="grid gap-3 font-mono text-xs md:grid-cols-2">
            <div className="space-y-1.5 rounded-lg border border-white/10 bg-black/25 p-3">
              <div className="text-[11px] text-white/55">1. Grade remotely (or test locally)</div>
              <div className="flex items-center justify-between gap-2 text-white">
                <code>{submitCmd}</code>
                <button
                  type="button"
                  onClick={() => copyText(submitCmd, "dock-submit")}
                  className="cursor-pointer rounded border border-white/15 px-2 py-0.5 text-[11px] text-white/80 hover:bg-white/10"
                >
                  {copiedKey === "dock-submit" ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 text-white/85">
                <code>{submitOnlyCmd}</code>
                <button
                  type="button"
                  onClick={() => copyText(submitOnlyCmd, "dock-submit-only")}
                  className="cursor-pointer rounded border border-white/15 px-2 py-0.5 text-[11px] text-white/80 hover:bg-white/10"
                >
                  {copiedKey === "dock-submit-only" ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 text-white/75">
                <code>{testStageCmd}</code>
                <button
                  type="button"
                  onClick={() => copyText(testStageCmd, "dock-test")}
                  className="cursor-pointer rounded border border-white/15 px-2 py-0.5 text-[11px] text-white/80 hover:bg-white/10"
                >
                  {copiedKey === "dock-test" ? "Copied" : "Copy"}
                </button>
              </div>
              {challenge.slug === "chess" && stage.number === 3 ? (
                <div className="flex items-center justify-between gap-2 text-sun">
                  <code>./cppatlas bench</code>
                  <button
                    type="button"
                    onClick={() => copyText("./cppatlas bench", "dock-bench")}
                    className="cursor-pointer rounded border border-white/15 px-2 py-0.5 text-[11px] text-white/80 hover:bg-white/10"
                  >
                    {copiedKey === "dock-bench" ? "Copied" : "Copy"}
                  </button>
                </div>
              ) : null}
            </div>

            <div className="space-y-1.5 rounded-lg border border-white/10 bg-black/25 p-3">
              <div className="text-[11px] text-white/55">
                2. Or push with .cppatlas.json at stage {stage.number} (c-atlas-grader GitHub App)
              </div>
              <div className="flex items-center justify-between gap-2 text-white">
                <code className="truncate">
                  git add -A &amp;&amp; git commit -m &quot;stage {stage.number}&quot; &amp;&amp; git push
                </code>
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      `git add -A && git commit -m "stage ${stage.number}" && git push`,
                      "dock-push"
                    )
                  }
                  className="shrink-0 cursor-pointer rounded border border-white/15 px-2 py-0.5 text-[11px] text-white/80 hover:bg-white/10"
                >
                  {copiedKey === "dock-push" ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="text-[11px] text-white/55">
                Checks run automatically on GitHub under <span className="text-white/85">cppatlas / {challenge.slug}</span>.
              </div>
            </div>
          </div>
          </div>
        </div>
      ) : null}

      <div className="flex h-10 items-center justify-between gap-3 px-4 font-mono text-xs sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-white">
            <Terminal className="size-3.5 text-sun" aria-hidden />
            <span>$ {submitCmd}</span>
          </span>
          <span className="hidden truncate text-white/65 sm:inline">{dockSummary}</span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => copyText(submitCmd, "bar-copy")}
            className="hidden cursor-pointer items-center gap-1 rounded border border-white/15 px-2 py-0.5 text-[11px] text-white/80 hover:bg-white/10 sm:inline-flex"
          >
            {copiedKey === "bar-copy" ? <Check className="size-3" aria-hidden /> : <Copy className="size-3" aria-hidden />}
            <span>{copiedKey === "bar-copy" ? "Copied" : "Copy"}</span>
          </button>
          <button
            type="button"
            onClick={() => setConsoleOpen((o) => !o)}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white hover:bg-white/15"
          >
            <span>{consoleOpen ? "Close console" : "Open console"}</span>
            {consoleOpen ? <ChevronDown className="size-3" aria-hidden /> : <ChevronUp className="size-3" aria-hidden />}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <CourseRailShell
      challenge={challenge}
      activeStageSlug={stage.slug}
      activeLabel={stage.title}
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
            <span className="font-medium text-ink-soft tabular-nums">
              Stage {stage.number} of {challenge.stages.length}
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
                isCompleted
                  ? "border border-[color:var(--right)]/25 bg-right-wash text-[color:var(--right)]"
                  : "bg-ink text-paper"
              )}
            >
              {isCompleted ? "Completed" : "In progress"}
            </span>
          </div>

          <h1 className="font-display text-[clamp(2rem,4vw,2.75rem)] leading-[1.06] font-[500] tracking-[-0.03em] text-ink text-balance">
            {stage.title}
          </h1>

          <p className="max-w-[60ch] text-[1.08rem] leading-relaxed text-ink-soft">{stage.summary}</p>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-ink-soft">
            <DifficultyBadge difficulty={stage.difficulty} />
            <span>about {stage.estimate}</span>
            {stage.concepts.map((c) => (
              <span
                key={c}
                className="rounded-[var(--radius-chip)] border border-line bg-paper-sunk px-2 py-0.5 font-mono text-[11px] text-ink-soft"
              >
                {c}
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper-raised px-4 py-2.5 shadow-[0_1px_2px_rgb(0_0_0/0.03)]">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="text-xs font-medium text-ink-soft">You edit</span>
              <code className="truncate font-mono text-[0.84rem] font-medium text-ink">{stage.editFile}</code>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => copyText(stage.editFile, "edit-path")}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong bg-paper-raised px-2.5 text-xs font-medium text-ink transition-colors hover:border-ink"
              >
                {copiedKey === "edit-path" ? <Check className="size-3" aria-hidden /> : <Copy className="size-3" aria-hidden />}
                <span>{copiedKey === "edit-path" ? "Copied" : "Copy path"}</span>
              </button>
              <a
                href={reportErrorHref(
                  `${challenge.title} stage ${stage.number} (${stage.title})`,
                  `/build/${challenge.slug}/${stage.slug}`
                )}
                target="_blank"
                rel="noopener noreferrer"
                title="Report a mistake in this stage or a test that is too strict"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ink-faint transition-colors hover:bg-ink/5 hover:text-ink"
              >
                <Flag className="size-3" aria-hidden />
                <span>Report an error</span>
              </a>
            </div>
          </div>
        </div>
      </header>

      <div className="mt-8 [&_.prose-atlas>*:first-child]:mt-0">{children}</div>

      <nav aria-label="Adjacent stages" className="mt-12 grid gap-4 border-t border-line pt-8 sm:grid-cols-2">
        {prev ? (
          <Link href={`/build/${challenge.slug}/${prev.slug}`} className={adjacentLink}>
            <span className="inline-flex items-center gap-1.5 text-xs text-ink-faint">
              <ArrowLeft className="size-3.5" aria-hidden />
              <span>Previous stage</span>
            </span>
            <div className={adjacentTitle}>
              {prev.number}. {prev.title}
            </div>
          </Link>
        ) : (
          <Link href={`/build/${challenge.slug}/setup`} className={adjacentLink}>
            <span className="inline-flex items-center gap-1.5 text-xs text-ink-faint">
              <ArrowLeft className="size-3.5" aria-hidden />
              <span>Before you start</span>
            </span>
            <div className={adjacentTitle}>Setup</div>
          </Link>
        )}
        {next ? (
          <Link href={`/build/${challenge.slug}/${next.slug}`} className={`${adjacentLink} sm:text-right`}>
            <span className="inline-flex items-center gap-1.5 text-xs text-ink-faint sm:justify-end">
              <span>Next stage</span>
              <ArrowRight className="size-3.5" aria-hidden />
            </span>
            <div className={adjacentTitle}>
              {next.number}. {next.title}
            </div>
          </Link>
        ) : (
          <Link href={`/build/${challenge.slug}`} className={`${adjacentLink} sm:text-right`}>
            <span className="text-xs text-ink-faint">Finished</span>
            <div className={adjacentTitle}>Back to {challenge.title}</div>
          </Link>
        )}
      </nav>
    </CourseRailShell>
  );
}
