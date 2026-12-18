import Link from "next/link";
import { CastCameo } from "@/components/CastCameo";
import { LogoMark } from "@/components/LogoMark";
import { buttonVariants } from "@/components/ui/button";
import { CAST_BY_ID } from "@/data/cpp-cast";

export function MakerColophon() {
  return (
    <div className="rounded-[var(--radius-window)] border border-line bg-paper-raised p-7 sm:p-10">
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-12">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <LogoMark className="size-8" />
            <div className="flex items-center gap-1.5">
              <CastCameo member={CAST_BY_ID.clarity} size="xs" mood="cheer" />
              <CastCameo member={CAST_BY_ID.sum} size="xs" mood="idle" />
              <CastCameo member={CAST_BY_ID.sync} size="xs" mood="idle" />
            </div>
          </div>
          <h2
            id="colophon-heading"
            className="font-display text-[clamp(1.65rem,3.4vw,2.25rem)] leading-[1.15] font-[450] tracking-[-0.025em] text-ink text-balance"
          >
            Built in the open by Koustav Chowdhury
          </h2>
          <p className="max-w-[58ch] text-[1.02rem] leading-relaxed text-ink-soft text-pretty">
            C++ Atlas is the visual reference and hands-on systems lab I wished
            existed when learning modern C++. Every snippet is checked with
            g++-16, every build challenge grades under GCC 16.2 and Clang 21
            sanitizers, and your progress stays in your browser with no account
            required.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 lg:justify-end lg:pt-12">
          <Link href="/notes" className={buttonVariants({ size: "default" })}>
            Read Field Notes
          </Link>
          <Link
            href="/about"
            className={buttonVariants({ variant: "outline", size: "default" })}
          >
            About &amp; ethos
          </Link>
          <a
            href="https://github.com/eulerkochy/cpp-atlas"
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "outline", size: "default" })}
          >
            View on GitHub
          </a>
        </div>
      </div>
    </div>
  );
}
