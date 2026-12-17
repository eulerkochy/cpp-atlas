"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Search, X } from "lucide-react";
import { useProgress } from "@/components/ProgressProvider";
import { SocratesAvatar } from "@/components/SocratesAvatar";
import { Input } from "@/components/ui/input";
import {
  skillsAtTarget,
  TARGET_LEVEL,
  type SkillRef,
  type SocraticPhase,
} from "@/lib/socratic";
import { cn } from "@/lib/utils";

export interface TutorTopicEntry {
  slug: string;
  title: string;
  summary: string;
  trackTitle: string;
  skills: SkillRef[];
}

const FEATURED_SLUGS = [
  "copy-and-move",
  "value-categories",
  "overload-resolution",
  "object-lifetime-and-storage",
];

const PHASE_LABEL: Record<SocraticPhase, string> = {
  diagnostic: "Diagnostic",
  teaching: "In progress",
  final: "Final check",
  done: "Mastered",
};

export function TutorHubClient({ topics }: { topics: TutorTopicEntry[] }) {
  const { hydrated, tutorSessions } = useProgress();
  const [query, setQuery] = useState("");

  const bySlug = useMemo(
    () => new Map(topics.map((t) => [t.slug, t])),
    [topics]
  );

  const activeSessions = useMemo(() => {
    if (!hydrated) return [];
    return Object.entries(tutorSessions)
      .map(([slug, session]) => ({
        slug,
        topic: bySlug.get(slug),
        session,
        independent: skillsAtTarget(session),
        total: session.skills.length,
      }))
      .filter((entry) => entry.topic)
      .sort((a, b) => {
        if (a.session.phase === "done" && b.session.phase !== "done") return 1;
        if (a.session.phase !== "done" && b.session.phase === "done") return -1;
        return b.session.turn - a.session.turn;
      });
  }, [hydrated, tutorSessions, bySlug]);

  const featured = useMemo(
    () =>
      FEATURED_SLUGS.map((slug) => bySlug.get(slug)).filter(
        (t): t is TutorTopicEntry => Boolean(t)
      ),
    [bySlug]
  );

  const normalized = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!normalized) return topics;
    return topics.filter(
      (t) =>
        t.title.toLowerCase().includes(normalized) ||
        t.trackTitle.toLowerCase().includes(normalized) ||
        t.slug.toLowerCase().includes(normalized) ||
        t.skills.some((s) => s.label.toLowerCase().includes(normalized))
    );
  }, [topics, normalized]);

  const tracks = useMemo(() => {
    const groups = new Map<string, TutorTopicEntry[]>();
    for (const topic of filtered) {
      const list = groups.get(topic.trackTitle) ?? [];
      list.push(topic);
      groups.set(topic.trackTitle, list);
    }
    return [...groups.entries()];
  }, [filtered]);

  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 pb-20 sm:px-6">
      {activeSessions.length > 0 ? (
        <section aria-labelledby="tutor-active-heading" className="space-y-4">
          <h2
            id="tutor-active-heading"
            className="font-display text-2xl font-[450] tracking-[-0.02em] text-ink"
          >
            Continue where you left off
          </h2>
          <ul className="grid gap-4 md:grid-cols-2">
            {activeSessions.map(({ slug, topic, session, independent, total }) => {
              const isDone = session.phase === "done";
              return (
                <li key={slug}>
                  <Link
                    href={`/topics/${slug}?tutor=1`}
                    className="group flex h-full flex-col justify-between gap-4 rounded-[var(--radius-panel)] border border-line bg-paper-raised p-5 transition-colors hover:border-line-strong"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-ink-faint">
                          {topic?.trackTitle}
                        </span>
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                            isDone
                              ? "bg-right-wash text-[color:var(--right)]"
                              : "bg-sun-wash text-ink"
                          )}
                        >
                          {PHASE_LABEL[session.phase]}
                        </span>
                      </div>
                      <h3 className="font-display text-xl font-[450] tracking-[-0.02em] text-ink decoration-sun decoration-2 underline-offset-4 group-hover:underline">
                        {topic?.title ?? slug}
                      </h3>
                      <div className="flex items-center gap-1" aria-hidden>
                        {session.skills.map((skill) => (
                          <span
                            key={skill.id}
                            className={cn(
                              "h-1.5 flex-1 rounded-full",
                              skill.level !== null && skill.level >= TARGET_LEVEL
                                ? "bg-[color:var(--right)]"
                                : skill.level !== null && skill.level > 0
                                  ? "bg-sun"
                                  : "bg-line"
                            )}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-mono text-xs text-ink-soft tabular-nums">
                        {independent}/{total} skills independent
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                        <span>{isDone ? "Review" : "Resume"}</span>
                        <ArrowRight
                          className="size-3.5 transition-transform group-hover:translate-x-0.5"
                          aria-hidden
                        />
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="tutor-starters-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="tutor-starters-heading"
            className="font-display text-2xl font-[450] tracking-[-0.02em] text-ink"
          >
            Recommended starting topics
          </h2>
          <span className="text-xs text-ink-soft">
            Opens directly into the Socrates dialogue
          </span>
        </div>

        <ul className="grid gap-5 md:grid-cols-2">
          {featured.map((topic) => (
            <li key={topic.slug}>
              <Link
                href={`/topics/${topic.slug}?tutor=1`}
                className="group flex h-full flex-col rounded-[var(--radius-panel)] border border-line border-l-4 border-l-sun bg-paper-raised p-6 transition-colors hover:border-line-strong"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-ink-faint">
                    {topic.trackTitle}
                  </span>
                  <span className="rounded-[var(--radius-chip)] bg-paper-sunk px-2 py-0.5 font-mono text-[11px] text-ink-soft">
                    {topic.skills.length} skills
                  </span>
                </div>

                <h3 className="mt-2.5 font-display text-xl font-[450] tracking-[-0.02em] text-ink decoration-sun decoration-2 underline-offset-4 group-hover:underline">
                  {topic.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                  {topic.summary}
                </p>

                <ul
                  className="mt-4 mb-5 flex flex-wrap gap-1.5"
                  aria-label="Testable skills"
                >
                  {topic.skills.map((skill) => (
                    <li
                      key={skill.id}
                      className="rounded-[var(--radius-chip)] border border-line bg-paper px-2 py-0.5 text-[11px] text-ink-soft"
                    >
                      {skill.label}
                    </li>
                  ))}
                </ul>

                <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-4 text-sm">
                  <span className="inline-flex items-center gap-2 font-medium text-ink">
                    <SocratesAvatar size="xs" decorative />
                    <span>Start with Socrates</span>
                  </span>
                  <ArrowRight
                    className="size-4 text-ink transition-transform group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="tutor-all-heading" className="space-y-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2
              id="tutor-all-heading"
              className="font-display text-2xl font-[450] tracking-[-0.02em] text-ink"
            >
              All {topics.length} topics
            </h2>
            <p className="mt-1 text-sm text-ink-soft">
              Pick any topic to launch a Socratic diagnostic across its map
              skills.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-faint"
              aria-hidden
            />
            <Input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter topic or skill…"
              aria-label="Filter topics for Socratic tutor"
              className="h-9 rounded-full border-line-strong bg-paper-raised pr-8 pl-8.5 text-sm text-ink"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear filter"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-0.5 text-ink-faint hover:text-ink cursor-pointer"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            ) : null}
          </div>
        </div>

        {tracks.length === 0 ? (
          <p className="rounded-[var(--radius-panel)] border border-line bg-paper-raised px-5 py-6 text-sm text-ink-soft">
            No topics match &ldquo;{query}&rdquo;.
          </p>
        ) : (
          <div className="space-y-8">
            {tracks.map(([trackTitle, trackTopics]) => (
              <div key={trackTitle} className="space-y-2">
                <h3 className="text-xs font-medium tracking-wide text-ink-faint uppercase">
                  {trackTitle}
                </h3>
                <ul className="grid gap-x-8 border-t border-line sm:grid-cols-2 lg:grid-cols-3">
                  {trackTopics.map((topic) => (
                    <li key={topic.slug} className="border-b border-line">
                      <Link
                        href={`/topics/${topic.slug}?tutor=1`}
                        className="group flex items-baseline justify-between gap-3 py-3"
                      >
                        <span className="font-display text-base font-[450] text-ink decoration-sun decoration-2 underline-offset-4 group-hover:underline">
                          {topic.title}
                        </span>
                        <span className="shrink-0 font-mono text-xs text-ink-faint tabular-nums">
                          {topic.skills.length} skills
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
