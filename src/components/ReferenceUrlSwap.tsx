"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeftRight, Check, Copy } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ReferencePreset {
  label: string;
  path: string;
}

const PRESETS: ReferencePreset[] = [
  { label: "std::vector", path: "/w/cpp/container/vector" },
  { label: "std::move", path: "/w/cpp/utility/move" },
  { label: "std::shared_ptr", path: "/w/cpp/memory/shared_ptr" },
  { label: "Value categories", path: "/w/cpp/language/value_category" },
];

const SHORTCUT_URL = "https://cppatlas.com/explore?q=%s";

export function ReferenceUrlSwap() {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [useAtlasHost, setUseAtlasHost] = useState(true);
  const [copied, setCopied] = useState(false);

  const selected = PRESETS[selectedIndex] ?? PRESETS[0];
  const activeHost = useAtlasHost ? "cppatlas.com" : "en.cppreference.com";

  async function copyShortcut() {
    try {
      await navigator.clipboard.writeText(SHORTCUT_URL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="mx-auto mt-8 max-w-2xl rounded-[var(--radius-window)] border border-line bg-paper-raised p-4 text-left shadow-window sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Preset reference pages"
        >
          {PRESETS.map((preset, idx) => {
            const active = idx === selectedIndex;
            return (
              <button
                key={preset.path}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedIndex(idx)}
                className={cn(
                  "cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                  active
                    ? "border-ink bg-ink text-paper"
                    : "border-line bg-paper text-ink-soft hover:border-line-strong hover:text-ink"
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div
          className="inline-flex items-center rounded-full border border-line bg-paper p-0.5 text-xs"
          role="group"
          aria-label="Reference host"
        >
          <button
            type="button"
            aria-pressed={useAtlasHost}
            onClick={() => setUseAtlasHost(true)}
            className={cn(
              "cursor-pointer rounded-full px-2.5 py-1 font-mono transition-colors",
              useAtlasHost
                ? "bg-sun font-semibold text-[color:var(--on-sun)]"
                : "text-ink-soft hover:text-ink"
            )}
          >
            cppatlas.com
          </button>
          <button
            type="button"
            aria-pressed={!useAtlasHost}
            onClick={() => setUseAtlasHost(false)}
            className={cn(
              "cursor-pointer rounded-full px-2.5 py-1 font-mono transition-colors",
              !useAtlasHost
                ? "bg-ink font-semibold text-paper"
                : "text-ink-soft hover:text-ink"
            )}
          >
            en.cppreference.com
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line-strong bg-paper px-3.5 py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto font-mono text-[0.84rem] sm:text-sm">
          <span className="shrink-0 text-ink-faint">https://</span>
          <button
            type="button"
            onClick={() => setUseAtlasHost((v) => !v)}
            title="Toggle between cppatlas.com and en.cppreference.com"
            className={cn(
              "inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold transition-colors",
              useAtlasHost
                ? "bg-sun/25 text-ink ring-1 ring-sun/60 dark:bg-sun dark:text-[color:var(--on-sun)]"
                : "bg-paper-sunk text-ink-soft ring-1 ring-line"
            )}
          >
            <span>{activeHost}</span>
            <ArrowLeftRight className="size-3 opacity-70" aria-hidden />
          </button>
          <span className="truncate text-ink">{selected.path}</span>
        </div>

        <Link
          href={selected.path}
          className={cn(buttonVariants({ size: "sm" }), "shrink-0")}
        >
          Open page
        </Link>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <div className="min-w-0 space-y-0.5">
          <div className="text-xs text-ink-soft">
            Add keyword{" "}
            <code className="rounded border border-line bg-paper px-1.5 py-0.5 font-mono text-[11px] text-ink">
              cpp
            </code>{" "}
            in Chrome, Firefox, or Arc
          </div>
          <div className="truncate font-mono text-xs text-ink">
            {SHORTCUT_URL}
          </div>
        </div>

        <button
          type="button"
          onClick={copyShortcut}
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "cursor-pointer"
          )}
        >
          {copied ? (
            <>
              <Check className="size-3.5 text-[var(--right)]" aria-hidden />
              Copied
            </>
          ) : (
            <>
              <Copy className="size-3.5" aria-hidden />
              Copy URL
            </>
          )}
        </button>
      </div>
    </div>
  );
}
