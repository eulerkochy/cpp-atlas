"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronRight, Eye, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const normalize = (s: string) =>
  s
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.trim().replace(/\s+/g, " "))
    .join("\n")
    .trim();

/**
 * Footer of a runnable article snippet: the reader writes down what they think the
 * program prints, then reveals the output recorded by scripts/build-snippet-facts.mjs.
 */
export function PredictOutput({
  output,
  compilers,
}: {
  output: string;
  /** e.g. "GCC 16.2.0 and Clang 21.1.2" */
  compilers?: string;
}) {
  const [open, setOpen] = useState(false);
  const [guess, setGuess] = useState("");
  const [revealed, setRevealed] = useState(false);
  const fieldId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const predicting = open && !revealed;

  // Blur the snippet's comments while predicting: they often say what it prints.
  useEffect(() => {
    const block = rootRef.current?.parentElement;
    if (!block) return;
    if (predicting) block.setAttribute("data-predicting", "");
    else block.removeAttribute("data-predicting");
    return () => block.removeAttribute("data-predicting");
  }, [predicting]);

  const verdict = !revealed
    ? null
    : !guess.trim()
      ? "none"
      : normalize(guess) === normalize(output)
        ? "match"
        : "differs";

  if (!open) {
    return (
      <div ref={rootRef}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex w-full cursor-pointer items-center gap-2 border-t border-line bg-paper/60 px-4 py-2 text-left font-sans text-xs font-medium text-ink-soft transition-colors hover:bg-sun-wash/50 hover:text-ink"
        >
          <Terminal className="size-3.5" aria-hidden />
          <span>Predict the output</span>
          <ChevronRight className="ml-auto size-3.5" aria-hidden />
        </button>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      className="space-y-3 border-t border-line bg-paper/60 px-4 py-3.5 font-sans"
    >
      {!revealed ? (
        <>
          <label
            htmlFor={fieldId}
            className="block text-xs font-medium text-ink-soft"
          >
            What does this program print? Comments are hidden until you reveal.
          </label>
          <Textarea
            id={fieldId}
            value={guess}
            onChange={(e) => setGuess(e.target.value)}
            rows={Math.min(8, Math.max(2, output.split("\n").length))}
            spellCheck={false}
            placeholder="Your prediction"
            className="font-mono text-[0.82rem]"
          />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setRevealed(true)}
              className="cursor-pointer"
            >
              <Eye className="size-3.5" aria-hidden />
              Just show me
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!guess.trim()}
              onClick={() => setRevealed(true)}
              className="cursor-pointer"
            >
              Reveal output
            </Button>
          </div>
        </>
      ) : (
        <div aria-live="polite" className="space-y-2">
          {verdict === "match" ? (
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-[color:var(--right)]">
              <Check className="size-4" aria-hidden />
              Exactly right.
            </p>
          ) : verdict === "differs" ? (
            <p className="text-sm font-semibold text-wrong">
              Not quite. Compare your prediction with the real output.
            </p>
          ) : null}
          <div
            className={cn(
              "grid gap-3",
              verdict === "differs" && "sm:grid-cols-2"
            )}
          >
            {verdict === "differs" ? (
              <figure className="min-w-0 space-y-1">
                <figcaption className="text-[11px] font-medium uppercase tracking-[0.12em] text-ink-faint">
                  You predicted
                </figcaption>
                <pre className="m-0 overflow-x-auto rounded-lg border border-wrong/30 bg-wrong-wash/50 px-3 py-2 font-mono text-[0.8rem] leading-[1.6] text-ink">
                  {guess.replace(/\s+$/, "")}
                </pre>
              </figure>
            ) : null}
            <figure className="min-w-0 space-y-1">
              <figcaption className="text-[11px] font-medium uppercase tracking-[0.12em] text-ink-faint">
                Output
              </figcaption>
              <pre className="m-0 overflow-x-auto rounded-lg border border-line bg-paper-sunk px-3 py-2 font-mono text-[0.8rem] leading-[1.6] text-ink">
                {output}
              </pre>
            </figure>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {compilers ? (
              <p className="text-[11px] text-ink-faint">
                Same output from {compilers}, at -O0 and -O2.
              </p>
            ) : (
              <span />
            )}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setRevealed(false);
                setGuess("");
              }}
              className="cursor-pointer"
            >
              Try again
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
