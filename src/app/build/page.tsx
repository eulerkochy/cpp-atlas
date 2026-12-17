import type { Metadata } from "next";
import Link from "next/link";
import { BuildCatalogProgress } from "@/components/build/BuildCatalogProgress";
import { ChallengeBlueprintPlate } from "@/components/build/ChallengeBlueprintPlate";
import { PageHeader } from "@/components/PageHeader";
import {
  getBuildCatalog,
  getBuildChallenge,
  type BuildCatalogEntry,
} from "@/lib/build-challenges";
import { buildOgImageUrl, SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

export function generateMetadata(): Metadata {
  const title = "Build it yourself";
  const description =
    "Hands-on C++ challenges: implement std::vector, a UCI chess engine, allocators and memory resources, coroutine tasks and generators, and senders and receivers from scratch, stage by stage, against a real test suite graded remotely.";
  const ogImage = buildOgImageUrl({
    title: "Build it yourself",
    kicker: "C++ Atlas Challenges",
    meta: "Stage-by-stage / graded remotely",
  });
  return {
    title,
    description,
    alternates: { canonical: "/build" },
    openGraph: {
      title,
      description,
      url: "/build",
      siteName: SITE.name,
      images: [{ url: ogImage, width: 1200, height: 630, alt: `${title} — ${SITE.name}` }],
    },
    twitter: { card: "summary_large_image", title, description, images: [ogImage] },
  };
}

const CONTEXT_BADGE: Record<string, string> = {
  vector: "include/my/vector.hpp",
  chess: "Bitboards · Perft · UCI",
  coroutines: "<coroutine>",
  execution: "C++26 std::execution",
};

function contextBadgeFor(
  challenge: BuildCatalogEntry,
  titles: Map<string, string>
): string | null {
  if (CONTEXT_BADGE[challenge.slug]) return CONTEXT_BADGE[challenge.slug];
  if (challenge.dependsOn.length > 0) {
    const dep = challenge.dependsOn[0];
    const depTitle = titles.get(dep)?.replace(/^Build your own\s+/i, "") ?? dep;
    return `Builds on ${depTitle}`;
  }
  return null;
}

export default function BuildIndexPage() {
  const catalog = getBuildCatalog();
  const titles = new Map(catalog.map((c) => [c.slug, c.title]));
  const live = catalog.filter((c) => c.status === "live");
  const soon = catalog.filter((c) => c.status !== "live");
  const isTwoOverThree = live.length === 5;

  return (
    <>
      <PageHeader title="Build">
        <p>
          Learn C++ by writing the library yourself. Each challenge is a series of
          small stages. A remote test suite grades your code on one command or on
          every push, and each stage points back to the Atlas topics behind it.
        </p>
      </PageHeader>

      <div className="mx-auto max-w-6xl space-y-12 px-4 pb-16 sm:px-6">
        <section aria-labelledby="live-heading" className="space-y-5">
          <h2 id="live-heading" className="font-display text-2xl font-[450] tracking-[-0.02em] text-ink">
            Available now
          </h2>
          <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-6">
            {live.map((c, index) => {
              const full = getBuildChallenge(c.slug);
              const stages = full?.stages ?? [];
              const stageItems = stages.map((s) => ({
                number: s.number,
                slug: s.slug,
                title: s.title,
              }));
              const isWide = !isTwoOverThree || index < 2;
              const contextBadge = contextBadgeFor(c, titles);

              return (
                <li
                  key={c.slug}
                  className={cn(isWide ? "lg:col-span-3" : "lg:col-span-2")}
                >
                  <Link
                    href={`/build/${c.slug}/setup`}
                    className="group flex h-full flex-col overflow-hidden rounded-[var(--radius-window)] border border-line bg-paper-raised transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[var(--shadow-float)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    <ChallengeBlueprintPlate slug={c.slug} wide={isWide} />

                    <div className="flex flex-1 flex-col p-5 sm:p-6">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                        {full?.standard ? (
                          <span className="inline-flex items-center rounded-[var(--radius-chip)] border border-line bg-paper-sunk px-2 py-0.5 font-mono text-ink">
                            {full.standard}
                          </span>
                        ) : null}
                        {contextBadge ? (
                          <span className="inline-flex items-center rounded-[var(--radius-chip)] border border-line bg-paper px-2 py-0.5 font-mono text-[11px] text-ink-soft">
                            {contextBadge}
                          </span>
                        ) : null}
                      </div>

                      <h3 className="mt-3 font-display text-[1.28rem] leading-[1.2] font-[480] tracking-[-0.02em] text-ink decoration-sun decoration-2 underline-offset-4 group-hover:underline sm:text-[1.35rem]">
                        {c.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                        {c.tagline}
                      </p>

                      <div className="mt-auto pt-5">
                        <BuildCatalogProgress
                          challengeSlug={c.slug}
                          stages={stageItems}
                        />
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        {soon.length > 0 ? (
          <section aria-labelledby="soon-heading" className="space-y-4">
            <h2 id="soon-heading" className="font-display text-2xl font-[450] tracking-[-0.02em] text-ink">
              Coming soon
            </h2>
            <ul className="grid gap-4 md:grid-cols-3">
              {soon.map((c) => (
                <li
                  key={c.slug}
                  className="flex h-full flex-col rounded-[var(--radius-panel)] border border-dashed border-line-strong bg-paper-sunk/65 p-5"
                >
                  <span className="inline-flex w-fit rounded-[var(--radius-chip)] border border-line bg-paper-raised px-2 py-0.5 text-xs font-medium text-ink-soft">
                    Coming soon
                  </span>
                  <h3 className="mt-3 font-display text-lg font-[450] tracking-[-0.01em] text-ink">
                    {c.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-soft">{c.tagline}</p>
                  {c.dependsOn.length > 0 ? (
                    <p className="mt-auto pt-4 text-xs text-ink-faint">
                      Builds on: {c.dependsOn.map((d) => titles.get(d) ?? d).join(", ")}
                    </p>
                  ) : null}
                  {c.note ? (
                    <p className={`${c.dependsOn.length > 0 ? "mt-1" : "mt-auto pt-4"} text-xs leading-relaxed text-ink-faint`}>
                      {c.note}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </>
  );
}
