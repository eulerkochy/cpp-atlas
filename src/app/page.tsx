import type { Metadata } from "next";
import Link from "next/link";
import { HomeBuildSection } from "@/components/build/HomeBuildSection";
import { CastCameo } from "@/components/CastCameo";
import { HeroMachineInstrument } from "@/components/HeroMachineInstrument";
import { HomeAtlasPlate } from "@/components/HomeAtlasPlate";
import { HomeGuideAtlas } from "@/components/HomeGuideAtlas";
import { HomeHeroCrewPerch } from "@/components/HomeHeroCrewPerch";
import { HomeTopicShowcase } from "@/components/HomeTopicShowcase";
import { JsonLd } from "@/components/JsonLd";
import { MakerColophon } from "@/components/MakerColophon";
import { ReferenceUrlSwap } from "@/components/ReferenceUrlSwap";
import { SearchPrompt } from "@/components/SearchPrompt";
import { TopicMarkdown } from "@/components/TopicMarkdown";
import { buttonVariants } from "@/components/ui/button";
import { CAST_BY_ID } from "@/data/cpp-cast";
import { getAtlasPayload } from "@/lib/atlas-data";
import { getIndexStats } from "@/lib/cppref-index";
import { SITE } from "@/lib/site";
import { getSiteStats, siteDescription } from "@/lib/site-stats";
import { getTopic } from "@/lib/topics";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const REFERENCE_LINKS = [
  { href: "/w/cpp/language", title: "Language" },
  { href: "/w/cpp/container", title: "Containers" },
  { href: "/w/cpp/utility", title: "Utilities" },
  { href: "/w/cpp/memory", title: "Memory" },
  { href: "/w/cpp/algorithm", title: "Algorithms" },
  { href: "/w/cpp/string", title: "Strings" },
  { href: "/w/cpp/ranges", title: "Ranges" },
  { href: "/w/cpp/thread", title: "Concurrency" },
];

const HERO_SPECS = [
  "GCC 16.2 & Clang 21 + ASan/UBSan",
  "ISO C++ draft citations",
  "MIT open source",
  "No account required",
];

/** The topic shown three ways in the showcase. */
const SHOWCASE_SLUG = "value-categories";

const H2 =
  "font-display text-[clamp(2rem,4.5vw,2.75rem)] leading-[1.1] font-[450] tracking-[-0.03em] text-ink text-balance";
const LEAD =
  "mx-auto mt-4 max-w-[54ch] text-[1.0625rem] leading-relaxed text-ink-soft text-pretty";
const QUIET_LINK =
  "text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink";

/** The article up to its second section heading, for the cropped preview. */
function articleOpening(body: string): string {
  const first = body.indexOf("\n## ");
  const second = first < 0 ? -1 : body.indexOf("\n## ", first + 1);
  return second < 0 ? body : body.slice(0, second);
}

export default function HomePage() {
  const cppStats = getIndexStats("cpp");
  const cStats = getIndexStats("c");
  const stats = getSiteStats();
  const { regions, map } = getAtlasPayload();
  const showcase = getTopic(SHOWCASE_SLUG);

  const websiteJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE.name,
    url: SITE.url,
    description: siteDescription(stats),
    inLanguage: "en",
    author: {
      "@type": "Person",
      name: "Koustav Chowdhury",
      url: "https://github.com/eulerkochy",
    },
  };

  return (
    <>
      <JsonLd data={websiteJsonLd} />

      <section className="sunlight relative isolate overflow-hidden pt-28 sm:pt-36">
        <div
          aria-hidden
          className="dapple pointer-events-none absolute top-[-8rem] left-[-6rem] h-[28rem] w-[34rem]"
        />
        <div
          aria-hidden
          className="dapple pointer-events-none absolute top-[6rem] right-[-10rem] h-[22rem] w-[30rem] opacity-25"
        />
        <div
          aria-hidden
          className="dapple pointer-events-none absolute top-[22rem] left-[30%] h-[16rem] w-[26rem] opacity-20"
        />

        <div className="relative z-10 mx-auto max-w-3xl px-4 text-center sm:px-6">
          <h1 className="settle-line font-display text-[clamp(2rem,4.5vw,3.15rem)] leading-[1.08] font-[450] tracking-[-0.03em] text-ink text-balance">
            See the machine behind modern C++
          </h1>
          <p className="settle-line mx-auto mt-4 max-w-[56ch] text-[1.0625rem] leading-relaxed text-ink/75 text-pretty">
            Step through memory in {stats.simulators} live debuggers, build{" "}
            <code className="font-mono text-[0.95em] text-ink">std::vector</code>{" "}
            to C++26 senders under real sanitizers, and explore {stats.topics}{" "}
            topics alongside all {stats.referencePages.toLocaleString("en-US")}{" "}
            pages of cppreference.
          </p>

          <div className="settle-line mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link href="/build" className={buttonVariants({ size: "lg" })}>
              Start a build challenge
            </Link>
            <Link
              href="/topics/object-layout-and-alignment?view=debugger"
              className={buttonVariants({ variant: "outline", size: "lg" })}
            >
              Try a live debugger
            </Link>
            <Link
              href="/maps"
              className="px-2 text-sm text-ink underline decoration-ink/35 underline-offset-4 hover:decoration-ink"
            >
              Open the world atlas
            </Link>
          </div>

          <p
            className="settle-line mt-6 text-xs text-ink/70"
            aria-label="Platform capabilities"
          >
            {HERO_SPECS.join("  /  ")}
          </p>
        </div>

        <div
          aria-hidden
          className="settle-letters font-display relative z-0 mt-6 text-center text-[clamp(8.5rem,33vw,29rem)] leading-[0.78] font-[480] tracking-[-0.055em] text-[var(--hero-glyph)] select-none sm:mt-8"
          style={{ fontVariationSettings: '"SOFT" 30, "WONK" 0, "opsz" 144' }}
        >
          C++
        </div>

        <div className="settle-window relative z-10 mx-auto -mt-[clamp(3.5rem,12vw,13rem)] max-w-5xl px-4 pb-16 sm:px-6 sm:pb-24">
          <HomeHeroCrewPerch />
          <HeroMachineInstrument />
        </div>
        <div aria-hidden className="hero-arc pointer-events-none absolute z-[1]" />
      </section>

      <section
        aria-labelledby="guides-heading"
        className="mx-auto mt-24 max-w-6xl px-4 sm:mt-32 sm:px-6"
      >
        <div className="mx-auto max-w-2xl text-center">
          <h2 id="guides-heading" className={H2}>
            Twenty miniature guides across the standard
          </h2>
          <p className={LEAD}>
            Each guide turns one corner of modern C++ into a concrete mental
            model. Pick any figure on the sketchbook shelf to inspect its rule
            and jump straight into that topic.
          </p>
        </div>
        <div className="mt-10 sm:mt-14">
          <HomeGuideAtlas />
        </div>
      </section>

      <HomeBuildSection />

      <section
        aria-labelledby="tracks-heading"
        className="mx-auto mt-32 max-w-6xl px-4 text-center sm:mt-40 sm:px-6"
      >
        <div className="mx-auto max-w-2xl">
          <div className="mb-4 flex items-center justify-center gap-2">
            <CastCameo member={CAST_BY_ID.arch} size="sm" mood="explain" />
            <CastCameo member={CAST_BY_ID.iter} size="sm" mood="idle" />
          </div>
          <h2 id="tracks-heading" className={H2}>
            The whole language on one map
          </h2>
          <p className={LEAD}>
            Explore {regions.length} continents, {stats.tracks} countries, and{" "}
            {stats.topics} towns across C++, trace prerequisite routes between
            ideas, or{" "}
            <Link href="/maps" className={QUIET_LINK}>
              open the full-screen world atlas
            </Link>
            .
          </p>
        </div>
        <div className="mt-10 sm:mt-14">
          <HomeAtlasPlate regions={regions} map={map} />
        </div>
        <p className="mt-10 sm:mt-12">
          <Link href="/topics" className={QUIET_LINK}>
            Browse all {stats.topics} topics
          </Link>
        </p>
      </section>

      <section
        aria-labelledby="showcase-heading"
        className="mx-auto mt-32 max-w-6xl px-4 sm:mt-40 sm:px-6"
      >
        <div className="mx-auto max-w-2xl text-center">
          <div className="mb-4 flex items-center justify-center gap-2">
            <CastCameo member={CAST_BY_ID.deduce} size="sm" mood="aha" />
            <CastCameo member={CAST_BY_ID.elide} size="sm" mood="idle" />
          </div>
          <h2 id="showcase-heading" className={H2}>
            Inside every topic: See it. Read it. Trace it.
          </h2>
          <p className={LEAD}>
            Every topic pairs an illustrated article and concept map with
            knowledge checks—plus a live debugger where memory layout matters.
          </p>
        </div>
        {showcase ? (
          <div className="mt-12 sm:mt-16">
            <HomeTopicShowcase
              slug={showcase.slug}
              title={showcase.title}
              article={
                <TopicMarkdown
                  content={articleOpening(showcase.body)}
                  topicSlug={showcase.slug}
                  topicTitle={showcase.title}
                  trackId={showcase.trackId}
                />
              }
              mapRoot={showcase.map?.root ?? null}
            />
          </div>
        ) : null}
      </section>

      <section
        aria-labelledby="reference-heading"
        className="mx-auto mt-32 max-w-4xl px-4 text-center sm:mt-40 sm:px-6"
      >
        <div className="mb-4 flex items-center justify-center gap-2">
          <CastCameo member={CAST_BY_ID.folio} size="sm" mood="explain" />
          <CastCameo member={CAST_BY_ID.clause} size="sm" mood="idle" />
        </div>
        <h2 id="reference-heading" className={H2}>
          All of cppreference, same URL path
        </h2>
        <p className={LEAD}>
          <Link href="/w/cpp" className={QUIET_LINK}>
            {cppStats.pages.toLocaleString("en-US")} C++ pages
          </Link>{" "}
          and{" "}
          <Link href="/w/c" className={QUIET_LINK}>
            {cStats.pages.toLocaleString("en-US")} C pages
          </Link>
          . Hover any symbol for instant syntax, press{" "}
          <kbd className="rounded border border-line bg-paper-raised px-1.5 py-0.5 font-mono text-xs text-ink">
            ⌘B
          </kbd>{" "}
          to pin it beside your reading, or jump straight to the URL you already
          know.
        </p>

        <ReferenceUrlSwap />

        <SearchPrompt
          label="/w/cpp/container/vector"
          className="mx-auto mt-6 h-14 max-w-lg font-mono text-[0.9375rem] text-ink"
        />

        <ul className="mt-8 flex flex-wrap justify-center gap-2">
          {REFERENCE_LINKS.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className="inline-flex h-9 items-center rounded-full border border-line px-4 text-sm text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
              >
                {link.title}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="colophon-heading"
        className="mx-auto mt-32 max-w-5xl px-4 pb-8 sm:mt-40 sm:px-6"
      >
        <MakerColophon />
      </section>
    </>
  );
}
