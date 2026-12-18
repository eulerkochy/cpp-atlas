"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Headphones,
  Sparkles,
} from "lucide-react";
import {
  ChatGptIcon,
  ClaudeIcon,
  GeminiIcon,
  GoogleIcon,
  NotebookLmIcon,
} from "@/components/AiBrandIcons";
import { useGeminiTutor } from "@/components/GeminiTutorDrawer";
import { useStudyWorkbench } from "@/components/StudyWorkbenchContext";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useGoogleNotebook } from "@/components/GoogleNotebookProvider";
import { resolveBestPublicNotebookUrl } from "@/data/notebooks";
import {
  getCachedMarkdown,
  openExternalAiPage,
  prefetchMarkdown,
} from "@/lib/ai-client";
import {
  buildStudioHref,
  contextToSourceRef,
  type AiPageContext,
} from "@/lib/ai-links";

function useMarkdownClipboard(endpoint: string) {
  const [state, setState] = useState<"idle" | "done" | "error">("idle");

  const copyMarkdown = async () => {
    try {
      const cached = getCachedMarkdown(endpoint);
      let text = cached;
      if (text === null) {
        const res = await fetch(endpoint);
        if (!res.ok) throw new Error("Failed");
        text = await res.text();
      }
      await navigator.clipboard.writeText(text);
      setState("done");
    } catch {
      setState("error");
    }
    window.setTimeout(() => setState("idle"), 1800);
  };

  return { state, copyMarkdown };
}

function useExternalAiLaunchers(context: AiPageContext) {
  const [pendingTarget, setPendingTarget] = useState<
    "chatgpt" | "claude" | null
  >(null);
  const [copiedTarget, setCopiedTarget] = useState<"chatgpt" | "claude" | null>(
    null
  );
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const warm = () => {
    void prefetchMarkdown(context.markdownEndpoint);
  };

  const launch = async (target: "chatgpt" | "claude") => {
    if (pendingTarget) return;
    const needsFetch = getCachedMarkdown(context.markdownEndpoint) === null;
    if (needsFetch) {
      setPendingTarget(target);
    }
    try {
      const res = await openExternalAiPage(target, context);
      if (res.copiedFull && res.truncated) {
        setCopiedTarget(target);
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
        }
        timerRef.current = window.setTimeout(() => {
          setCopiedTarget(null);
          timerRef.current = null;
        }, 2200);
      }
    } finally {
      if (needsFetch) {
        setPendingTarget(null);
      }
    }
  };

  return { pendingTarget, copiedTarget, warm, launch };
}

function readSelectionOrCached(cached: string): string {
  if (typeof window !== "undefined") {
    const live = window.getSelection()?.toString().trim() ?? "";
    if (live.length >= 2) return live.slice(0, 2000);
  }
  return cached.trim();
}

export function PageAiHeaderBar({ context }: { context: AiPageContext }) {
  const { openTutor } = useGeminiTutor();
  const { activeSelection } = useStudyWorkbench();
  const { connected } = useGoogleNotebook();
  const { state: copyState, copyMarkdown } = useMarkdownClipboard(
    context.markdownEndpoint
  );
  const { pendingTarget, copiedTarget, warm, launch } =
    useExternalAiLaunchers(context);
  const studioHref = buildStudioHref(context);
  const selectedText = readSelectionOrCached(activeSelection);

  // One quiet menu instead of a row of brand buttons; the trigger label
  // reports the outcome of the last action, since the menu closes on click.
  const status = pendingTarget
    ? "Opening…"
    : copiedTarget
      ? "Full .md copied"
      : copyState === "done"
        ? "Copied .md"
        : copyState === "error"
          ? "Copy failed"
          : null;
  const itemClass =
    "cursor-pointer rounded-xl px-2.5 py-2 text-xs text-ink focus:bg-ink/5 focus:text-ink";

  const launchWithSelection = (target: "chatgpt" | "claude") => {
    const sel = readSelectionOrCached(activeSelection);
    if (sel) {
      void openExternalAiPage(target, context, sel);
      return;
    }
    void launch(target);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        onMouseDown={(e) => e.preventDefault()}
        onMouseEnter={warm}
        onFocus={warm}
        className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-paper-raised px-3 text-xs font-medium text-ink-soft transition-colors outline-none hover:border-ink/40 hover:text-ink"
      >
        <Sparkles className="size-3.5" aria-hidden />
        <span>
          {status ?? (selectedText ? "Ask AI (selection)" : "Ask AI")}
        </span>
        <ChevronDown className="size-3" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={6}
        className="w-60 rounded-2xl border border-line bg-paper-raised p-1.5 text-ink-body shadow-[var(--shadow-float)] ring-0"
      >
        <DropdownMenuItem
          onClick={() =>
            openTutor(context, undefined, {
              selectedText: readSelectionOrCached(activeSelection) || undefined,
            })
          }
          className={itemClass}
        >
          <GeminiIcon className="size-3.5" />
          <span>
            {selectedText
              ? "Ask Gemini about selection"
              : "Ask Gemini on this page"}
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => launchWithSelection("chatgpt")}
          className={itemClass}
        >
          <ChatGptIcon className="size-3.5" />
          <span>Open in ChatGPT</span>
          <ExternalLink className="ml-auto size-3 text-ink-faint" aria-hidden />
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => launchWithSelection("claude")}
          className={itemClass}
        >
          <ClaudeIcon className="size-3.5" />
          <span>Open in Claude</span>
          <ExternalLink className="ml-auto size-3 text-ink-faint" aria-hidden />
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href={studioHref} />} className={itemClass}>
          <NotebookLmIcon className="size-3.5" />
          <span>NotebookLM</span>
          {connected ? (
            <span
              aria-label="Google NotebookLM connected"
              className="ml-auto size-1.5 rounded-full bg-[color:var(--right)]"
            />
          ) : null}
        </DropdownMenuItem>
        <DropdownMenuSeparator className="my-1 bg-line" />
        <DropdownMenuItem onClick={() => void copyMarkdown()} className={itemClass}>
          {copyState === "done" ? (
            <Check className="size-3.5 text-[color:var(--right)]" aria-hidden />
          ) : (
            <Copy className="size-3.5" aria-hidden />
          )}
          <span>Copy page as .md</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function PageAiRailWidget({ context }: { context: AiPageContext }) {
  const { openTutor } = useGeminiTutor();
  const { activeSelection } = useStudyWorkbench();
  const { connected, user, openPushDialog } = useGoogleNotebook();
  const { state: copyState, copyMarkdown } = useMarkdownClipboard(
    context.markdownEndpoint
  );
  const { pendingTarget, copiedTarget, warm, launch } =
    useExternalAiLaunchers(context);
  const selectedText = readSelectionOrCached(activeSelection);

  const studioAudioHref = buildStudioHref(context, "audio");
  const publicNotebookUrl = resolveBestPublicNotebookUrl(context.trackId);

  const handleOpenPush = () => {
    openPushDialog({
      sources: [contextToSourceRef(context)],
      defaultTitle: `${context.title} — C++ Atlas`,
      includeQuizAnswers: true,
    });
  };

  return (
    <div className="space-y-3 border-t border-line pt-6">
      <div className="space-y-1">
        <p className="font-medium text-ink">AI &amp; NotebookLM</p>
        <p className="text-xs leading-relaxed text-ink-soft">
          Grounded Q&amp;A, two-host Audio Overviews, or ask an external model.
        </p>
      </div>

      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() =>
          openTutor(context, undefined, {
            selectedText: readSelectionOrCached(activeSelection) || undefined,
          })
        }
        className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-full border border-ink/15 bg-sun-wash px-3.5 text-xs font-medium text-ink transition-colors hover:brightness-95 cursor-pointer"
      >
        <GeminiIcon className="size-3.5" />
        <span>
          {selectedText
            ? "Ask Gemini about selection"
            : "Ask Gemini on this page"}
        </span>
      </button>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onMouseEnter={warm}
          onFocus={warm}
          onClick={() => {
            const sel = readSelectionOrCached(activeSelection);
            if (sel) {
              void openExternalAiPage("chatgpt", context, sel);
            } else {
              void launch("chatgpt");
            }
          }}
          className="inline-flex h-7 items-center justify-center gap-1.5 rounded-full border border-line-strong bg-paper-raised px-2.5 text-xs font-medium text-ink transition-colors hover:border-ink/40 cursor-pointer"
        >
          <ChatGptIcon className="size-3" />
          <span>
            {pendingTarget === "chatgpt"
              ? "Opening…"
              : copiedTarget === "chatgpt"
                ? "Full .md copied"
                : "ChatGPT"}
          </span>
          <ExternalLink className="size-2.5 text-ink-faint" aria-hidden />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onMouseEnter={warm}
          onFocus={warm}
          onClick={() => {
            const sel = readSelectionOrCached(activeSelection);
            if (sel) {
              void openExternalAiPage("claude", context, sel);
            } else {
              void launch("claude");
            }
          }}
          className="inline-flex h-7 items-center justify-center gap-1.5 rounded-full border border-line-strong bg-paper-raised px-2.5 text-xs font-medium text-ink transition-colors hover:border-ink/40 cursor-pointer"
        >
          <ClaudeIcon className="size-3" />
          <span>
            {pendingTarget === "claude"
              ? "Opening…"
              : copiedTarget === "claude"
                ? "Full .md copied"
                : "Claude"}
          </span>
          <ExternalLink className="size-2.5 text-ink-faint" aria-hidden />
        </button>
      </div>

      <div className="space-y-1.5">
        <button
          type="button"
          onClick={handleOpenPush}
          className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-full bg-ink px-3 text-xs font-medium text-paper transition-colors hover:bg-ink/85 cursor-pointer"
        >
          {connected ? (
            <NotebookLmIcon className="size-3.5" />
          ) : (
            <GoogleIcon className="size-3.5" />
          )}
          <span>Send to my NotebookLM</span>
          {connected && user ? (
            <span
              aria-hidden
              className="size-1.5 rounded-full bg-[color:var(--right)]"
            />
          ) : null}
        </button>

        <Link
          href={studioAudioHref}
          className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-full border border-line-strong bg-paper-raised px-3 text-xs font-medium text-ink transition-colors hover:border-ink/40"
        >
          <Headphones className="size-3.5" aria-hidden />
          <span>Audio Overview &amp; Studio</span>
        </Link>

        {publicNotebookUrl ? (
          <a
            href={publicNotebookUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-7 w-full items-center justify-center gap-1.5 rounded-full border border-line bg-paper px-3 text-xs font-medium text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
          >
            <NotebookLmIcon className="size-3" />
            <span>Public NotebookLM</span>
            <ExternalLink className="size-2.5" aria-hidden />
          </a>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-2.5 text-[11px] text-ink-faint">
        <button
          type="button"
          onMouseEnter={warm}
          onFocus={warm}
          onClick={copyMarkdown}
          className="hover:text-ink cursor-pointer"
        >
          {copyState === "done"
            ? "Copied .md"
            : copyState === "error"
              ? "Copy failed"
              : "Copy .md"}
        </button>
        <span aria-hidden>·</span>
        <a
          href={`${context.markdownEndpoint}?download=1`}
          className="hover:text-ink"
        >
          Download .md
        </a>
        <span aria-hidden>·</span>
        <a href={context.markdownEndpoint} className="hover:text-ink">
          Plain text
        </a>
      </div>
    </div>
  );
}
