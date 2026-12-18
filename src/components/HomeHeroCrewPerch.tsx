"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { CAST_BY_ID, type CastId } from "@/data/cpp-cast";
import { cn } from "@/lib/utils";

const HERO_CREW: readonly CastId[] = [
  "arch",
  "cas",
  "deduce",
  "tick",
  "pipe",
  "coro",
];

/**
 * Six miniature C++ Atlas guides perched along the top edge of the hero's
 * machine instrument window, with an interactive single-line speech bubble.
 */
export function HomeHeroCrewPerch() {
  const [activeId, setActiveId] = useState<CastId>("cas");
  const active = CAST_BY_ID[activeId];

  return (
    <div className="mx-auto mb-3 flex max-w-2xl flex-col items-center gap-2.5">
      <div
        key={active.id}
        className="inline-flex max-w-full flex-wrap items-center justify-center gap-x-2.5 gap-y-1 rounded-full border border-line-strong bg-paper-raised/95 px-4 py-1.5 text-xs shadow-[var(--shadow-float)] backdrop-blur-md animate-in fade-in duration-150"
      >
        <span className="font-semibold text-ink">{active.name}</span>
        <span className="text-ink-body">“{active.motto}”</span>
        <Link
          href={`/topics/${active.topicSlug}`}
          className="inline-flex items-center gap-1 font-medium text-ink underline decoration-sun-deep/80 decoration-2 underline-offset-3 hover:decoration-ink"
        >
          <span>{active.topicTitle}</span>
          <ArrowRight className="size-3" aria-hidden />
        </Link>
      </div>

      <div
        role="group"
        aria-label="Meet six miniature C++ Atlas guides"
        className="flex flex-wrap items-end justify-center gap-2 sm:gap-3"
      >
        {HERO_CREW.map((id) => {
          const member = CAST_BY_ID[id];
          const selected = id === activeId;
          return (
            <button
              key={id}
              type="button"
              onMouseEnter={() => setActiveId(id)}
              onFocus={() => setActiveId(id)}
              onClick={() => setActiveId(id)}
              aria-pressed={selected}
              aria-label={`${member.name}: ${member.role}`}
              className={cn(
                "group relative flex cursor-pointer flex-col items-center gap-1 rounded-2xl border px-2 pt-1.5 pb-1 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                selected
                  ? "-translate-y-1 border-ink/35 bg-[#fbfaf6] shadow-[var(--shadow-float)] ring-2 ring-sun/60"
                  : "border-line bg-[#fbfaf6]/92 opacity-85 hover:-translate-y-0.5 hover:opacity-100"
              )}
            >
              <span
                className={cn(
                  "block size-10 sm:size-12",
                  selected ? "animate-cast-aha" : "animate-cast-idle"
                )}
              >
                <Image
                  src={member.image}
                  alt={member.name}
                  width={96}
                  height={96}
                  className="size-full object-contain select-none"
                />
              </span>
              <span className="text-[10px] font-semibold leading-none text-[#111111]">
                {member.name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
