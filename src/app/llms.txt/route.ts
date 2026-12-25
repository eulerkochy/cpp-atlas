import { NextResponse } from "next/server";
import { COMPANION_OVERLAYS } from "@/data/companions";
import { HFT_INTERVIEW_PATTERNS } from "@/data/hft-interview";
import { getDomainsForLang, getIndexStats } from "@/lib/cppref-index";
import { getBuildCatalog } from "@/lib/build-challenges";
import { getAllNotes } from "@/lib/notes";
import { referenceHref } from "@/lib/reference";
import { SITE } from "@/lib/site";
import { getAllTopics } from "@/lib/topics";

const BASE_URL = SITE.url;

export function GET() {
  const topics = getAllTopics();
  const challenges = getBuildCatalog().filter((c) => c.status === "live");
  const notes = getAllNotes();
  const stats = getIndexStats("all");
  const cpp = getIndexStats("cpp");
  const cStats = getIndexStats("c");

  const lines: string[] = [
    "# C++ Atlas",
    "",
    `> ${topics.length} structured C++ study topics paired with an offline snapshot of en.cppreference.com covering ${stats.pages} pages (${cpp.pages} C++, ${cStats.pages} C) across ${stats.domainCount} domains (CC-BY-SA 3.0 / GFDL).`,
    "",
    "## Plain Markdown & NotebookLM Ingestion",
    "",
    `- Complete study guide (all topics combined): ${BASE_URL}/api/notebook/topics-all`,
    "- Every `/topics/<slug>` exposes clean Markdown (with concept map outline and quiz traps) at `/api/notebook/topic/<slug>`.",
    "- Every `/w/cpp/<path>` and `/w/c/<path>` page renders complete server-side semantic HTML (`<article>`), making direct URL ingestion reliable.",
    "- Every reference page also exposes clean Audio-Overview-ready Markdown at `/api/notebook/cpp/<path>` (or `/api/notebook/c/<path>` for C pages).",
    "",
    "## Study Topics (with Concept Maps & Standardese Quizzes)",
    "",
    ...topics.map(
      (t) =>
        `- [${t.title}](${BASE_URL}/topics/${t.slug}) — [Markdown](${BASE_URL}/api/notebook/topic/${t.slug}): ${t.summary}`
    ),
    "",
    "## Flagship Interactive Study Companions",
    "",
    ...COMPANION_OVERLAYS.map(
      (c) =>
        `- [${c.title}](${BASE_URL}${referenceHref("cpp", c.primaryPath)}) — [Markdown](${BASE_URL}/api/notebook${referenceHref("cpp", c.primaryPath).slice(2)}): ${c.mentalModelOneLiner}`
    ),
    "",
    "## Grokking the C++ Interview — HFT Patterns (/interview)",
    "",
    `- Course Overview: ${BASE_URL}/interview`,
    ...HFT_INTERVIEW_PATTERNS.map(
      (p) =>
        `- [Pattern ${p.number}: ${p.title}](${BASE_URL}/interview?pattern=${p.id}): ${p.subtitle}`
    ),
    "",
    "## Build-It-Yourself Systems Challenges (/build)",
    "",
    `- Challenge Catalog: ${BASE_URL}/build`,
    ...challenges.map(
      (c) =>
        `- [${c.title}](${BASE_URL}/build/${c.slug}) (${c.stageCount ?? 0} stages, [Setup](${BASE_URL}/build/${c.slug}/setup)): ${c.tagline}`
    ),
    "",
    "## Field Notes (/notes)",
    "",
    `- Field Notes Index: ${BASE_URL}/notes`,
    ...notes.map(
      (n) =>
        `- [${n.title}](${BASE_URL}/notes/${n.slug}) (${n.date}): ${n.summary}`
    ),
    "",
    "## C++ Reference Domains (/w/cpp)",
    "",
    ...getDomainsForLang("cpp").map(
      (d) =>
        `- ${d.name} (${d.count} pages): ${BASE_URL}/explore?lang=cpp&domain=${encodeURIComponent(d.name)}`
    ),
    "",
    "## C Reference Domains (/w/c)",
    "",
    ...getDomainsForLang("c").map(
      (d) =>
        `- ${d.name} (${d.count} pages): ${BASE_URL}/explore?lang=c&domain=${encodeURIComponent(d.name)}`
    ),
    "",
    "## Global Endpoints",
    "",
    `- Study Topics: ${BASE_URL}/topics`,
    `- Concept Maps: ${BASE_URL}/maps`,
    `- Study Desk: ${BASE_URL}/study`,
    `- C++11–C++26 Evolution Timeline: ${BASE_URL}/standards`,
    `- All Topics Markdown: ${BASE_URL}/api/notebook/topics-all`,
    `- Unified Portal: ${BASE_URL}/w`,
    `- Root C++ Reference: ${BASE_URL}/w/cpp`,
    `- Root C Reference: ${BASE_URL}/w/c`,
    `- Full Directory: ${BASE_URL}/explore`,
    `- Standardese Quiz: ${BASE_URL}/quiz`,
    `- Grokking the C++ Interview (HFT Patterns): ${BASE_URL}/interview`,
    `- Markdown & NotebookLM Studio: ${BASE_URL}/notebook`,
    `- Sitemap index (topics plus all ${stats.pages.toLocaleString("en-US")} reference pages): ${BASE_URL}/sitemap.xml`,
    "",
  ];

  return new NextResponse(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}
