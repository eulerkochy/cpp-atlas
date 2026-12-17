import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ExternalLink, Wrench } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { ChallengeOverviewRail } from "@/components/build/ChallengeOverviewRail";
import type { RailChallengeInfo } from "@/components/build/CourseRailShell";
import { ChessWorkbench } from "@/components/build/ChessWorkbench";
import { DifficultyBadge } from "@/components/build/DifficultyBadge";
import { StageDoneCount, StageDoneDot } from "@/components/build/StageDone";
import { JsonLd } from "@/components/JsonLd";
import { TopicMarkdown } from "@/components/TopicMarkdown";
import {
  getBuildChallenge,
  getLiveChallengeSlugs,
} from "@/lib/build-challenges";
import { absoluteUrl, buildOgImageUrl, SITE } from "@/lib/site";

type Params = Promise<{ challenge: string }>;

export async function generateStaticParams() {
  return getLiveChallengeSlugs().map((challenge) => ({ challenge }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { challenge: slug } = await params;
  const challenge = getBuildChallenge(slug);
  if (!challenge) return { title: "Challenge not found" };
  const path = `/build/${challenge.slug}`;
  const ogImage = buildOgImageUrl({
    title: challenge.title,
    kicker: "C++ Atlas Challenge",
    meta: `${challenge.stages.length} stages / ${challenge.standard}`,
  });
  return {
    title: challenge.title,
    description: challenge.tagline,
    alternates: { canonical: path },
    openGraph: {
      title: challenge.title,
      description: challenge.tagline,
      type: "article",
      url: path,
      siteName: SITE.name,
      images: [{ url: ogImage, width: 1200, height: 630, alt: `${challenge.title} — ${SITE.name}` }],
    },
    twitter: { card: "summary_large_image", title: challenge.title, description: challenge.tagline, images: [ogImage] },
  };
}

export default async function ChallengePage({ params }: { params: Params }) {
  const { challenge: slug } = await params;
  const challenge = getBuildChallenge(slug);
  if (!challenge) notFound();

  const stageIds = challenge.stages.map((s) => `${challenge.slug}/${s.slug}`);

  const railChallenge: RailChallengeInfo = {
    slug: challenge.slug,
    title: challenge.title,
    standard: challenge.standard,
    repoUrl: challenge.repoUrl,
    stages: challenge.stages.map((s) => ({
      number: s.number,
      slug: s.slug,
      title: s.title,
    })),
  };

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: challenge.title,
    description: challenge.description,
    url: absoluteUrl(`/build/${challenge.slug}`),
    inLanguage: "en",
    provider: { "@type": "Organization", name: SITE.name, url: SITE.url },
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <ChallengeOverviewRail challenge={railChallenge} prerequisites={challenge.prerequisites}>
        <div className="space-y-10">
          <div className="space-y-5">
            <header className="sunlight sunlight-banner relative isolate overflow-hidden rounded-[var(--radius-window)] border border-line p-6 sm:p-8">
              <div
                aria-hidden
                className="dapple pointer-events-none absolute top-[-6rem] right-[-5rem] h-[16rem] w-[22rem] opacity-25"
              />
              <div className="relative z-10 space-y-5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-ink-soft">
                  <span className="inline-flex items-center rounded-[var(--radius-chip)] border border-line bg-paper-raised px-2 py-0.5 font-mono text-ink">
                    {challenge.standard}
                  </span>
                  <span className="tabular-nums">{challenge.stages.length} stages</span>
                  <span>·</span>
                  <span>Template repo</span>
                  <StageDoneCount ids={stageIds} />
                </div>

                <h1 className="max-w-[24ch] font-display text-[clamp(2rem,4.2vw,2.85rem)] leading-[1.06] font-[500] tracking-[-0.03em] text-ink text-balance">
                  {challenge.title}
                </h1>

                <p className="max-w-[62ch] text-[1.06rem] leading-relaxed text-ink-soft">
                  {challenge.description}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href={challenge.repoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonVariants({ size: "lg" })}
                  >
                    Use the template
                    <ExternalLink className="size-4" aria-hidden />
                  </a>
                  <Link
                    href={`/build/${challenge.slug}/setup`}
                    className={buttonVariants({ size: "lg", variant: "outline" })}
                  >
                    Start with setup
                    <ArrowRight className="size-4" aria-hidden />
                  </Link>
                </div>
              </div>
            </header>

            <Link
              href={`/build/${challenge.slug}/setup`}
              className="group flex items-start gap-4 rounded-[var(--radius-panel)] border border-line bg-paper-raised p-5 transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-sun text-[color:var(--on-sun)]">
                <Wrench className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-medium text-ink-soft">Start here</span>
                <span className="mt-0.5 block font-display text-lg font-[450] tracking-[-0.01em] text-ink decoration-sun decoration-2 underline-offset-4 group-hover:underline">
                  Nail the setup
                </span>
                <span className="mt-1 block text-sm leading-relaxed text-ink-soft">
                  Use the template, clone it, run <code className="font-mono text-[0.9em] text-ink">./cppatlas submit</code>{" "}
                  once and install the grader App, so every stage after this is just C++.
                </span>
              </span>
              <ArrowRight className="mt-1 size-4 shrink-0 text-ink-soft transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </div>

          {challenge.slug === "chess" ? <ChessWorkbench /> : null}

          <div className="[&_.prose-atlas>*:first-child]:mt-0">
            <TopicMarkdown content={challenge.overview} />
          </div>

          <section aria-labelledby="stages-heading" className="space-y-4">
            <h2 id="stages-heading" className="font-display text-2xl font-[450] tracking-[-0.02em] text-ink">
              Stages
            </h2>
            <ol className="divide-y divide-line rounded-[var(--radius-panel)] border border-line bg-paper-raised">
              <li>
                <Link
                  href={`/build/${challenge.slug}/setup`}
                  className="group grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 p-4 transition-colors hover:bg-paper-sunk/65 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink sm:p-5"
                >
                  <span className="font-display text-xl leading-tight font-[450] text-ink-faint tabular-nums">0</span>
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                      <StageDoneDot id={`${challenge.slug}/setup`} />
                      <span className="font-display text-lg font-[450] tracking-[-0.01em] text-ink decoration-sun decoration-2 underline-offset-4 group-hover:underline">
                        Setup
                      </span>
                      <span className="text-xs text-ink-soft">10 min</span>
                    </span>
                    <span className="mt-1.5 block text-sm leading-relaxed text-ink-soft">
                      Get the template repository, the ./cppatlas submit loop and graded pushes working before stage 1.
                    </span>
                  </span>
                </Link>
              </li>
              {challenge.stages.map((s) => (
                <li key={s.slug}>
                  <Link
                    href={`/build/${challenge.slug}/${s.slug}`}
                    className="group grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 p-4 transition-colors hover:bg-paper-sunk/65 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink sm:p-5"
                  >
                    <span className="font-display text-xl leading-tight font-[450] text-ink-faint tabular-nums">
                      {s.number}
                    </span>
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                        <StageDoneDot id={`${challenge.slug}/${s.slug}`} />
                        <span className="font-display text-lg font-[450] tracking-[-0.01em] text-ink decoration-sun decoration-2 underline-offset-4 group-hover:underline">
                          {s.title}
                        </span>
                        <DifficultyBadge difficulty={s.difficulty} />
                        <span className="text-xs text-ink-soft">{s.estimate}</span>
                      </span>
                      <span className="mt-1.5 block text-sm leading-relaxed text-ink-soft">
                        {s.summary}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </ChallengeOverviewRail>
    </>
  );
}
