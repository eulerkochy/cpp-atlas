"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type KeyboardEvent } from "react";
import { ArrowLeft, ArrowRight, Shuffle } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { CPP_CAST } from "@/data/cpp-cast";
import { highlightCppCode } from "@/lib/cpp-highlight";
import { cn } from "@/lib/utils";

/**
 * Open editorial Field-Guide Specimen Spread: 20 miniature ink mascots
 * standing across four sketchbook shelves on the left, paired with a live
 * code & topic inspector on the right.
 */
export function HomeGuideAtlas() {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const active = CPP_CAST[selectedIndex];

  const rows = [
    CPP_CAST.slice(0, 5),
    CPP_CAST.slice(5, 10),
    CPP_CAST.slice(10, 15),
    CPP_CAST.slice(15, 20),
  ];

  const stepBy = (delta: number) => {
    setSelectedIndex((prev) => (prev + delta + CPP_CAST.length) % CPP_CAST.length);
  };

  const jumpRandom = () => {
    setSelectedIndex((prev) => (prev + 7) % CPP_CAST.length);
  };

  const onTrayKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      stepBy(1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      stepBy(-1);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      stepBy(5);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      stepBy(-5);
    }
  };

  return (
    <div className="overflow-hidden rounded-[var(--radius-window)] border border-line bg-paper-raised shadow-[var(--shadow-window)]">
      <div className="grid lg:grid-cols-[minmax(0,1.42fr)_minmax(0,1fr)]">
        {/* Left: Sketchbook Specimen Tray (4 shelves x 5 miniature sprites) */}
        <div
          onKeyDown={onTrayKeyDown}
          className="divide-y divide-black/10 border-b border-line bg-[#fbfaf6] text-[#111111] dark:bg-[#f4f0e4] lg:border-r lg:border-b-0"
        >
          {rows.map((shelf, shelfIdx) => (
            <div
              key={shelfIdx}
              className="grid grid-cols-5 gap-1 px-3 pt-4 pb-3 sm:gap-2 sm:px-6"
            >
              {shelf.map((member, colIdx) => {
                const index = shelfIdx * 5 + colIdx;
                const selected = index === selectedIndex;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => setSelectedIndex(index)}
                    aria-pressed={selected}
                    title={`${member.name} — ${member.role}`}
                    className={cn(
                      "group flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl px-1 py-2 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]",
                      selected
                        ? "-translate-y-0.5 bg-[#ffc93a]/35 ring-1 ring-[#f0a800]/60"
                        : "hover:bg-black/[0.04]"
                    )}
                  >
                    <span
                      className={cn(
                        "block size-11 sm:size-14 transition-transform duration-150",
                        selected
                          ? "animate-cast-aha scale-105"
                          : "animate-cast-idle group-hover:scale-105"
                      )}
                    >
                      <Image
                        src={member.image}
                        alt={member.name}
                        width={112}
                        height={112}
                        className="size-full object-contain select-none"
                      />
                    </span>
                    <span
                      className={cn(
                        "max-w-full truncate text-[11px] leading-none tracking-[-0.01em]",
                        selected
                          ? "font-semibold text-[#000000]"
                          : "font-medium text-[#000000]/70"
                      )}
                    >
                      {member.name}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Right: Active Guide Inspector */}
        <div className="flex flex-col justify-between gap-6 bg-paper-raised p-6 sm:p-8">
          <div className="space-y-5">
            <div className="flex items-start gap-4">
              <div className="flex size-22 shrink-0 items-center justify-center rounded-2xl border border-line-strong bg-[#fbfaf6] p-1.5 shadow-xs ring-2 ring-sun/45 dark:bg-[#f4f0e4]">
                <span key={active.id} className="block size-full animate-cast-talk">
                  <Image
                    src={active.image}
                    alt={active.name}
                    width={144}
                    height={144}
                    className="size-full object-contain select-none"
                  />
                </span>
              </div>

              <div className="min-w-0 space-y-1 pt-0.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-display text-2xl font-[450] tracking-[-0.02em] text-ink">
                    {active.name}
                  </h3>
                  <span className="font-mono text-xs text-ink-faint tabular-nums">
                    {selectedIndex + 1} / {CPP_CAST.length}
                  </span>
                </div>
                <p className="text-sm font-medium text-ink-soft">
                  {active.role}
                </p>
                <p className="pt-1 text-[0.95rem] leading-snug text-ink-body">
                  “{active.motto}”
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-line bg-paper">
              <div className="flex items-center justify-between border-b border-line bg-paper-sunk/60 px-3.5 py-1.5 font-mono text-[11px] text-ink-faint">
                <span>mental_model.cpp</span>
                <span>{active.domains[0]}</span>
              </div>
              <pre className="m-0 overflow-x-auto px-4 py-3 font-mono text-[0.82rem] leading-relaxed text-[var(--code-ink)]">
                <code
                  dangerouslySetInnerHTML={{
                    __html: highlightCppCode(active.sampleCode),
                  }}
                />
              </pre>
            </div>
          </div>

          <div className="space-y-4 border-t border-line pt-5">
            <Link
              href={`/topics/${active.topicSlug}`}
              className={cn(
                buttonVariants({ size: "lg" }),
                "w-full justify-between rounded-full"
              )}
            >
              <span className="truncate">Read {active.topicTitle}</span>
              <ArrowRight className="size-4 shrink-0" aria-hidden />
            </Link>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => stepBy(-1)}
                  aria-label="Previous guide"
                  className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full border border-line bg-paper text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
                >
                  <ArrowLeft className="size-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => stepBy(1)}
                  aria-label="Next guide"
                  className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full border border-line bg-paper text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
                >
                  <ArrowRight className="size-3.5" aria-hidden />
                </button>
              </div>

              <button
                type="button"
                onClick={jumpRandom}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-paper px-3 text-xs font-medium text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
              >
                <Shuffle className="size-3" aria-hidden />
                <span>Next spotlight</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
