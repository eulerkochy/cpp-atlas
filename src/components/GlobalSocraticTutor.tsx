"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowRight,
  ChevronDown,
  Maximize2,
  Minimize2,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useProgress } from "@/components/ProgressProvider";
import { SocratesAvatar } from "@/components/SocratesAvatar";
import {
  JaneStreetAttribution,
  SocraticTutorDrawerBody,
} from "@/components/SocraticTutor";
import {
  openSocraticTutor,
  SOCRATIC_OPEN_EVENT,
  SocraticTutorContext,
  type SocraticTopicDescriptor,
} from "@/components/SocraticTutorContext";
import { Input } from "@/components/ui/input";
import {
  LEVEL_NAMES,
  skillsAtTarget,
  TARGET_LEVEL,
  type SocraticPhase,
} from "@/lib/socratic";
import { cn } from "@/lib/utils";

interface CatalogTopicEntry extends SocraticTopicDescriptor {
  trackTitle: string;
}

const FEATURED_SLUGS = [
  "copy-and-move",
  "value-categories",
  "overload-resolution",
  "object-lifetime-and-storage",
] as const;

const PHASE_LABEL: Record<SocraticPhase, string> = {
  diagnostic: "Diagnostic",
  teaching: "In progress",
  final: "Final check",
  done: "Mastered",
};

let cachedTopics: CatalogTopicEntry[] | null = null;
const relatedCache = new Map<string, string[]>();

const noopSubscribe = () => () => {};
const readTutorParam = () =>
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("tutor") === "1";

function safeDecodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function extractCppPath(pathname: string): string {
  if (!pathname.startsWith("/w/cpp/")) return "";
  return pathname
    .slice("/w/cpp/".length)
    .split("/")
    .map(safeDecodeSegment)
    .join("/");
}

function isCourseRailRoute(pathname: string): boolean {
  if (!pathname.startsWith("/build/")) return false;
  return (
    pathname !== "/build/connected" &&
    !pathname.startsWith("/build/connected/")
  );
}

function TopicPickerBody({
  pathname,
  onSelectTopic,
  onClose,
  expanded = false,
  onToggleExpand,
}: {
  pathname: string;
  onSelectTopic: (topic: SocraticTopicDescriptor) => void;
  onClose: () => void;
  expanded?: boolean;
  onToggleExpand?: () => void;
}) {
  const { hydrated, tutorSessions } = useProgress();
  const cppPath = extractCppPath(pathname);

  const [topics, setTopics] = useState<CatalogTopicEntry[]>(
    () => cachedTopics ?? []
  );
  const [relatedSlugs, setRelatedSlugs] = useState<string[]>(() =>
    cppPath ? (relatedCache.get(cppPath) ?? []) : []
  );
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const haveTopics = cachedTopics !== null;
    const haveRelated = !cppPath || relatedCache.has(cppPath);
    if (haveTopics && haveRelated) return;

    let cancelled = false;
    const url = cppPath
      ? `/api/ai/socratic/topics?cppPath=${encodeURIComponent(cppPath)}`
      : "/api/ai/socratic/topics";

    fetch(url)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as {
          topics?: CatalogTopicEntry[];
          relatedSlugs?: string[];
        };
      })
      .then((payload) => {
        if (cancelled) return;
        if (Array.isArray(payload.topics)) {
          cachedTopics = payload.topics;
          setTopics(payload.topics);
        }
        const nextRelated = Array.isArray(payload.relatedSlugs)
          ? payload.relatedSlugs
          : [];
        if (cppPath) {
          relatedCache.set(cppPath, nextRelated);
        }
        setRelatedSlugs(nextRelated);
        setFetchError(null);
      })
      .catch(() => {
        if (!cancelled) {
          setFetchError("Could not load the topic directory right now.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [cppPath]);

  const bySlug = useMemo(
    () => new Map(topics.map((t) => [t.slug, t])),
    [topics]
  );

  const relatedTopics = useMemo(
    () =>
      relatedSlugs
        .map((slug) => bySlug.get(slug))
        .filter((t): t is CatalogTopicEntry => Boolean(t)),
    [relatedSlugs, bySlug]
  );

  const savedEntries = useMemo(() => {
    if (!hydrated) return [];
    return Object.entries(tutorSessions)
      .map(([slug, session]) => ({
        slug,
        session,
        topic: bySlug.get(slug),
      }))
      .filter((entry) => Boolean(entry.topic))
      .sort((a, b) => {
        const aDone = a.session.phase === "done" ? 1 : 0;
        const bDone = b.session.phase === "done" ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        return (
          (a.topic?.title ?? a.slug).localeCompare(b.topic?.title ?? b.slug)
        );
      })
      .slice(0, 4);
  }, [hydrated, tutorSessions, bySlug]);

  const featuredTopics = useMemo(
    () =>
      FEATURED_SLUGS.map((slug) => bySlug.get(slug)).filter(
        (t): t is CatalogTopicEntry => Boolean(t)
      ),
    [bySlug]
  );

  const trimmedQuery = query.trim().toLowerCase();
  const filteredTopics = useMemo(() => {
    if (!trimmedQuery) return topics;
    return topics.filter(
      (topic) =>
        topic.title.toLowerCase().includes(trimmedQuery) ||
        topic.trackTitle.toLowerCase().includes(trimmedQuery) ||
        topic.slug.includes(trimmedQuery) ||
        topic.skills.some((s) => s.label.toLowerCase().includes(trimmedQuery))
    );
  }, [topics, trimmedQuery]);

  const loading = topics.length === 0 && !fetchError;

  return (
    <>
      <div className="space-y-2 border-t-2 border-t-[color:var(--sun)] border-b border-line bg-paper-raised px-5 pt-4 pb-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <SocratesAvatar size="md" decorative className="mt-0.5" />
            <div className="min-w-0 space-y-0.5">
              <h2 className="truncate font-display text-lg font-[450] tracking-[-0.02em] text-ink">
                Socratic Tutor
              </h2>
              <p className="text-xs text-ink-soft">
                Pick a C++ topic to start a guided diagnostic dialogue
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            {onToggleExpand ? (
              <button
                type="button"
                onClick={onToggleExpand}
                aria-label={expanded ? "Restore compact size" : "Expand tutor"}
                title={expanded ? "Compact view" : "Expand"}
                className="hidden size-8 cursor-pointer items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink sm:inline-flex"
              >
                {expanded ? (
                  <Minimize2 className="size-3.5" aria-hidden />
                ) : (
                  <Maximize2 className="size-3.5" aria-hidden />
                )}
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close tutor"
              className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        </div>

        <div className="relative pt-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-[calc(50%-2px)] text-ink-faint"
            aria-hidden
          />
          <Input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter 115 topics or skills…"
            aria-label="Filter Socratic tutor topics"
            className="h-9 rounded-full border-line-strong bg-paper pr-8 pl-8.5 text-sm text-ink"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear filter"
              className="absolute top-1/2 right-2.5 -translate-y-[calc(50%-2px)] cursor-pointer rounded-full p-0.5 text-ink-faint hover:text-ink"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          ) : null}
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
        {fetchError ? (
          <div className="rounded-2xl border border-[color:var(--wrong)]/25 bg-wrong-wash px-4 py-3 text-xs text-wrong">
            {fetchError}{" "}
            <Link href="/tutor" className="underline">
              Open /tutor directory
            </Link>
          </div>
        ) : loading ? (
          <div className="space-y-2.5" aria-live="polite">
            <p className="text-xs text-ink-faint">Loading Socratic topics…</p>
            {Array.from({ length: 5 }, (_, i) => (
              <div
                key={i}
                className="h-14 animate-pulse rounded-2xl border border-line bg-paper-raised"
              />
            ))}
          </div>
        ) : (
          <>
            {!trimmedQuery && relatedTopics.length > 0 ? (
              <section className="space-y-2" aria-label="Related to this page">
                <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-[0.06em] text-ink-soft uppercase">
                  <Sparkles className="size-3 text-sun-deep" aria-hidden />
                  <span>Related to this reference page</span>
                </p>
                <div className="space-y-2">
                  {relatedTopics.map((topic) => (
                    <button
                      key={topic.slug}
                      type="button"
                      onClick={() => onSelectTopic(topic)}
                      className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-line border-l-4 border-l-sun bg-paper-raised px-4 py-3 text-left transition-colors hover:border-line-strong hover:bg-sun-wash/35"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="truncate font-medium text-ink">
                          {topic.title}
                        </div>
                        <div className="text-xs text-ink-faint">
                          {topic.trackTitle} · {topic.skills.length} skills
                        </div>
                      </div>
                      <ArrowRight
                        className="size-4 shrink-0 text-ink-soft transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                        aria-hidden
                      />
                    </button>
                  ))}
                </div>
              </section>
            ) : null}

            {!trimmedQuery && savedEntries.length > 0 ? (
              <section className="space-y-2" aria-label="Your saved sessions">
                <p className="text-[11px] font-medium tracking-[0.06em] text-ink-soft uppercase">
                  Continue session
                </p>
                <div className="space-y-2">
                  {savedEntries.map(({ slug, session, topic }) => {
                    if (!topic) return null;
                    const done = session.phase === "done";
                    const independent = skillsAtTarget(session);
                    return (
                      <button
                        key={slug}
                        type="button"
                        onClick={() => onSelectTopic(topic)}
                        className="group flex w-full cursor-pointer flex-col gap-2 rounded-2xl border border-line bg-paper-raised px-4 py-3 text-left transition-colors hover:border-line-strong"
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="truncate text-sm font-medium text-ink">
                            {topic.title}
                          </span>
                          <span
                            className={cn(
                              "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium",
                              done
                                ? "bg-right-wash text-[color:var(--right)]"
                                : "bg-sun-wash text-ink"
                            )}
                          >
                            {PHASE_LABEL[session.phase]}
                          </span>
                        </div>
                        <div className="flex w-full items-center gap-1" aria-hidden>
                          {session.skills.map((skill) => (
                            <span
                              key={skill.id}
                              title={`${skill.label}: ${skill.level === null ? "Not checked" : LEVEL_NAMES[skill.level]}`}
                              className={cn(
                                "h-1.5 flex-1 rounded-full",
                                skill.level !== null &&
                                  skill.level >= TARGET_LEVEL
                                  ? "bg-[color:var(--right)]"
                                  : skill.level !== null && skill.level > 0
                                    ? "bg-sun"
                                    : "bg-line"
                              )}
                            />
                          ))}
                        </div>
                        <div className="flex w-full items-center justify-between font-mono text-[11px] text-ink-faint">
                          <span>
                            {independent}/{session.skills.length} independent
                          </span>
                          <span className="text-ink group-hover:underline">
                            {done ? "Review →" : "Resume →"}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            ) : null}

            {!trimmedQuery && featuredTopics.length > 0 ? (
              <section className="space-y-2" aria-label="Recommended starters">
                <p className="text-[11px] font-medium tracking-[0.06em] text-ink-soft uppercase">
                  Popular starters
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {featuredTopics.map((topic) => (
                    <button
                      key={topic.slug}
                      type="button"
                      onClick={() => onSelectTopic(topic)}
                      className="group flex cursor-pointer flex-col justify-between gap-1.5 rounded-2xl border border-line bg-paper-raised px-3.5 py-3 text-left transition-colors hover:border-sun-deep/60 hover:bg-sun-wash/30"
                    >
                      <span className="text-sm leading-snug font-medium text-ink">
                        {topic.title}
                      </span>
                      <span className="font-mono text-[11px] text-ink-faint">
                        {topic.skills.length} skills →
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            ) : null}

            <section className="space-y-2" aria-label="All topics">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-medium tracking-[0.06em] text-ink-soft uppercase">
                  {trimmedQuery
                    ? `${filteredTopics.length} matching ${filteredTopics.length === 1 ? "topic" : "topics"}`
                    : `All ${topics.length} topics`}
                </p>
                <Link
                  href="/tutor"
                  className="text-[11px] text-ink-soft underline decoration-line-strong underline-offset-2 hover:text-ink"
                >
                  Full hub →
                </Link>
              </div>
              {filteredTopics.length === 0 ? (
                <p className="rounded-2xl border border-line bg-paper-raised px-4 py-3 text-xs text-ink-soft">
                  No topics matched “{query}”.
                </p>
              ) : (
                <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-paper-raised">
                  {filteredTopics.map((topic) => (
                    <li key={topic.slug}>
                      <button
                        type="button"
                        onClick={() => onSelectTopic(topic)}
                        className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-paper-sunk"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-ink">
                            {topic.title}
                          </div>
                          <div className="truncate text-[11px] text-ink-faint">
                            {topic.trackTitle}
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-ink-faint tabular-nums">
                          {topic.skills.length} skills
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>

      <div className="shrink-0 border-t border-line bg-paper-raised px-5 py-2.5">
        <JaneStreetAttribution />
      </div>
    </>
  );
}

function GlobalSocraticDock({
  pageTopic,
}: {
  pageTopic: SocraticTopicDescriptor | null;
}) {
  const pathname = usePathname() || "/";
  const { hydrated, tutorSessions } = useProgress();
  const urlWantsOpen = useSyncExternalStore(
    noopSubscribe,
    readTutorParam,
    () => false
  );

  const [manualOpen, setManualOpen] = useState<{
    pathname: string;
    open: boolean;
  } | null>(null);
  const [customTopic, setCustomTopic] = useState<{
    pathname: string;
    topic: SocraticTopicDescriptor | null;
  } | null>(null);
  const [expanded, setExpanded] = useState(false);

  const open =
    (manualOpen?.pathname === pathname ? manualOpen.open : null) ??
    (pathname.startsWith("/topics/") && pathname !== "/topics" && urlWantsOpen);

  const resolvedTopic =
    customTopic?.pathname === pathname ? customTopic.topic : pageTopic;

  const setOpen = useCallback(
    (next: boolean) => {
      setManualOpen({ pathname, open: next });
    },
    [pathname]
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, setOpen]);

  useEffect(() => {
    const onOpen = (ev: Event) => {
      const detail = (ev as CustomEvent<SocraticTopicDescriptor | string | null>)
        .detail;
      if (detail && typeof detail === "object" && "slug" in detail) {
        setCustomTopic({ pathname, topic: detail });
      } else if (typeof detail === "string" && cachedTopics) {
        const found = cachedTopics.find((t) => t.slug === detail);
        if (found) setCustomTopic({ pathname, topic: found });
      }
      setManualOpen({ pathname, open: true });
    };
    window.addEventListener(SOCRATIC_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(SOCRATIC_OPEN_EVENT, onOpen);
  }, [pathname]);

  const activeSession =
    hydrated && resolvedTopic ? tutorSessions[resolvedTopic.slug] : null;
  const anyActiveSession =
    hydrated &&
    Object.values(tutorSessions).some((session) => session.phase !== "done");

  let pillLabel = "Ask Socrates";
  let statusTone: "none" | "active" | "done" = "none";
  if (activeSession) {
    if (activeSession.phase === "done") {
      pillLabel = "Review Socrates";
      statusTone = "done";
    } else {
      pillLabel = "Resume Socrates";
      statusTone = "active";
    }
  } else if (pageTopic) {
    pillLabel = "Socratic Tutor";
  } else if (anyActiveSession) {
    statusTone = "active";
  }

  const hasCourseRail = isCourseRailRoute(pathname);
  const anchorPosClass = hasCourseRail
    ? "bottom-[4.5rem] right-4 sm:bottom-[4.75rem] sm:right-6"
    : "bottom-4 right-4 sm:bottom-6 sm:right-6";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label={open ? "Minimize Socratic Tutor" : "Open Socratic Tutor"}
        aria-expanded={open}
        className={cn(
          "socratic-dock-shift group fixed z-40 cursor-pointer items-center justify-center rounded-full border backdrop-blur-md transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
          anchorPosClass,
          open
            ? "hidden size-12 border-sun-deep/55 bg-paper-raised/95 text-ink shadow-[var(--shadow-float)] hover:border-sun-deep hover:bg-sun-wash sm:inline-flex"
            : "inline-flex gap-2.5 border-line-strong bg-paper-raised/95 p-1.5 shadow-[var(--shadow-float)] hover:-translate-y-0.5 hover:border-sun-deep/75 sm:pr-4 sm:pl-1.5"
        )}
      >
        {open ? (
          <ChevronDown className="size-5" aria-hidden />
        ) : (
          <>
            <span className="relative flex items-center justify-center">
              <span
                className={cn(
                  "animate-socrates-halo pointer-events-none absolute -inset-1 rounded-full blur-[3px]",
                  statusTone === "done"
                    ? "bg-[color:var(--right)]/35"
                    : "bg-sun/45 dark:bg-sun/30"
                )}
                aria-hidden
              />
              <SocratesAvatar
                size="fab"
                animated
                decorative
                className="relative ring-2 ring-paper-raised"
              />
            </span>
            <span className="hidden items-center gap-1.5 sm:inline-flex">
              <span className="text-xs font-medium tracking-[-0.01em] text-ink">
                {pillLabel}
              </span>
              {statusTone !== "none" ? (
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    statusTone === "done"
                      ? "bg-[color:var(--right)]"
                      : "animate-pulse bg-sun-deep motion-reduce:animate-none"
                  )}
                  aria-hidden
                />
              ) : null}
            </span>
          </>
        )}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Socratic Tutor"
          className={cn(
            "socratic-dock-shift fixed inset-x-3 top-16 bottom-3 z-50 flex flex-col overflow-hidden rounded-[var(--radius-window)] border border-line-strong bg-paper shadow-[var(--shadow-window)] origin-bottom-right animate-in fade-in zoom-in-95 slide-in-from-bottom-2 duration-200 transition-[width,height] sm:inset-auto",
            hasCourseRail
              ? "sm:right-6 sm:bottom-[8.25rem]"
              : "sm:right-6 sm:bottom-[5.5rem]",
            expanded
              ? hasCourseRail
                ? "sm:h-[min(760px,calc(100dvh-12.75rem))] sm:w-[min(600px,calc(100vw-3rem))]"
                : "sm:h-[min(780px,calc(100dvh-10rem))] sm:w-[min(600px,calc(100vw-3rem))]"
              : hasCourseRail
                ? "sm:h-[min(590px,calc(100dvh-12.75rem))] sm:w-[min(440px,calc(100vw-3rem))]"
                : "sm:h-[min(600px,calc(100dvh-10rem))] sm:w-[min(440px,calc(100vw-3rem))]"
          )}
        >
          {resolvedTopic ? (
            <SocraticTutorDrawerBody
              key={resolvedTopic.slug}
              slug={resolvedTopic.slug}
              title={resolvedTopic.title}
              skills={resolvedTopic.skills}
              open={open}
              onClose={() => setOpen(false)}
              onSwitchTopic={() => setCustomTopic({ pathname, topic: null })}
              expanded={expanded}
              onToggleExpand={() => setExpanded((e) => !e)}
            />
          ) : (
            <TopicPickerBody
              pathname={pathname}
              onSelectTopic={(topic) => setCustomTopic({ pathname, topic })}
              onClose={() => setOpen(false)}
              expanded={expanded}
              onToggleExpand={() => setExpanded((e) => !e)}
            />
          )}
        </div>
      ) : null}
    </>
  );
}

/** Provides the single unified animated Socratic Tutor launcher and drawer across every page. */
export function SocraticTutorProvider({ children }: { children: ReactNode }) {
  const [pageTopic, setPageTopic] = useState<SocraticTopicDescriptor | null>(
    null
  );

  const registerPageTopic = useCallback(
    (topic: SocraticTopicDescriptor | null) => {
      setPageTopic(topic);
    },
    []
  );

  const openTutor = useCallback(
    (target?: SocraticTopicDescriptor | string) => {
      openSocraticTutor(target);
    },
    []
  );

  const contextValue = useMemo(
    () => ({ registerPageTopic, openTutor }),
    [registerPageTopic, openTutor]
  );

  return (
    <SocraticTutorContext.Provider value={contextValue}>
      {children}
      <Suspense fallback={null}>
        <GlobalSocraticDock pageTopic={pageTopic} />
      </Suspense>
    </SocraticTutorContext.Provider>
  );
}
