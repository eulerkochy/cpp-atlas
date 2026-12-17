import fs from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { PageHeader } from "@/components/PageHeader";
import { TopicMarkdown } from "@/components/TopicMarkdown";
import { absoluteUrl, AUTHOR, buildOgImageUrl, SITE } from "@/lib/site";

const TITLE = "About C++ Atlas";
const DESCRIPTION =
  "Why Koustav Chowdhury built C++ Atlas, how it uses the cppreference.com snapshot, what the sanitizer grader keeps, and how to report a mistake.";
const OG_IMAGE = buildOgImageUrl({
  title: TITLE,
  kicker: "C++ Atlas",
  meta: "cppatlas.com/about",
});

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  authors: [{ name: AUTHOR.name, url: AUTHOR.githubUrl }],
  alternates: { canonical: "/about" },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/about",
    siteName: SITE.name,
    images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: TITLE }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE],
  },
};

export default function AboutPage() {
  const content = fs.readFileSync(
    path.join(process.cwd(), "content", "about.md"),
    "utf8"
  );

  const aboutJsonLd = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    name: TITLE,
    description: DESCRIPTION,
    url: absoluteUrl("/about"),
    mainEntity: {
      "@type": "Person",
      name: AUTHOR.name,
      alternateName: AUTHOR.handle,
      url: AUTHOR.githubUrl,
      sameAs: [AUTHOR.githubUrl],
    },
  };

  return (
    <>
      <JsonLd data={aboutJsonLd} />
      <PageHeader title="About C++ Atlas">
        Built in the open by {AUTHOR.name}. Visual machine-model guides,
        sanitizer-graded systems challenges, and an offline cppreference mirror
        with no account required.
      </PageHeader>
      <div className="mx-auto max-w-[var(--measure)] px-4 sm:px-6">
        <TopicMarkdown content={content} />
      </div>
    </>
  );
}
