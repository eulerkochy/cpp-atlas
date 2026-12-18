import Image from "next/image";
import type { CastMember } from "@/data/cpp-cast";
import { cn } from "@/lib/utils";

export type CastCameoMood = "idle" | "explain" | "aha" | "warn" | "cheer";

const SIZE_MAP = {
  xs: { box: "size-9 rounded-xl p-0.5", img: 72 },
  sm: { box: "size-11 rounded-2xl p-1", img: 88 },
  md: { box: "size-14 rounded-2xl p-1", img: 112 },
} as const;

const MOOD_ANIMATION: Record<CastCameoMood, string> = {
  idle: "animate-cast-idle",
  explain: "animate-cast-talk",
  aha: "animate-cast-aha",
  warn: "animate-cast-warn",
  cheer: "animate-cast-cheer",
};

/**
 * Server- and client-compatible miniature C++ legend medallion.
 * Uses a warm sketchbook paper backdrop so black-ink stick figures stay crisp
 * in both light and dark modes.
 */
export function CastCameo({
  member,
  size = "sm",
  mood = "idle",
  className,
}: {
  member: CastMember;
  size?: keyof typeof SIZE_MAP;
  mood?: CastCameoMood;
  className?: string;
}) {
  const { box, img } = SIZE_MAP[size];

  return (
    <span
      title={`${member.name} — ${member.role}`}
      className={cn(
        "inline-flex shrink-0 items-center justify-center border border-line bg-[#fbfaf6] dark:bg-[#f4f0e4] shadow-xs",
        box,
        className
      )}
    >
      <Image
        src={member.image}
        alt={member.name}
        width={img}
        height={img}
        className={cn(
          "size-full object-contain select-none",
          MOOD_ANIMATION[mood]
        )}
      />
    </span>
  );
}
