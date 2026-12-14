import fs from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { TopicMarkdown } from "@/components/TopicMarkdown";
import { buildOgImageUrl, SITE } from "@/lib/site";

const TITLE = "About C++ Atlas";
const DESCRIPTION =
  "What C++ Atlas is, how it uses the cppreference.com snapshot, what the grader keeps, and how to report a mistake.";
const OG_IMAGE = buildOgImageUrl({ title: TITLE, kicker: "C++ Atlas", meta: "cppatlas.com/about" });

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/about" },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/about",
    siteName: SITE.name,
    images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: TITLE }],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [OG_IMAGE] },
};

export default function AboutPage() {
  const content = fs.readFileSync(path.join(process.cwd(), "content", "about.md"), "utf8");
  return (
    <>
      <PageHeader title="About C++ Atlas" />
      <div className="mx-auto max-w-[var(--measure)] px-4 sm:px-6">
        <TopicMarkdown content={content} />
      </div>
    </>
  );
}
