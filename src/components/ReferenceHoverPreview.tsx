"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, PanelRight, Sparkles } from "lucide-react";
import { useStudyWorkbench } from "@/components/StudyWorkbenchContext";
import { highlightCppCode } from "@/lib/cpp-highlight";
import type { ReferenceLang } from "@/types/cpp";
import type { ReferencePreviewPayload } from "@/types/reference-preview";

interface ParsedTarget {
  lang: ReferenceLang;
  path: string;
  href: string;
  symbol?: string;
}

interface ActivePreviewState {
  key: string;
  target: ParsedTarget;
  rect: DOMRect;
  loading: boolean;
  data: ReferencePreviewPayload | null;
  failed: boolean;
}

const previewCache = new Map<string, ReferencePreviewPayload>();
const inflightRequests = new Map<
  string,
  Promise<ReferencePreviewPayload | null>
>();

function cacheKey(t: ParsedTarget): string {
  return `${t.lang}:${t.path}:${t.symbol ?? ""}`;
}

function safeDecode(seg: string): string {
  try {
    return decodeURIComponent(seg);
  } catch {
    return seg;
  }
}

function parseHrefToTarget(rawHref: string, symbol?: string): ParsedTarget | null {
  const cleanUrl = rawHref.split(/[?#]/)[0] ?? "";
  let lang: ReferenceLang | null = null;
  let rest = "";
  if (cleanUrl.startsWith("/w/cpp/")) {
    lang = "cpp";
    rest = cleanUrl.slice("/w/cpp/".length);
  } else if (cleanUrl.startsWith("/w/c/")) {
    lang = "c";
    rest = cleanUrl.slice("/w/c/".length);
  } else {
    return null;
  }

  const decodedPath = rest.split("/").filter(Boolean).map(safeDecode).join("/");
  if (!decodedPath) return null;

  return {
    lang,
    path: decodedPath,
    href: cleanUrl,
    symbol: symbol?.trim() || undefined,
  };
}

function findTriggerElement(node: EventTarget | null): {
  el: HTMLElement;
  target: ParsedTarget;
} | null {
  if (!(node instanceof Element)) return null;
  if (node.closest("[data-ref-hover-card]")) return null;

  const symbolEl = node.closest<HTMLElement>("[data-ref-preview]");
  if (symbolEl && symbolEl.closest("main#main")) {
    const rawHref = symbolEl.dataset.refPreview;
    if (!rawHref) return null;
    const sym =
      symbolEl.dataset.refSymbol ||
      symbolEl.textContent?.trim() ||
      undefined;
    const target = parseHrefToTarget(rawHref, sym);
    if (!target) return null;
    return { el: symbolEl, target };
  }

  const anchor = node.closest<HTMLAnchorElement>(
    'main#main a[href^="/w/cpp/"], main#main a[href^="/w/c/"]'
  );
  if (!anchor || anchor.hasAttribute("data-no-preview")) return null;

  const href = anchor.getAttribute("href") ?? "";
  const cleanHref = href.split(/[?#]/)[0] ?? "";
  if (
    typeof window !== "undefined" &&
    cleanHref === window.location.pathname &&
    !href.includes("#")
  ) {
    return null;
  }

  const symText = anchor.textContent?.trim();
  const sym =
    symText && symText.length <= 48 && !/\s/.test(symText) ? symText : undefined;
  const target = parseHrefToTarget(href, sym);
  if (!target) return null;

  return { el: anchor, target };
}

async function fetchPreview(
  target: ParsedTarget
): Promise<ReferencePreviewPayload | null> {
  const key = cacheKey(target);
  const cached = previewCache.get(key);
  if (cached) return cached;

  const existing = inflightRequests.get(key);
  if (existing) return existing;

  const params = new URLSearchParams({
    lang: target.lang,
    path: target.path,
  });
  if (target.symbol) params.set("symbol", target.symbol);

  const req = fetch(`/api/reference/preview?${params.toString()}`)
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as ReferencePreviewPayload;
      previewCache.set(key, data);
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inflightRequests.delete(key);
    });

  inflightRequests.set(key, req);
  return req;
}

function computeCardPosition(rect: DOMRect): {
  left: number;
  top: number;
  placeAbove: boolean;
} {
  const cardWidth = Math.min(400, window.innerWidth - 24);
  const left = Math.max(
    12,
    Math.min(window.innerWidth - cardWidth - 12, rect.left)
  );
  const spaceBelow = window.innerHeight - rect.bottom;
  const placeAbove = spaceBelow < 290 && rect.top > 290;
  const top = placeAbove ? rect.top - 10 : rect.bottom + 10;
  return { left, top, placeAbove };
}

export function ReferenceHoverPreview() {
  const { openReference, openAi } = useStudyWorkbench();
  const [active, setActive] = useState<ActivePreviewState | null>(null);

  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const currentKeyRef = useRef<string | null>(null);
  const currentElRef = useRef<HTMLElement | null>(null);

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const hideNow = useCallback(() => {
    clearTimers();
    currentKeyRef.current = null;
    currentElRef.current = null;
    setActive(null);
  }, [clearTimers]);

  const scheduleHide = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      currentKeyRef.current = null;
      currentElRef.current = null;
      setActive(null);
    }, 180);
  }, []);

  const triggerPreview = useCallback(
    (el: HTMLElement, target: ParsedTarget, delayMs: number) => {
      clearTimers();
      const key = cacheKey(target);
      currentKeyRef.current = key;
      currentElRef.current = el;

      const show = () => {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return;

        const cached = previewCache.get(key) ?? null;
        setActive({
          key,
          target,
          rect,
          loading: !cached,
          data: cached,
          failed: false,
        });

        if (!cached) {
          void fetchPreview(target).then((data) => {
            if (currentKeyRef.current !== key) return;
            setActive((prev) =>
              prev && prev.key === key
                ? {
                    ...prev,
                    loading: false,
                    data,
                    failed: !data,
                  }
                : prev
            );
          });
        }
      };

      if (delayMs === 0) {
        show();
      } else {
        openTimerRef.current = window.setTimeout(show, delayMs);
      }
    },
    [clearTimers]
  );

  useEffect(() => {
    const onPointerOver = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const node = e.target as Element | null;
      if (node?.closest("[data-ref-hover-card]")) {
        if (closeTimerRef.current !== null) {
          window.clearTimeout(closeTimerRef.current);
          closeTimerRef.current = null;
        }
        return;
      }

      const hit = findTriggerElement(e.target);
      if (!hit) return;

      const nextKey = cacheKey(hit.target);
      if (currentElRef.current === hit.el && currentKeyRef.current === nextKey) {
        if (closeTimerRef.current !== null) {
          window.clearTimeout(closeTimerRef.current);
          closeTimerRef.current = null;
        }
        return;
      }

      triggerPreview(hit.el, hit.target, 240);
    };

    const onPointerOut = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const related = e.relatedTarget as Element | null;
      if (related?.closest("[data-ref-hover-card]")) return;
      if (currentElRef.current && related && currentElRef.current.contains(related)) {
        return;
      }
      const leavingTrigger = findTriggerElement(e.target);
      const leavingCard = (e.target as Element | null)?.closest(
        "[data-ref-hover-card]"
      );
      if (leavingTrigger || leavingCard) {
        scheduleHide();
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      const hit = findTriggerElement(e.target);
      if (!hit) return;
      // Only pop up on keyboard focus for inline symbol buttons, or when user tabs
      if (hit.el.hasAttribute("data-ref-preview")) {
        triggerPreview(hit.el, hit.target, 160);
      }
    };

    const onFocusOut = (e: FocusEvent) => {
      const related = e.relatedTarget as Element | null;
      if (related?.closest("[data-ref-hover-card]")) return;
      if (currentElRef.current && e.target === currentElRef.current) {
        scheduleHide();
      }
    };

    const onClick = (e: MouseEvent) => {
      const targetEl = (e.target as Element | null)?.closest<HTMLElement>(
        "[data-ref-preview]"
      );
      if (!targetEl || !targetEl.closest("main#main")) return;

      const rawHref = targetEl.dataset.refPreview;
      if (!rawHref) return;
      const sym =
        targetEl.dataset.refSymbol ||
        targetEl.textContent?.trim() ||
        undefined;
      const parsed = parseHrefToTarget(rawHref, sym);
      if (!parsed) return;

      if (e.metaKey || e.ctrlKey) {
        e.preventDefault();
        window.open(parsed.href, "_blank", "noopener,noreferrer");
        hideNow();
        return;
      }

      e.preventDefault();
      openReference({
        lang: parsed.lang,
        path: parsed.path,
        symbol: parsed.symbol,
      });
      hideNow();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        hideNow();
        return;
      }
      if (e.key === "Enter" || e.key === " ") {
        const el = document.activeElement as HTMLElement | null;
        if (el && el.hasAttribute("data-ref-preview") && el.closest("main#main")) {
          const rawHref = el.dataset.refPreview;
          if (!rawHref) return;
          const sym = el.dataset.refSymbol || el.textContent?.trim() || undefined;
          const parsed = parseHrefToTarget(rawHref, sym);
          if (!parsed) return;
          e.preventDefault();
          openReference({
            lang: parsed.lang,
            path: parsed.path,
            symbol: parsed.symbol,
          });
          hideNow();
        }
      }
    };

    const onScroll = () => hideNow();

    document.addEventListener("pointerover", onPointerOver);
    document.addEventListener("pointerout", onPointerOut);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      clearTimers();
      document.removeEventListener("pointerover", onPointerOver);
      document.removeEventListener("pointerout", onPointerOut);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll);
    };
  }, [clearTimers, hideNow, openReference, scheduleHide, triggerPreview]);

  if (!active) return null;

  const pos = computeCardPosition(active.rect);
  const data = active.data;
  const extraCount = data
    ? Math.max(0, data.totalSignatures - data.signatures.length)
    : 0;

  return (
    <div
      data-ref-hover-card
      role="dialog"
      aria-label={data?.title ?? "C++ reference preview"}
      onPointerEnter={() => {
        if (closeTimerRef.current !== null) {
          window.clearTimeout(closeTimerRef.current);
          closeTimerRef.current = null;
        }
      }}
      onPointerLeave={scheduleHide}
      style={{
        left: `${pos.left}px`,
        top: `${pos.top}px`,
        transform: pos.placeAbove ? "translateY(-100%)" : "none",
      }}
      className="fixed z-50 w-[400px] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-line-strong bg-paper-raised shadow-[var(--shadow-window)] animate-in fade-in zoom-in-95 duration-150"
    >
      {active.loading ? (
        <div className="space-y-2.5 p-4">
          <div className="h-4 w-2/3 animate-pulse rounded bg-paper-sunk" />
          <div className="h-3 w-full animate-pulse rounded bg-paper-sunk" />
          <div className="h-16 w-full animate-pulse rounded-xl bg-paper-sunk" />
        </div>
      ) : active.failed || !data ? (
        <div className="space-y-2 p-4 text-xs text-ink-soft">
          <p>Could not load quick preview for this reference.</p>
          <Link
            href={active.target.href}
            onClick={hideNow}
            className="inline-flex items-center gap-1 font-medium text-ink underline"
          >
            <span>Open full page</span>
            <ExternalLink className="size-3" aria-hidden />
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-line">
          <div className="space-y-2 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="font-mono text-[12.5px] font-semibold leading-snug text-ink [overflow-wrap:anywhere]">
                  {active.target.symbol &&
                  data.title.toLowerCase().includes(active.target.symbol.toLowerCase())
                    ? active.target.symbol
                    : data.title}
                </div>
                {active.target.symbol &&
                data.title.toLowerCase() !== active.target.symbol.toLowerCase() ? (
                  <div className="truncate font-mono text-[10.5px] text-ink-faint">
                    {data.title}
                  </div>
                ) : null}
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-1">
                {data.headers.slice(0, 1).map((hdr) => (
                  <span
                    key={hdr}
                    className="rounded-[var(--radius-chip)] bg-sun-wash px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink"
                  >
                    {hdr}
                  </span>
                ))}
                {data.standards.slice(-2).map((std) => (
                  <span
                    key={std}
                    className="rounded-[var(--radius-chip)] border border-line bg-paper px-1.5 py-0.5 font-mono text-[10px] text-ink-soft"
                  >
                    {std}
                  </span>
                ))}
              </div>
            </div>

            {data.summary ? (
              <p className="text-xs leading-relaxed text-ink-body">
                {data.summary}
              </p>
            ) : null}

            {data.signatures.length > 0 ? (
              <div className="space-y-1.5 pt-0.5">
                <div className="flex items-center justify-between text-[10px] font-medium tracking-wider text-ink-faint uppercase">
                  <span>Syntax</span>
                  {extraCount > 0 ? (
                    <span>+{extraCount} more overloads</span>
                  ) : null}
                </div>
                <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-line bg-paper p-2.5">
                  {data.signatures.map((sig, idx) => (
                    <div
                      key={idx}
                      className="border-b border-line/70 pb-1.5 last:border-b-0 last:pb-0"
                    >
                      <pre className="m-0 overflow-x-auto font-mono text-[11px] leading-[1.45] text-[var(--code-ink)]">
                        <code
                          dangerouslySetInnerHTML={{
                            __html: highlightCppCode(sig.code),
                          }}
                        />
                      </pre>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {data.returnValue ? (
              <p className="text-[11.5px] leading-snug text-ink-soft">
                <strong className="font-medium text-ink">Returns: </strong>
                {data.returnValue}
              </p>
            ) : null}
          </div>

          <div className="flex items-center justify-between gap-2 bg-paper-sunk/60 px-3.5 py-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  openReference({
                    lang: data.lang,
                    path: data.path,
                    symbol: active.target.symbol,
                  });
                  hideNow();
                }}
                className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full bg-sun px-2.5 text-[11.5px] font-medium text-ink transition-colors hover:brightness-95"
              >
                <PanelRight className="size-3" aria-hidden />
                <span>Open in sidebar</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const subject = active.target.symbol || data.title;
                  openAi(
                    undefined,
                    `Explain \`${subject}\` from ${data.title}: when to use it, its exact parameters/memory-order rules, and common pitfalls.`,
                    { autoSend: true }
                  );
                  hideNow();
                }}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-line-strong bg-paper-raised px-2.5 text-[11.5px] font-medium text-ink transition-colors hover:border-ink/40"
              >
                <Sparkles className="size-3" aria-hidden />
                <span>Ask AI</span>
              </button>
            </div>

            <Link
              href={data.href}
              onClick={hideNow}
              className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11.5px] font-medium text-ink-soft transition-colors hover:text-ink"
            >
              <span>Full page</span>
              <ExternalLink className="size-3" aria-hidden />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
