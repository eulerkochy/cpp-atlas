import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { JsonLd } from "@/components/JsonLd";
import { PageHeader } from "@/components/PageHeader";
import { formatNoteDate, getAllNotes } from "@/lib/notes";
import { absoluteUrl, buildOgImageUrl, SITE } from "@/lib/site";

const TITLE = "Field Notes";
const DESCRIPTION =
  "Engineering notes by Koustav Chowdhury on C++ Atlas: abstract-machine tooling, the remote sanitizer grader, and teaching C++26 std::execution by building it.";
const OG_IMAGE = buildOgImageUrl({
  title: TITLE,
  kicker: "C++ Atlas Engineering Notes",
  meta: "cppatlas.com/notes",
  sub: "Koustav Chowdhury / Architecture & Pedagogy",
});

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: "/notes",
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/notes",
    siteName: SITE.name,
    images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: `${TITLE} — ${SITE.name}` }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE],
  },
};

export default function NotesIndexPage() {
  const notes = getAllNotes();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: `${TITLE} — ${SITE.name}`,
    description: DESCRIPTION,
    url: absoluteUrl("/notes"),
    inLanguage: "en",
    author: {
      "@type": "Person",
      name: "Koustav Chowdhury",
      url: "https://github.com/eulerkochy",
    },
    blogPost: notes.map((note) => ({
      "@type": "BlogPosting",
      headline: note.title,
      description: note.summary,
      datePublished: note.date,
      url: absoluteUrl(`/notes/${note.slug}`),
      author: {
        "@type": "Person",
        name: "Koustav Chowdhury",
      },
    })),
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <PageHeader title={TITLE}>
        <p>
          Engineering and design notes by Koustav Chowdhury on building C++
          Atlas—how the visual machine-model tools, compiler checks, and remote
          sanitizer grader work.
        </p>
      </PageHeader>

      <div className="mx-auto max-w-[var(--measure)] px-4 pb-20 sm:px-6">
        {notes.length === 0 ? (
          <p className="text-sm text-ink-soft">No field notes published yet.</p>
        ) : (
          <ol className="divide-y divide-line border-y border-line">
            {notes.map((note) => (
              <li key={note.slug} className="py-8 first:pt-6 last:pb-6">
                <article className="space-y-3">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-soft">
                    <time
                      dateTime={note.date}
                      className="font-mono text-ink-soft tabular-nums"
                    >
                      {formatNoteDate(note.date)}
                    </time>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {note.readingMinutes} min read
                    </span>
                  </div>

                  <h2 className="font-display text-[clamp(1.45rem,2.8vw,1.9rem)] leading-[1.15] font-[450] tracking-[-0.025em] text-ink">
                    <Link
                      href={`/notes/${note.slug}`}
                      className="decoration-sun decoration-2 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                      {note.title}
                    </Link>
                  </h2>

                  <p className="text-[0.98rem] leading-relaxed text-ink-body">
                    {note.summary}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    {note.tags.length > 0 ? (
                      <ul className="flex flex-wrap items-center gap-1.5" aria-label="Tags">
                        {note.tags.map((tag) => (
                          <li
                            key={tag}
                            className="inline-flex items-center rounded-[var(--radius-chip)] border border-line bg-paper-sunk px-2 py-0.5 font-mono text-[11px] text-ink-soft"
                          >
                            {tag}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span />
                    )}

                    <Link
                      href={`/notes/${note.slug}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
                    >
                      <span>Read note</span>
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              </li>
            ))}
          </ol>
        )}
      </div>
    </>
  );
}
