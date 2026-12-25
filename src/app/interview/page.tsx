import type { Metadata } from "next";
import Link from "next/link";
import { InterviewCourseClient } from "@/components/InterviewCourseClient";
import { JsonLd } from "@/components/JsonLd";
import { PageHeader } from "@/components/PageHeader";
import {
  HFT_INTERVIEW_PATTERNS,
  HFT_INTERVIEW_QUIZZES,
} from "@/data/hft-interview";
import { buildOgImageUrl, SITE } from "@/lib/site";

const PATTERN_COUNT = HFT_INTERVIEW_PATTERNS.length;
const DRILL_COUNT = HFT_INTERVIEW_QUIZZES.length;
const TITLE = `Grokking the C++ Interview — ${PATTERN_COUNT} HFT & Low-Latency Patterns`;
const DESCRIPTION = `Pattern-first HFT and low-latency C++ interview prep modeled on Grokking the Coding Interview: ${PATTERN_COUNT} silicon-sympathetic patterns covering move semantics, memory_order, cache lines, lock-free ABA, zero-copy wire parsing, static dispatch, PMR arenas, System V ABI, flat containers, views, consteval, exceptions, SIMD, TSC clocks, spinlocks, and coroutines with ${DRILL_COUNT} tricky Compiler-Explorer drills.`;
const OG_IMAGE = buildOgImageUrl({
  title: "Grokking the C++ Interview",
  kicker: "HFT & Low-Latency Edition",
  meta: `${PATTERN_COUNT} reusable patterns / ${DRILL_COUNT} tricky drills`,
  sub: "memory_order / move semantics / false sharing / lock-free",
});

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: "/interview",
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/interview",
    siteName: SITE.name,
    images: [
      { url: OG_IMAGE, width: 1200, height: 630, alt: `${TITLE} — ${SITE.name}` },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE],
  },
};

export default function InterviewPage() {
  const courseJsonLd = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: "Grokking the C++ Interview (HFT & Low-Latency Edition)",
    description: DESCRIPTION,
    url: `${SITE.url}/interview`,
    provider: {
      "@type": "Organization",
      name: SITE.name,
      url: SITE.url,
    },
    inLanguage: "en",
    isAccessibleForFree: true,
    teaches: HFT_INTERVIEW_PATTERNS.map((p) => p.title),
    hasCourseInstance: {
      "@type": "CourseInstance",
      courseMode: "online",
    },
  };

  return (
    <>
      <JsonLd data={courseJsonLd} />

      <PageHeader title="Grokking the C++ interview">
        <p>
          A pattern-first course for HFT and ultra-low-latency C++ loops. Master{" "}
          {HFT_INTERVIEW_PATTERNS.length} repeatable hardware-and-standard
          patterns—from <code className="font-mono text-[0.92em] text-ink">memory_order</code>{" "}
          and move semantics to false sharing, ABA, and System V ABI—paired with{" "}
          {HFT_INTERVIEW_QUIZZES.length} tricky, Compiler-Explorer-ready drills.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-5 text-sm">
          <Link
            href="/quiz"
            className="text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
          >
            Standardese quiz arena
          </Link>
          <Link
            href="/topics/atomics-and-memory-ordering"
            className="text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
          >
            Atomics &amp; memory ordering
          </Link>
          <Link
            href="/build"
            className="text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
          >
            Build challenges
          </Link>
        </div>
      </PageHeader>

      <div className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        <InterviewCourseClient />
      </div>
    </>
  );
}
