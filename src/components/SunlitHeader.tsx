import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const MAX_WIDTH_CLASS = {
  "6xl": "max-w-6xl",
  "7xl": "max-w-7xl",
  measure: "max-w-[var(--measure)]",
} as const;

export function SunlitHeader({
  children,
  maxWidth = "6xl",
  compact = false,
  className,
  innerClassName,
}: {
  children: ReactNode;
  maxWidth?: keyof typeof MAX_WIDTH_CLASS;
  compact?: boolean;
  className?: string;
  innerClassName?: string;
}) {
  return (
    <header className={cn("sunlight sunlight-banner relative isolate overflow-hidden", className)}>
      <div
        aria-hidden
        className="dapple pointer-events-none absolute top-[-10rem] left-[-6rem] h-[22rem] w-[28rem] opacity-30"
      />
      <div
        aria-hidden
        className="dapple pointer-events-none absolute top-[-6rem] right-[-8rem] h-[18rem] w-[26rem] opacity-20"
      />
      <div
        className={cn(
          "relative z-10 mx-auto px-4 sm:px-6",
          MAX_WIDTH_CLASS[maxWidth],
          compact ? "pt-26 pb-16 sm:pt-32 sm:pb-20" : "pt-28 pb-18 sm:pt-36 sm:pb-22",
          innerClassName
        )}
      >
        {children}
      </div>
      <div aria-hidden className="page-arc pointer-events-none absolute" />
    </header>
  );
}
