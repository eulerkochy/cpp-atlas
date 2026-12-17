import Image from "next/image";
import { cn } from "@/lib/utils";

const SIZE_MAP = {
  xs: { cls: "size-5", px: 20 },
  sm: { cls: "size-6", px: 24 },
  md: { cls: "size-8", px: 32 },
  fab: { cls: "size-9", px: 36 },
  lg: { cls: "size-12 sm:size-14", px: 56 },
} as const;

export function SocratesAvatar({
  size = "sm",
  decorative = true,
  animated = true,
  className,
}: {
  size?: keyof typeof SIZE_MAP;
  decorative?: boolean;
  animated?: boolean;
  className?: string;
}) {
  const { cls, px } = SIZE_MAP[size];

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-ink/15 bg-sun-wash shadow-xs",
        cls,
        className
      )}
    >
      <Image
        src="/images/socrates-tutor.png"
        alt={decorative ? "" : "Socrates"}
        width={px * 2}
        height={px * 2}
        className={cn(
          "size-full object-cover object-[50%_22%] transition-transform duration-300 group-hover:scale-110",
          animated && "animate-socrates-breathe"
        )}
      />
    </span>
  );
}
