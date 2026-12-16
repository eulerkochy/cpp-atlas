import { Check, CircleSlash, Scale, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CompilerVerdict, QuizCompilerFacts } from "@/types/topics";

const isReal = (v: CompilerVerdict) => !v.missing && !v.unavailable;

/** GCC and Clang accept different code here, and neither is just missing the feature. */
export function compilersDisagree(f: QuizCompilerFacts): boolean {
  return isReal(f.gcc) && isReal(f.clang) && f.gcc.ok !== f.clang.ok;
}

function Row({ name, v }: { name: string; v: CompilerVerdict }) {
  const status = v.unavailable
    ? "unavailable"
    : v.missing
      ? "missing"
      : v.ok
        ? "ok"
        : "error";
  return (
    <li className="grid grid-cols-[auto_1fr] items-start gap-x-2.5 gap-y-0.5">
      <span
        aria-hidden
        className={cn(
          "mt-0.5 inline-flex size-4.5 items-center justify-center rounded-full",
          status === "ok" && "bg-[var(--right)] text-paper-raised",
          status === "error" && "bg-wrong text-paper-raised",
          (status === "missing" || status === "unavailable") &&
            "bg-paper-sunk text-ink-faint"
        )}
      >
        {status === "ok" ? (
          <Check className="size-3" />
        ) : status === "error" ? (
          <X className="size-3" />
        ) : (
          <CircleSlash className="size-3" />
        )}
      </span>
      <div className="min-w-0">
        <span className="font-medium text-ink">{name}</span>
        <span className="text-ink-soft">
          {status === "ok"
            ? ": compiles"
            : status === "error"
              ? v.line
                ? `: error at line ${v.line}`
                : ": error"
              : status === "missing"
                ? ": does not support this yet"
                : ": a header it needs is not available"}
        </span>
        {status === "error" && v.message ? (
          <code className="mt-0.5 block font-mono text-[0.76rem] leading-snug break-words text-ink-body">
            {v.message}
          </code>
        ) : null}
      </div>
    </li>
  );
}

/**
 * What GCC and Clang actually did with a quiz snippet, shown after the reader answers.
 * Recorded by scripts/build-snippet-facts.mjs; syntax and semantics only, the program is not run.
 */
export function CompilerVerdicts({ facts }: { facts: QuizCompilerFacts }) {
  const disagree = compilersDisagree(facts);
  return (
    <div
      className={cn(
        "space-y-2 rounded-xl border px-3.5 py-3 text-[0.86rem] leading-snug",
        disagree ? "border-sun bg-sun-wash/40" : "border-line bg-paper"
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink-soft">
          What the compilers say
        </span>
        <span className="font-mono text-[11px] text-ink-faint">
          -std={facts.std}
        </span>
        {disagree ? (
          <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-sun px-2 py-0.5 text-[11px] font-semibold text-ink">
            <Scale className="size-3" aria-hidden />
            Compilers disagree
          </span>
        ) : null}
      </div>
      <ul className="space-y-1.5">
        <Row name={`${facts.gccName} (libstdc++)`} v={facts.gcc} />
        <Row name={`${facts.clangName} (libc++)`} v={facts.clang} />
      </ul>
      {disagree ? (
        <p className="text-[0.8rem] text-ink-soft">
          Same code, two verdicts. The explanation above says what the standard
          requires, and whether both compilers are allowed to differ.
        </p>
      ) : null}
    </div>
  );
}
