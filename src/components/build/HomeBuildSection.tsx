import Link from "next/link";
import {
  HomeBuildWorkbench,
  type WorkbenchChallenge,
} from "@/components/build/HomeBuildWorkbench";
import { CastCameo } from "@/components/CastCameo";
import { buttonVariants } from "@/components/ui/button";
import { CAST_BY_ID } from "@/data/cpp-cast";
import {
  getBuildCatalog,
  getBuildChallenge,
  type BuildChallenge,
} from "@/lib/build-challenges";

const H2 =
  "font-display text-[clamp(2rem,4.5vw,2.75rem)] leading-[1.1] font-[450] tracking-[-0.03em] text-ink text-balance";

/** Home page section that introduces the "build it yourself" challenges. */
export function HomeBuildSection() {
  const catalog = getBuildCatalog();
  const liveChallenges = catalog
    .filter((c) => c.status === "live")
    .map((c) => getBuildChallenge(c.slug))
    .filter((c): c is BuildChallenge => c !== null);

  if (liveChallenges.length === 0) return null;

  const workbenchChallenges: WorkbenchChallenge[] = liveChallenges.map((c) => ({
    slug: c.slug,
    title: c.title,
    tagline: c.tagline,
    standard: c.standard,
    stages: c.stages.map((s) => ({
      number: s.number,
      slug: s.slug,
      title: s.title,
      difficulty: s.difficulty,
    })),
  }));

  return (
    <section
      aria-labelledby="build-heading"
      className="mx-auto mt-32 max-w-6xl px-4 sm:mt-40 sm:px-6"
    >
      <div className="mx-auto max-w-2xl text-center">
        <div className="mb-4 flex items-center justify-center gap-2">
          <CastCameo member={CAST_BY_ID.asm} size="sm" mood="explain" />
          <CastCameo member={CAST_BY_ID.opti} size="sm" mood="idle" />
        </div>
        <h2 id="build-heading" className={H2}>
          Build real C++ systems from scratch
        </h2>
        <p className="mx-auto mt-4 max-w-[60ch] text-[1.0625rem] leading-relaxed text-ink-soft text-pretty">
          Five staged projects in C++23 and C++26. Edit in your own editor,
          grade with{" "}
          <code className="font-mono text-[0.92em] text-ink">
            ./cppatlas submit
          </code>{" "}
          or on every git push, and get sanitizer diagnostics from GCC 16.2 and
          Clang 21.
        </p>
      </div>

      <div className="mt-10 sm:mt-14">
        <HomeBuildWorkbench challenges={workbenchChallenges} />
      </div>

      <div className="mt-8 flex justify-center">
        <Link href="/build" className={buttonVariants({ size: "lg" })}>
          Explore all challenges
        </Link>
      </div>
    </section>
  );
}
