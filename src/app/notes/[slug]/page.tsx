import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { JsonLd } from "@/components/JsonLd";
import { TopicMarkdown } from "@/components/TopicMarkdown";
import { formatNoteDate, getAllNotes, getNote } from "@/lib/notes";
import { absoluteUrl, buildOgImageUrl, SITE } from "@/lib/site";

type Params = Promise<{ slug: string }>;

export async function generateStaticParams() {
  return getAllNotes().map((note) => ({ slug: note.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { slug } = await params;
  const note = getNote(slug);
  if (!note) return { title: "Note not found" };

  const pathname = `/notes/${note.slug}`;
  const ogImage = buildOgImageUrl({
    title: note.title,
    kicker: "Field Notes",
    meta: `${formatNoteDate(note.date)} / ${note.readingMinutes} min read`,
    sub: "Koustav Chowdhury",
  });

  return {
    title: note.title,
    description: note.summary,
    authors: [{ name: "Koustav Chowdhury", url: "https://github.com/eulerkochy" }],
    alternates: { canonical: pathname },
    openGraph: {
      title: note.title,
      description: note.summary,
      type: "article",
      publishedTime: note.date,
      authors: ["Koustav Chowdhury"],
      url: pathname,
      siteName: SITE.name,
      images: [{ url: ogImage, width: 1200, height: 630, alt: `${note.title} — ${SITE.name}` }],
    },
    twitter: {
      card: "summary_large_image",
      title: note.title,
      description: note.summary,
      images: [ogImage],
    },
  };
}

export default async function FieldNotePage({ params }: { params: Params }) {
  const { slug } = await params;
  const note = getNote(slug);
  if (!note) notFound();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: note.title,
    description: note.summary,
    datePublished: note.date,
    url: absoluteUrl(`/notes/${note.slug}`),
    inLanguage: "en",
    author: {
      "@type": "Person",
      name: "Koustav Chowdhury",
      url: "https://github.com/eulerkochy",
    },
    publisher: {
      "@type": "Organization",
      name: SITE.name,
      url: SITE.url,
    },
    keywords: note.tags,
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <div className="mx-auto max-w-[var(--measure)] px-4 pt-28 pb-20 sm:px-6 sm:pt-36">
        <div className="mb-8">
          <Link
            href="/notes"
            className="inline-flex items-center gap-1.5 text-sm text-ink-soft transition-colors hover:text-ink"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>Field Notes</span>
          </Link>
        </div>

        <header className="mb-10 space-y-5 border-b border-line pb-8">
          <h1 className="font-display text-[clamp(2.2rem,5.2vw,3.3rem)] leading-[1.06] font-[450] tracking-[-0.035em] text-ink text-balance">
            {note.title}
          </h1>

          <p className="text-[1.06rem] leading-relaxed text-ink-soft">
            {note.summary}
          </p>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-ink-soft">
            <span className="font-medium text-ink">Koustav Chowdhury</span>
            <span aria-hidden="true">·</span>
            <time dateTime={note.date} className="font-mono tabular-nums">
              {formatNoteDate(note.date)}
            </time>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{note.readingMinutes} min read</span>
          </div>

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
          ) : null}
        </header>

        <TopicMarkdown content={note.body} />

        <footer className="mt-14 border-t border-line pt-8">
          <div className="flex flex-wrap items-center justify-between gap-4 text-sm">
            <Link
              href="/notes"
              className="inline-flex items-center gap-1.5 text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              <span>All Field Notes</span>
            </Link>
            <Link
              href="/build"
              className="inline-flex items-center gap-1.5 text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
            >
              <span>Explore Build Challenges</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        </footer>
      </div>
    </>
  );
}
