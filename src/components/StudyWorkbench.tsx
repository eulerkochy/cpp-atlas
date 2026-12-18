"use client";

import Link from "next/link";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Headphones,
  Lightbulb,
  Pin,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { GeminiIcon, NotebookLmIcon } from "@/components/AiBrandIcons";
import { AiMarkdown } from "@/components/AiMarkdown";
import { GeminiKeyBanner } from "@/components/GeminiKeyBanner";
import { ReferenceHoverPreview } from "@/components/ReferenceHoverPreview";
import { SelectionActionPopover } from "@/components/SelectionActionPopover";
import {
  StudyWorkbenchContext,
  WORKBENCH_EVENT,
  type OpenAiOptions,
  type PageWorkbenchContext,
  type PinnedRefItem,
  type WorkbenchEventDetail,
  type WorkbenchRefTarget,
  type WorkbenchTab,
} from "@/components/StudyWorkbenchContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  fetchAiStatus,
  getCachedMarkdown,
  openExternalAiPage,
  prefetchMarkdown,
  streamAiSse,
  useSessionGeminiKey,
  type GeminiKeyPersistence,
} from "@/lib/ai-client";
import {
  buildExternalPrompt,
  buildStudioHref,
  contextToSourceRef,
  type AiPageContext,
} from "@/lib/ai-links";
import { openInGodbolt } from "@/lib/godbolt";
import { cn } from "@/lib/utils";
import { standardRefToUrl, type UnifiedSearchResultItem } from "@/types/topics";
import type { ReferenceLang } from "@/types/cpp";
import type {
  ReferenceSheetPayload,
  WikiSummaryPayload,
} from "@/types/reference-preview";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  selectedText?: string;
  streaming?: boolean;
}

const PINNED_REFS_KEY = "cpp-atlas:pinned-refs";
const PINNED_REFS_EVENT = "cpp-atlas:pinned-refs-change";
const WORKBENCH_WIDTH_KEY = "cpp-atlas:workbench-width";
const WORKBENCH_WIDTH_EVENT = "cpp-atlas:workbench-width-change";
const DEFAULT_WIDTH = 440;
const MIN_WIDTH = 360;
const MAX_WIDTH = 680;
const EMPTY_PINS: PinnedRefItem[] = [];

let cachedPinsRaw: string | null = null;
let cachedPinsVal: PinnedRefItem[] = EMPTY_PINS;

function readPinnedRefs(): PinnedRefItem[] {
  if (typeof window === "undefined") return EMPTY_PINS;
  try {
    const raw = window.localStorage.getItem(PINNED_REFS_KEY);
    if (raw === cachedPinsRaw) return cachedPinsVal;
    cachedPinsRaw = raw;
    if (!raw) {
      cachedPinsVal = EMPTY_PINS;
      return cachedPinsVal;
    }
    const parsed = JSON.parse(raw) as unknown;
    cachedPinsVal = Array.isArray(parsed)
      ? parsed.filter(
          (p): p is PinnedRefItem =>
            Boolean(p) &&
            typeof p === "object" &&
            typeof (p as PinnedRefItem).path === "string" &&
            typeof (p as PinnedRefItem).title === "string"
        )
      : EMPTY_PINS;
    return cachedPinsVal;
  } catch {
    return EMPTY_PINS;
  }
}

function writePinnedRefs(next: PinnedRefItem[]) {
  try {
    const raw = JSON.stringify(next);
    cachedPinsRaw = raw;
    cachedPinsVal = next;
    window.localStorage.setItem(PINNED_REFS_KEY, raw);
    window.dispatchEvent(new Event(PINNED_REFS_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

function subscribePinnedRefs(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(PINNED_REFS_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(PINNED_REFS_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function readStoredWidth(): number {
  if (typeof window === "undefined") return DEFAULT_WIDTH;
  try {
    const raw = window.localStorage.getItem(WORKBENCH_WIDTH_KEY);
    if (!raw) return DEFAULT_WIDTH;
    const parsed = Number(raw);
    return Number.isFinite(parsed)
      ? Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, parsed))
      : DEFAULT_WIDTH;
  } catch {
    return DEFAULT_WIDTH;
  }
}

function writeStoredWidth(next: number) {
  try {
    window.localStorage.setItem(WORKBENCH_WIDTH_KEY, String(next));
    window.dispatchEvent(new Event(WORKBENCH_WIDTH_EVENT));
  } catch {
    // Ignore
  }
}

function subscribeStoredWidth(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(WORKBENCH_WIDTH_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(WORKBENCH_WIDTH_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

const STARTER_PROMPTS = [
  "Explain the core mental model",
  "What are the nastiest UB or edge-case traps?",
  "Show a minimal C++23 example",
  "Quiz me with one standard-lawyer question",
];

const SELECTION_PROMPTS = [
  "Explain this excerpt in plain terms",
  "Compare the concepts or symbols here",
  "Show a minimal C++23 example",
  "What are the subtle UB or ordering traps?",
];

const sheetCache = new Map<string, ReferenceSheetPayload>();

function sheetCacheKey(lang: ReferenceLang, path: string, symbol?: string) {
  return `${lang}:${path}:${symbol ?? ""}`;
}

function safeDecodeSeg(seg: string): string {
  try {
    return decodeURIComponent(seg);
  } catch {
    return seg;
  }
}

function buildAiContextFromRef(ref: ReferenceSheetPayload): AiPageContext {
  return {
    kind: "reference",
    title: ref.title,
    subtitle: ref.summary || undefined,
    urlPath: ref.href,
    markdownEndpoint: `/api/notebook/${ref.lang}/${ref.path}`,
    lang: ref.lang,
    refPath: ref.path,
    standards: ref.standards,
  };
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

export function StudyWorkbenchProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkbenchTab>("reference");
  const storedWidth = useSyncExternalStore(
    subscribeStoredWidth,
    readStoredWidth,
    () => DEFAULT_WIDTH
  );
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  const width = dragWidth ?? storedWidth;
  const [pageContext, setPageContext] = useState<PageWorkbenchContext | null>(
    null
  );
  const [activeSelection, setActiveSelection] = useState("");
  const pinnedRefs = useSyncExternalStore(
    subscribePinnedRefs,
    readPinnedRefs,
    () => EMPTY_PINS
  );

  // Reference & Wikipedia state
  const [refMode, setRefMode] = useState<"cppref" | "wiki">("cppref");
  const [refQuery, setRefQuery] = useState("");
  const [refSearchHits, setRefSearchHits] = useState<UnifiedSearchResultItem[]>(
    []
  );
  const [refSearchOpen, setRefSearchOpen] = useState(false);
  const [refStack, setRefStack] = useState<WorkbenchRefTarget[]>([]);
  const [refIndex, setRefIndex] = useState(-1);
  const [activeRef, setActiveRef] = useState<ReferenceSheetPayload | null>(
    null
  );
  const [refLoading, setRefLoading] = useState(false);
  const [refMissingQuery, setRefMissingQuery] = useState<string | null>(null);
  const [wikiResult, setWikiResult] = useState<WikiSummaryPayload | null>(null);
  const [wikiLoading, setWikiLoading] = useState(false);
  const [wikiQuery, setWikiQuery] = useState("");

  // AI chat state
  const [customAiCtx, setCustomAiCtx] = useState<AiPageContext | null>(null);
  const [attachedSelection, setAttachedSelection] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [interactionId, setInteractionId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [connectNotice, setConnectNotice] = useState<string | null>(null);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [chatModel, setChatModel] = useState("gemini-4-hydrogen");
  const [copiedWebPrompt, setCopiedWebPrompt] = useState(false);

  const {
    key: sessionKey,
    persistence,
    setKey: saveSessionKey,
    clearKey: clearSessionKey,
  } = useSessionGeminiKey();

  const abortRef = useRef<AbortController | null>(null);
  const activeUrlRef = useRef<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const refBodyScrollRef = useRef<HTMLDivElement | null>(null);
  const refSearchInputRef = useRef<HTMLInputElement | null>(null);
  const refFetchSeq = useRef(0);
  const wikiFetchSeq = useRef(0);

  // Sync HTML data attributes & CSS variable for non-blocking docked layout
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.workbenchOpen = open ? "true" : "false";
    root.style.setProperty("--workbench-width", `${width}px`);
    return () => {
      delete root.dataset.workbenchOpen;
      root.style.removeProperty("--workbench-width");
    };
  }, [open, width]);

  const registerPageContext = useCallback(
    (ctx: PageWorkbenchContext | null) => {
      setPageContext(ctx);
      if (ctx) {
        setCustomAiCtx(null);
      }
    },
    []
  );

  const effectiveAiCtx = useMemo(() => {
    if (customAiCtx) return customAiCtx;
    if (pageContext?.aiContext) return pageContext.aiContext;
    if (activeRef) return buildAiContextFromRef(activeRef);
    return null;
  }, [customAiCtx, pageContext, activeRef]);

  // Reset AI thread when switching page context URL
  useEffect(() => {
    const nextUrl = effectiveAiCtx?.urlPath ?? null;
    if (nextUrl && activeUrlRef.current && activeUrlRef.current !== nextUrl) {
      abortRef.current?.abort();
      abortRef.current = null;
      setMessages([]);
      setInteractionId(null);
      setAiError(null);
      setConnectNotice(null);
      setStreaming(false);
    }
    if (nextUrl) {
      activeUrlRef.current = nextUrl;
    }
  }, [effectiveAiCtx?.urlPath]);

  // Fetch AI status when AI tab becomes visible
  useEffect(() => {
    if (!open || activeTab !== "ai" || configured !== null) return;
    let cancelled = false;
    fetchAiStatus()
      .then((status) => {
        if (cancelled) return;
        setConfigured(status.configured);
        setChatModel(status.chatModel);
      })
      .catch(() => {
        if (!cancelled) setConfigured(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, activeTab, configured]);

  useEffect(() => {
    if (!open || activeTab !== "ai" || !effectiveAiCtx) return;
    void prefetchMarkdown(effectiveAiCtx.markdownEndpoint);
  }, [open, activeTab, effectiveAiCtx]);

  useEffect(() => {
    if (open && activeTab === "ai") {
      bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [open, activeTab, messages, aiError, streaming]);

  // Global Cmd+B / Ctrl+B & custom events
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        !e.shiftKey &&
        !e.altKey &&
        e.key.toLowerCase() === "b"
      ) {
        if (isEditableTarget(e.target)) return;
        e.preventDefault();
        setOpen((prev) => !prev);
        return;
      }
      if (
        e.key === "Escape" &&
        open &&
        e.target instanceof HTMLElement &&
        e.target.closest("[data-workbench-root]")
      ) {
        setOpen(false);
      }
    };

    const onWorkbenchEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<WorkbenchEventDetail>).detail;
      if (!detail) return;
      if (detail.type === "toggle") {
        setOpen((prev) => !prev);
      } else if (detail.type === "close") {
        setOpen(false);
      } else if (detail.type === "open") {
        if (detail.tab) setActiveTab(detail.tab);
        setOpen(true);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(WORKBENCH_EVENT, onWorkbenchEvent);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(WORKBENCH_EVENT, onWorkbenchEvent);
    };
  }, [open]);

  // Debounced reference search dropdown
  useEffect(() => {
    if (!open || activeTab !== "reference" || refMode !== "cppref") return;
    const q = refQuery.trim();
    if (!q) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(q)}&limit=8`
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          results?: UnifiedSearchResultItem[];
        };
        if (!cancelled) {
          setRefSearchHits(
            (data.results ?? []).filter(
              (r) => r.urlPath.startsWith("/w/cpp/") || r.urlPath.startsWith("/w/c/")
            )
          );
        }
      } catch {
        // Ignore transient search errors
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, activeTab, refMode, refQuery]);

  const loadRefTarget = useCallback(async (target: WorkbenchRefTarget) => {
    const seq = ++refFetchSeq.current;
    const lang: ReferenceLang = target.lang ?? "cpp";
    setRefMissingQuery(null);

    if (target.path !== undefined) {
      const key = sheetCacheKey(lang, target.path, target.symbol);
      const cached = sheetCache.get(key);
      if (cached) {
        setActiveRef(cached);
        setRefLoading(false);
        refBodyScrollRef.current?.scrollTo({ top: 0 });
        return;
      }
    }

    setRefLoading(true);
    const params = new URLSearchParams({ full: "1" });
    if (target.path !== undefined) {
      params.set("lang", lang);
      params.set("path", target.path);
    } else if (target.query) {
      params.set("q", target.query);
    }
    if (target.symbol) params.set("symbol", target.symbol);

    try {
      const res = await fetch(`/api/reference/preview?${params.toString()}`);
      if (seq !== refFetchSeq.current) return;
      if (!res.ok) {
        setActiveRef(null);
        setRefMissingQuery(target.query ?? target.path ?? "");
        return;
      }
      const data = (await res.json()) as ReferenceSheetPayload;
      if (seq !== refFetchSeq.current) return;
      sheetCache.set(sheetCacheKey(data.lang, data.path, target.symbol), data);
      setActiveRef(data);
      refBodyScrollRef.current?.scrollTo({ top: 0 });
    } catch {
      if (seq !== refFetchSeq.current) return;
      setActiveRef(null);
      setRefMissingQuery(target.query ?? target.path ?? "");
    } finally {
      if (seq === refFetchSeq.current) {
        setRefLoading(false);
      }
    }
  }, []);

  const openReference = useCallback(
    (target: WorkbenchRefTarget) => {
      setRefMode("cppref");
      setWikiResult(null);
      setRefSearchOpen(false);
      setActiveTab("reference");
      setOpen(true);

      setRefStack((prevStack) => {
        const sliced = prevStack.slice(0, refIndex + 1);
        const last = sliced[sliced.length - 1];
        if (
          last &&
          last.lang === target.lang &&
          last.path === target.path &&
          last.query === target.query &&
          last.symbol === target.symbol
        ) {
          setRefIndex(sliced.length - 1);
          return sliced;
        }
        const next = [...sliced, target];
        setRefIndex(next.length - 1);
        return next;
      });

      void loadRefTarget(target);
    },
    [loadRefTarget, refIndex]
  );

  const navigateRefHistory = useCallback(
    (delta: -1 | 1) => {
      const nextIdx = refIndex + delta;
      if (nextIdx < 0 || nextIdx >= refStack.length) return;
      setRefIndex(nextIdx);
      setRefMode("cppref");
      setWikiResult(null);
      void loadRefTarget(refStack[nextIdx]);
    },
    [loadRefTarget, refIndex, refStack]
  );

  const openWikipedia = useCallback(async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q) return;
    const seq = ++wikiFetchSeq.current;
    setRefMode("wiki");
    setRefQuery(q);
    setWikiQuery(q);
    setRefSearchOpen(false);
    setRefMissingQuery(null);
    setActiveTab("reference");
    setOpen(true);
    setWikiLoading(true);
    setWikiResult(null);

    try {
      const res = await fetch(`/api/wiki/summary?q=${encodeURIComponent(q)}`);
      if (seq !== wikiFetchSeq.current) return;
      const data = (await res.json()) as WikiSummaryPayload;
      if (seq !== wikiFetchSeq.current) return;
      setWikiResult(data);
    } catch {
      if (seq !== wikiFetchSeq.current) return;
      setWikiResult({ found: false, query: q });
    } finally {
      if (seq === wikiFetchSeq.current) {
        setWikiLoading(false);
      }
    }
  }, []);

  const stopStream = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
    setMessages((prev) =>
      prev.map((m) => (m.streaming ? { ...m, streaming: false } : m))
    );
  }, []);

  const sendAiMessage = useCallback(
    async (
      promptText: string,
      targetCtx: AiPageContext,
      currentHistory: ChatMessage[],
      prevInteractionId: string | null,
      selectedText?: string
    ) => {
      const cleaned = promptText.trim();
      if (!cleaned) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const cleanedSel = selectedText?.trim() || undefined;
      const userId = `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const assistantId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      setAiError(null);
      setStreaming(true);
      setMessages([
        ...currentHistory,
        {
          id: userId,
          role: "user",
          text: cleaned,
          selectedText: cleanedSel,
        },
        { id: assistantId, role: "assistant", text: "", streaming: true },
      ]);

      try {
        await streamAiSse({
          url: "/api/ai/chat",
          sessionKey,
          signal: controller.signal,
          body: {
            sources: [contextToSourceRef(targetCtx)],
            message: cleaned,
            selectedText: cleanedSel,
            previousInteractionId: prevInteractionId ?? undefined,
            history: currentHistory.map((m) => ({
              role: m.role,
              text: m.selectedText
                ? `[Highlighted excerpt]: ${m.selectedText}\n\n${m.text}`
                : m.text,
            })),
            mode: "tutor",
            includeQuizAnswers: true,
          },
          onMeta: (meta) => {
            if (meta.interactionId) setInteractionId(meta.interactionId);
          },
          onDelta: (chunk) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, text: m.text + chunk } : m
              )
            );
          },
          onDone: (done) => {
            if (done.interactionId) setInteractionId(done.interactionId);
          },
        });

        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, streaming: false } : m
          )
        );
      } catch (err) {
        if ((err as Error).name === "AbortError") {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, streaming: false } : m
            )
          );
          return;
        }
        const typedErr = err as Error & { code?: string };
        if (typedErr.code === "MISSING_API_KEY") {
          setConfigured(false);
        }
        setAiError(typedErr.message || "Failed to contact Gemini.");
        setMessages((prev) =>
          prev.filter((m) => !(m.id === assistantId && !m.text))
        );
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        setStreaming(false);
      }
    },
    [sessionKey]
  );

  const openAi = useCallback(
    (
      ctx?: AiPageContext,
      initialPrompt?: string,
      options?: OpenAiOptions
    ) => {
      const targetCtx = ctx ?? pageContext?.aiContext ?? (activeRef ? buildAiContextFromRef(activeRef) : null);
      const switchedCtx =
        targetCtx && activeUrlRef.current && activeUrlRef.current !== targetCtx.urlPath;

      if (ctx) {
        setCustomAiCtx(ctx);
      }

      if (switchedCtx && targetCtx) {
        abortRef.current?.abort();
        abortRef.current = null;
        activeUrlRef.current = targetCtx.urlPath;
        setMessages([]);
        setInteractionId(null);
        setAiError(null);
        setConnectNotice(null);
        setStreaming(false);
      } else if (targetCtx) {
        activeUrlRef.current = targetCtx.urlPath;
      }

      const resolvedSelection =
        options?.selectedText !== undefined
          ? options.selectedText.trim()
          : initialPrompt
            ? ""
            : activeSelection.trim();

      if (resolvedSelection) {
        setAttachedSelection(resolvedSelection.slice(0, 2000));
      }

      setActiveTab("ai");
      setOpen(true);

      if (initialPrompt?.trim() && targetCtx) {
        const shouldAutoSend = options?.autoSend !== false;
        const hasKey = configured === true || Boolean(sessionKey.trim());
        if (shouldAutoSend && hasKey) {
          setConnectNotice(null);
          const curMsgs = switchedCtx ? [] : messages;
          const curId = switchedCtx ? null : interactionId;
          void sendAiMessage(
            initialPrompt,
            targetCtx,
            curMsgs,
            curId,
            resolvedSelection || undefined
          );
          if (resolvedSelection) setAttachedSelection("");
        } else {
          setDraft(initialPrompt);
          if (!hasKey) {
            setConnectNotice("Connect Gemini above to send this prompt.");
          }
        }
      }
    },
    [
      activeRef,
      activeSelection,
      configured,
      interactionId,
      messages,
      pageContext?.aiContext,
      sendAiMessage,
      sessionKey,
    ]
  );

  const persistPinned = (next: PinnedRefItem[]) => {
    writePinnedRefs(next);
  };

  const isPinned = useCallback(
    (lang: ReferenceLang, path: string) =>
      pinnedRefs.some((p) => p.lang === lang && p.path === path),
    [pinnedRefs]
  );

  const pinReference = useCallback((item: PinnedRefItem) => {
    const current = readPinnedRefs();
    if (current.some((p) => p.lang === item.lang && p.path === item.path)) {
      return;
    }
    writePinnedRefs([item, ...current].slice(0, 24));
  }, []);

  const unpinReference = useCallback((lang: ReferenceLang, path: string) => {
    const current = readPinnedRefs();
    writePinnedRefs(
      current.filter((p) => !(p.lang === lang && p.path === path))
    );
  }, []);

  const toggleWorkbench = useCallback(() => setOpen((o) => !o), []);
  const openWorkbench = useCallback((tab?: WorkbenchTab) => {
    if (tab) setActiveTab(tab);
    setOpen(true);
  }, []);
  const closeWorkbench = useCallback(() => setOpen(false), []);

  // Resize drag handler (desktop left edge)
  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    let latestWidth = startW;

    const onMove = (ev: PointerEvent) => {
      const delta = startX - ev.clientX;
      latestWidth = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, startW + delta));
      setDragWidth(latestWidth);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      writeStoredWidth(latestWidth);
      setDragWidth(null);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const handleSaveKey = (
    newKey: string,
    nextPersistence: GeminiKeyPersistence
  ) => {
    saveSessionKey(newKey, nextPersistence);
    setAiError(null);
    setConnectNotice(null);
  };

  const handleSubmitAi = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!effectiveAiCtx || streaming || !draft.trim()) return;
    const hasKey = configured === true || Boolean(sessionKey.trim());
    if (!hasKey) {
      setConnectNotice("Connect Gemini above to send this prompt.");
      return;
    }
    const prompt = draft;
    const sel = attachedSelection || undefined;
    setDraft("");
    setAttachedSelection("");
    setConnectNotice(null);
    void sendAiMessage(prompt, effectiveAiCtx, messages, interactionId, sel);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = refQuery.trim();
    if (!q) return;
    if (refMode === "wiki") {
      void openWikipedia(q);
      return;
    }
    if (refSearchHits.length > 0) {
      const top = refSearchHits[0];
      const lang: ReferenceLang = top.urlPath.startsWith("/w/c/") ? "c" : "cpp";
      openReference({ lang, path: top.path, symbol: top.name });
      return;
    }
    openReference({ query: q });
  };

  const handleRefArticleClick = async (e: React.MouseEvent<HTMLElement>) => {
    const target = e.target as Element | null;
    if (!target) return;

    const godboltBtn = target.closest<HTMLButtonElement>("[data-godbolt]");
    if (godboltBtn) {
      e.stopPropagation();
      const pre = godboltBtn.closest(".cppref-code")?.querySelector("pre");
      const text = (pre?.textContent ?? "")
        .replace(/\u00a0/g, " ")
        .replace(/\n+$/, "");
      if (text) {
        openInGodbolt(text, {
          lang: godboltBtn.dataset.godbolt === "c" ? "c" : "cpp",
        });
      }
      return;
    }

    const copyBtn = target.closest<HTMLButtonElement>("[data-copy]");
    if (copyBtn) {
      e.stopPropagation();
      const pre = copyBtn.closest(".cppref-code")?.querySelector("pre");
      const text = (pre?.textContent ?? "")
        .replace(/\u00a0/g, " ")
        .replace(/\n+$/, "");
      if (text) {
        try {
          await navigator.clipboard.writeText(text);
          copyBtn.textContent = "Copied";
          copyBtn.dataset.state = "done";
        } catch {
          copyBtn.textContent = "Copy failed";
          copyBtn.dataset.state = "error";
        }
        window.setTimeout(() => {
          copyBtn.textContent = "Copy";
          delete copyBtn.dataset.state;
        }, 1800);
      }
      return;
    }

    const anchor = target.closest<HTMLAnchorElement>("a[href]");
    if (!anchor) return;
    const href = anchor.getAttribute("href") ?? "";
    if (href.startsWith("/w/cpp/") || href.startsWith("/w/c/")) {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      const lang: ReferenceLang = href.startsWith("/w/c/") ? "c" : "cpp";
      const rest = href
        .slice(lang === "c" ? "/w/c/".length : "/w/cpp/".length)
        .split(/[?#]/)[0];
      const path = rest.split("/").filter(Boolean).map(safeDecodeSeg).join("/");
      if (path) {
        openReference({ lang, path });
      }
    }
  };

  const warmPageMarkdown = () => {
    if (effectiveAiCtx) {
      void prefetchMarkdown(effectiveAiCtx.markdownEndpoint);
    }
  };

  const handleOpenGeminiWeb = () => {
    if (!effectiveAiCtx) return;
    void openExternalAiPage(
      "gemini",
      effectiveAiCtx,
      attachedSelection || undefined
    ).then(({ copiedFull }) => {
      if (!copiedFull) return;
      setCopiedWebPrompt(true);
      window.setTimeout(() => setCopiedWebPrompt(false), 2400);
    });
  };

  const fallbackPrompt = effectiveAiCtx
    ? () => {
        const cached = getCachedMarkdown(effectiveAiCtx.markdownEndpoint);
        const sel = attachedSelection || undefined;
        if (cached !== null) {
          return buildExternalPrompt(effectiveAiCtx, cached, {
            selectedText: sel,
          });
        }
        return prefetchMarkdown(effectiveAiCtx.markdownEndpoint).then((md) =>
          buildExternalPrompt(effectiveAiCtx, md ?? undefined, {
            selectedText: sel,
          })
        );
      }
    : undefined;

  const canGoBack = refIndex > 0;
  const canGoForward = refIndex >= 0 && refIndex < refStack.length - 1;
  const activeRefPinned = activeRef
    ? isPinned(activeRef.lang, activeRef.path)
    : false;

  const contextValue = useMemo(
    () => ({
      open,
      activeTab,
      setActiveTab,
      toggleWorkbench,
      openWorkbench,
      closeWorkbench,
      pageContext,
      registerPageContext,
      openReference,
      openWikipedia,
      openAi,
      pinnedRefs,
      pinReference,
      unpinReference,
      isPinned,
      activeSelection,
      setActiveSelection,
    }),
    [
      open,
      activeTab,
      toggleWorkbench,
      openWorkbench,
      closeWorkbench,
      pageContext,
      registerPageContext,
      openReference,
      openWikipedia,
      openAi,
      pinnedRefs,
      pinReference,
      unpinReference,
      isPinned,
      activeSelection,
    ]
  );

  const visiblePrompts = attachedSelection ? SELECTION_PROMPTS : STARTER_PROMPTS;

  return (
    <StudyWorkbenchContext.Provider value={contextValue}>
      {children}
      <Suspense fallback={null}>
        <SelectionActionPopover />
        <ReferenceHoverPreview />
      </Suspense>

      {open ? (
        <>
          {/* Mobile backdrop only (< lg); desktop stays completely non-blocking */}
          <div
            aria-hidden
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 bg-ink/20 backdrop-blur-[1px] lg:hidden"
          />

          <aside
            data-workbench-root
            aria-label="Study workbench sidebar"
            style={{ ["--wb-w" as string]: `${width}px` }}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-line-strong bg-paper shadow-[var(--shadow-window)] lg:top-14 lg:z-30 lg:w-[var(--wb-w)] lg:max-w-none"
          >
            {/* Desktop left-edge resize handle */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize study sidebar"
              onPointerDown={startResize}
              className="hidden lg:block absolute inset-y-0 -left-1.5 z-10 w-3 cursor-col-resize group"
            >
              <div className="mx-auto h-full w-0.5 bg-transparent transition-colors group-hover:bg-sun-deep/70" />
            </div>

            {/* Top Tab Bar */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line bg-paper-raised px-3.5 py-2.5">
              <div
                role="tablist"
                aria-label="Workbench sections"
                className="inline-flex items-center gap-1 rounded-full border border-line bg-paper p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "reference"}
                  onClick={() => setActiveTab("reference")}
                  className={cn(
                    "inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors",
                    activeTab === "reference"
                      ? "bg-sun text-ink"
                      : "text-ink-soft hover:text-ink"
                  )}
                >
                  <BookOpen className="size-3.5" aria-hidden />
                  <span>Reference</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "ai"}
                  onClick={() => setActiveTab("ai")}
                  className={cn(
                    "inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors",
                    activeTab === "ai"
                      ? "bg-sun text-ink"
                      : "text-ink-soft hover:text-ink"
                  )}
                >
                  <GeminiIcon className="size-3.5" />
                  <span>Ask AI</span>
                  {attachedSelection ? (
                    <span
                      aria-label="Selection attached"
                      className="size-1.5 rounded-full bg-ink"
                    />
                  ) : null}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "notes"}
                  onClick={() => setActiveTab("notes")}
                  className={cn(
                    "inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors",
                    activeTab === "notes"
                      ? "bg-sun text-ink"
                      : "text-ink-soft hover:text-ink"
                  )}
                >
                  <Bookmark className="size-3.5" aria-hidden />
                  <span>Notes</span>
                  {pinnedRefs.length > 0 ? (
                    <span className="font-mono text-[10px] opacity-75">
                      {pinnedRefs.length}
                    </span>
                  ) : null}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <kbd className="hidden sm:inline-flex items-center rounded border border-line bg-paper px-1.5 py-0.5 font-mono text-[10px] text-ink-faint">
                  ⌘B
                </kbd>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close study sidebar"
                  className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
            </div>

            {/* ================= REFERENCE TAB ================= */}
            {activeTab === "reference" ? (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="shrink-0 space-y-2 border-b border-line bg-paper-raised/60 px-4 py-3">
                  <form onSubmit={handleSearchSubmit} className="relative">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-faint"
                      aria-hidden
                    />
                    <Input
                      ref={refSearchInputRef}
                      type="text"
                      value={refQuery}
                      onFocus={() => setRefSearchOpen(true)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRefQuery(val);
                        if (!val.trim()) setRefSearchHits([]);
                        setRefSearchOpen(true);
                      }}
                      placeholder={
                        refMode === "wiki"
                          ? "Look up CS / hardware topic on Wikipedia…"
                          : "Look up std::atomic, memory_order, compare_exchange…"
                      }
                      aria-label="Search reference or Wikipedia"
                      className="h-8.5 rounded-full border-line-strong bg-paper pr-24 pl-8 text-xs text-ink"
                    />
                    <div className="absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-0.5 rounded-full border border-line bg-paper-raised p-0.5">
                      <button
                        type="button"
                        onClick={() => setRefMode("cppref")}
                        className={cn(
                          "cursor-pointer rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors",
                          refMode === "cppref"
                            ? "bg-sun text-ink"
                            : "text-ink-soft hover:text-ink"
                        )}
                      >
                        C++ Ref
                      </button>
                      <button
                        type="button"
                        onClick={() => setRefMode("wiki")}
                        className={cn(
                          "cursor-pointer rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors",
                          refMode === "wiki"
                            ? "bg-sun text-ink"
                            : "text-ink-soft hover:text-ink"
                        )}
                      >
                        Wiki
                      </button>
                    </div>
                  </form>

                  {refMode === "cppref" &&
                  refSearchOpen &&
                  refQuery.trim() &&
                  refSearchHits.length > 0 ? (
                    <ul className="max-h-52 divide-y divide-line overflow-y-auto rounded-xl border border-line-strong bg-paper-raised shadow-[var(--shadow-float)]">
                      {refSearchHits.map((hit) => {
                        const lang: ReferenceLang = hit.urlPath.startsWith("/w/c/")
                          ? "c"
                          : "cpp";
                        return (
                          <li key={hit.urlPath}>
                            <button
                              type="button"
                              onClick={() => {
                                openReference({
                                  lang,
                                  path: hit.path,
                                  symbol: hit.name,
                                });
                                setRefSearchOpen(false);
                              }}
                              className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-sun-wash/40"
                            >
                              <span className="truncate font-mono font-medium text-ink">
                                {hit.name}
                              </span>
                              <span className="shrink-0 text-[10px] text-ink-faint">
                                {hit.type}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}

                  {(activeRef || wikiResult) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={!canGoBack}
                          onClick={() => navigateRefHistory(-1)}
                          aria-label="Back"
                          className="inline-flex size-6.5 cursor-pointer items-center justify-center rounded-full border border-line bg-paper text-ink-soft hover:text-ink disabled:cursor-default disabled:opacity-35"
                        >
                          <ArrowLeft className="size-3.5" aria-hidden />
                        </button>
                        <button
                          type="button"
                          disabled={!canGoForward}
                          onClick={() => navigateRefHistory(1)}
                          aria-label="Forward"
                          className="inline-flex size-6.5 cursor-pointer items-center justify-center rounded-full border border-line bg-paper text-ink-soft hover:text-ink disabled:cursor-default disabled:opacity-35"
                        >
                          <ArrowRight className="size-3.5" aria-hidden />
                        </button>
                      </div>

                      {activeRef && refMode === "cppref" ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (activeRefPinned) {
                                unpinReference(activeRef.lang, activeRef.path);
                              } else {
                                pinReference({
                                  lang: activeRef.lang,
                                  path: activeRef.path,
                                  title: activeRef.title,
                                  summary: activeRef.summary,
                                  href: activeRef.href,
                                });
                              }
                            }}
                            className={cn(
                              "inline-flex h-6.5 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium transition-colors",
                              activeRefPinned
                                ? "border-ink/25 bg-sun-wash text-ink"
                                : "border-line bg-paper text-ink-soft hover:text-ink"
                            )}
                          >
                            <Pin className="size-3" aria-hidden />
                            <span>{activeRefPinned ? "Pinned" : "Pin"}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              openAi(
                                buildAiContextFromRef(activeRef),
                                `Explain \`${activeRef.title}\` concisely: mental model, key overloads/parameters, and common traps.`,
                                { autoSend: true }
                              )
                            }
                            className="inline-flex h-6.5 cursor-pointer items-center gap-1 rounded-full border border-line bg-paper px-2.5 text-[11px] font-medium text-ink-soft hover:border-ink/40 hover:text-ink"
                          >
                            <Sparkles className="size-3" aria-hidden />
                            <span>Ask AI</span>
                          </button>

                          <Link
                            href={activeRef.href}
                            className="inline-flex h-6.5 items-center gap-1 rounded-full px-2 text-[11px] font-medium text-ink-soft hover:text-ink"
                          >
                            <span>Full</span>
                            <ExternalLink className="size-3" aria-hidden />
                          </Link>
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>

                {/* Reference body */}
                <div
                  ref={refBodyScrollRef}
                  className="min-h-0 flex-1 overflow-y-auto px-4 py-4"
                >
                  {refMode === "wiki" ? (
                    wikiLoading ? (
                      <div className="space-y-3">
                        <div className="h-5 w-1/2 animate-pulse rounded bg-paper-sunk" />
                        <div className="h-24 w-full animate-pulse rounded-xl bg-paper-sunk" />
                      </div>
                    ) : wikiResult?.found ? (
                      <div className="space-y-4 rounded-2xl border border-line bg-paper-raised p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 rounded-full bg-paper-sunk px-2 py-0.5 text-[10px] font-medium text-ink-soft uppercase tracking-wider">
                              <Globe className="size-2.5" aria-hidden />
                              Wikipedia
                            </span>
                            <h3 className="font-display text-xl font-[450] tracking-[-0.02em] text-ink">
                              {wikiResult.title}
                            </h3>
                            {wikiResult.description ? (
                              <p className="text-xs text-ink-faint">
                                {wikiResult.description}
                              </p>
                            ) : null}
                          </div>
                          {wikiResult.thumbnail ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={wikiResult.thumbnail}
                              alt=""
                              className="size-16 shrink-0 rounded-xl border border-line object-cover"
                            />
                          ) : null}
                        </div>

                        <p className="text-sm leading-relaxed text-ink-body">
                          {wikiResult.extract}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                          {effectiveAiCtx ? (
                            <button
                              type="button"
                              onClick={() =>
                                openAi(
                                  effectiveAiCtx,
                                  `Connect the concept "${wikiResult.title}" (${wikiResult.extract?.slice(0, 260) ?? ""}) to what I am studying in ${effectiveAiCtx.title}.`,
                                  { autoSend: true }
                                )
                              }
                              className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full bg-sun px-3 text-xs font-medium text-ink hover:brightness-95"
                            >
                              <Sparkles className="size-3" aria-hidden />
                              <span>Connect to C++ with AI</span>
                            </button>
                          ) : (
                            <span />
                          )}
                          {wikiResult.url ? (
                            <a
                              href={wikiResult.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-ink-soft underline decoration-line-strong underline-offset-3 hover:text-ink"
                            >
                              <span>Read on Wikipedia</span>
                              <ExternalLink className="size-3" aria-hidden />
                            </a>
                          ) : null}
                        </div>
                      </div>
                    ) : wikiResult ? (
                      <div className="space-y-2 rounded-2xl border border-line bg-paper-raised p-4 text-xs text-ink-soft">
                        <p>
                          No Wikipedia article summary matched{" "}
                          <strong className="text-ink">“{wikiQuery}”</strong>.
                        </p>
                        <p>Try a broader term such as “Memory ordering”, “Compare-and-swap”, or “Store buffer”.</p>
                      </div>
                    ) : (
                      <div className="space-y-3 rounded-2xl border border-line bg-paper-raised p-4 text-xs text-ink-soft">
                        <p className="font-medium text-ink">
                          Wikipedia concept lookup
                        </p>
                        <p className="leading-relaxed">
                          Search hardware or CS fundamentals (e.g.{" "}
                          <button
                            type="button"
                            onClick={() => openWikipedia("Memory ordering")}
                            className="underline cursor-pointer text-ink"
                          >
                            Memory ordering
                          </button>
                          ,{" "}
                          <button
                            type="button"
                            onClick={() => openWikipedia("Compare-and-swap")}
                            className="underline cursor-pointer text-ink"
                          >
                            Compare-and-swap
                          </button>
                          ,{" "}
                          <button
                            type="button"
                            onClick={() =>
                              openWikipedia("Load-link/store-conditional")
                            }
                            className="underline cursor-pointer text-ink"
                          >
                            LL/SC
                          </button>
                          ) without leaving the page.
                        </p>
                      </div>
                    )
                  ) : refLoading ? (
                    <div className="space-y-3">
                      <div className="h-5 w-2/3 animate-pulse rounded bg-paper-sunk" />
                      <div className="h-14 w-full animate-pulse rounded-xl bg-paper-sunk" />
                      <div className="h-44 w-full animate-pulse rounded-xl bg-paper-sunk" />
                    </div>
                  ) : refMissingQuery ? (
                    <div className="space-y-3 rounded-2xl border border-line bg-paper-raised p-4 text-xs text-ink-body">
                      <p>
                        No offline cppreference page matched{" "}
                        <code className="font-mono text-ink">
                          {refMissingQuery}
                        </code>
                        .
                      </p>
                      <button
                        type="button"
                        onClick={() => openWikipedia(refMissingQuery)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-sun px-3 text-xs font-medium text-ink hover:brightness-95"
                      >
                        <Globe className="size-3.5" aria-hidden />
                        <span>Look up “{refMissingQuery}” on Wikipedia</span>
                      </button>
                    </div>
                  ) : activeRef ? (
                    <div className="space-y-4">
                      <div className="space-y-2 border-b border-line pb-3.5">
                        <h3 className="font-mono text-sm font-semibold leading-snug text-ink [overflow-wrap:anywhere]">
                          {activeRef.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {activeRef.headers.map((h) => (
                            <span
                              key={h}
                              className="rounded-[var(--radius-chip)] bg-sun-wash px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-ink"
                            >
                              {h}
                            </span>
                          ))}
                          {activeRef.standards.slice(-3).map((s) => (
                            <span
                              key={s}
                              className="rounded-[var(--radius-chip)] border border-line bg-paper-raised px-1.5 py-0.5 font-mono text-[10.5px] text-ink-soft"
                            >
                              {s}
                            </span>
                          ))}
                        </div>
                        {activeRef.summary ? (
                          <p className="text-xs leading-relaxed text-ink-soft">
                            {activeRef.summary}
                          </p>
                        ) : null}
                      </div>

                      <article
                        data-workbench-article
                        onClick={handleRefArticleClick}
                        className="cppref cppref-workbench cppref-focus-mode"
                        dangerouslySetInnerHTML={{ __html: activeRef.bodyHtml }}
                      />
                    </div>
                  ) : (
                    <div className="space-y-5">
                      {pageContext?.cppreference &&
                      pageContext.cppreference.length > 0 ? (
                        <section className="space-y-2">
                          <p className="text-[11px] font-medium tracking-[0.06em] text-ink-soft uppercase">
                            Referenced on this page
                          </p>
                          <div className="space-y-1.5">
                            {pageContext.cppreference.map((ref) => (
                              <button
                                key={ref.path}
                                type="button"
                                onClick={() =>
                                  openReference({ lang: "cpp", path: ref.path })
                                }
                                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-line bg-paper-raised px-3 py-2 text-left transition-colors hover:border-line-strong hover:bg-sun-wash/35"
                              >
                                <div className="min-w-0">
                                  <div className="truncate font-mono text-xs font-medium text-ink">
                                    {ref.title}
                                  </div>
                                  <div className="truncate font-mono text-[10.5px] text-ink-faint">
                                    /w/cpp/{ref.path}
                                  </div>
                                </div>
                                <ArrowRight
                                  className="size-3.5 shrink-0 text-ink-faint"
                                  aria-hidden
                                />
                              </button>
                            ))}
                          </div>
                        </section>
                      ) : null}

                      {pageContext?.aiContext ? (
                        <section className="space-y-2">
                          <p className="text-[11px] font-medium tracking-[0.06em] text-ink-soft uppercase">
                            Background on Wikipedia
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              openWikipedia(pageContext.aiContext.title)
                            }
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-paper-raised px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-sun-wash/40"
                          >
                            <Globe className="size-3.5" aria-hidden />
                            <span>Look up “{pageContext.aiContext.title}”</span>
                          </button>
                        </section>
                      ) : null}

                      {pinnedRefs.length > 0 ? (
                        <section className="space-y-2">
                          <p className="text-[11px] font-medium tracking-[0.06em] text-ink-soft uppercase">
                            Pinned references
                          </p>
                          <div className="space-y-1.5">
                            {pinnedRefs.slice(0, 5).map((pin) => (
                              <button
                                key={`${pin.lang}:${pin.path}`}
                                type="button"
                                onClick={() =>
                                  openReference({
                                    lang: pin.lang,
                                    path: pin.path,
                                  })
                                }
                                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-line bg-paper-raised px-3 py-2 text-left text-xs hover:border-line-strong"
                              >
                                <span className="truncate font-mono font-medium text-ink">
                                  {pin.title}
                                </span>
                                <ArrowRight
                                  className="size-3.5 shrink-0 text-ink-faint"
                                  aria-hidden
                                />
                              </button>
                            ))}
                          </div>
                        </section>
                      ) : null}

                      <p className="rounded-xl border border-line bg-paper-sunk/60 px-3.5 py-2.5 text-xs leading-relaxed text-ink-soft">
                        Tip: Hover any <code className="font-mono text-ink">std::</code> symbol or link in an article for an instant summary + syntax popup, or click to inspect it right here without leaving your place.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {/* ================= ASK AI TAB ================= */}
            {activeTab === "ai" ? (
              <div className="flex min-h-0 flex-1 flex-col">
                {effectiveAiCtx ? (
                  <div className="shrink-0 space-y-2 border-b border-line bg-paper-raised/60 px-4 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-mono text-xs text-ink-soft">
                        {effectiveAiCtx.title}
                      </p>
                      {messages.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            stopStream();
                            setMessages([]);
                            setInteractionId(null);
                            setAiError(null);
                          }}
                          className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-full px-2 text-[11px] text-ink-faint hover:bg-ink/5 hover:text-ink"
                        >
                          <RotateCcw className="size-3" aria-hidden />
                          <span>New chat</span>
                        </button>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={buildStudioHref(effectiveAiCtx)}
                        className="inline-flex h-6.5 items-center gap-1 rounded-full border border-line-strong bg-paper px-2.5 text-[11px] font-medium text-ink hover:border-ink/40"
                      >
                        <NotebookLmIcon className="size-3" />
                        <span>Studio</span>
                      </Link>
                      <Link
                        href={buildStudioHref(effectiveAiCtx, "audio")}
                        className="inline-flex h-6.5 items-center gap-1 rounded-full border border-line-strong bg-paper px-2.5 text-[11px] font-medium text-ink hover:border-ink/40"
                      >
                        <Headphones className="size-3" aria-hidden />
                        <span>Audio</span>
                      </Link>
                      <button
                        type="button"
                        onMouseEnter={warmPageMarkdown}
                        onFocus={warmPageMarkdown}
                        onClick={handleOpenGeminiWeb}
                        className="inline-flex h-6.5 cursor-pointer items-center gap-1 rounded-full px-2 text-[11px] font-medium text-ink-soft hover:bg-ink/5 hover:text-ink"
                      >
                        {copiedWebPrompt ? (
                          <Check
                            className="size-3 text-[color:var(--right)]"
                            aria-hidden
                          />
                        ) : (
                          <Copy className="size-3" aria-hidden />
                        )}
                        <span>
                          {copiedWebPrompt
                            ? "Copied — ⌘V in Gemini"
                            : "gemini.google.com"}
                        </span>
                        <ExternalLink className="size-2.5" aria-hidden />
                      </button>
                    </div>
                  </div>
                ) : null}

                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
                  <GeminiKeyBanner
                    configured={configured}
                    sessionKey={sessionKey}
                    persistence={persistence}
                    onSaveKey={handleSaveKey}
                    onClearKey={clearSessionKey}
                    fallbackPrompt={fallbackPrompt}
                    onWarmFallback={
                      effectiveAiCtx ? warmPageMarkdown : undefined
                    }
                    compact
                  />

                  {!effectiveAiCtx ? (
                    <div className="rounded-2xl border border-line bg-paper-raised p-4 text-xs leading-relaxed text-ink-soft">
                      Open any study topic or reference page (or peek a C++ symbol in the{" "}
                      <button
                        type="button"
                        onClick={() => setActiveTab("reference")}
                        className="cursor-pointer font-medium text-ink underline"
                      >
                        Reference
                      </button>{" "}
                      tab) to ask grounded AI questions.
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="space-y-4 pt-1">
                      <div className="space-y-2 rounded-2xl border border-line bg-paper-raised p-4">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-ink">
                          <Sparkles
                            className="size-3.5 text-ink-soft"
                            aria-hidden
                          />
                          <span>
                            {attachedSelection
                              ? "Ready with your highlighted selection"
                              : "Grounded on this page"}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-ink-soft">
                          {attachedSelection ? (
                            <>
                              Your highlighted excerpt is attached below. Pick a prompt or type your own question.
                            </>
                          ) : (
                            <>
                              Highlight any phrase or symbol on the left, or ask anything about{" "}
                              <strong className="font-medium text-ink">
                                {effectiveAiCtx.title}
                              </strong>
                              .
                            </>
                          )}
                        </p>
                      </div>

                      <div className="space-y-2">
                        <div className="text-[11px] font-medium tracking-wider text-ink-faint uppercase">
                          Try asking
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {visiblePrompts.map((prompt) => (
                            <button
                              key={prompt}
                              type="button"
                              disabled={streaming}
                              onClick={() => {
                                const hasKey =
                                  configured === true ||
                                  Boolean(sessionKey.trim());
                                if (!hasKey) {
                                  setDraft(prompt);
                                  setConnectNotice(
                                    "Connect Gemini above to send this prompt."
                                  );
                                  return;
                                }
                                const sel = attachedSelection || undefined;
                                setAttachedSelection("");
                                setConnectNotice(null);
                                void sendAiMessage(
                                  prompt,
                                  effectiveAiCtx,
                                  messages,
                                  interactionId,
                                  sel
                                );
                              }}
                              className="cursor-pointer rounded-full border border-line-strong bg-paper-raised px-3 py-1.5 text-left text-xs text-ink transition-colors hover:border-ink/40 hover:bg-sun-wash/50 disabled:opacity-50"
                            >
                              {prompt}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={cn(
                        "flex flex-col gap-1",
                        msg.role === "user" ? "items-end" : "items-start"
                      )}
                    >
                      <span className="px-1 text-[10px] font-medium tracking-wider text-ink-faint uppercase">
                        {msg.role === "user" ? "You" : "Gemini"}
                      </span>
                      {msg.role === "user" ? (
                        <div className="max-w-[88%] space-y-2 rounded-2xl bg-sun-wash px-3.5 py-2.5 text-sm leading-relaxed text-ink">
                          {msg.selectedText ? (
                            <blockquote className="line-clamp-3 border-l-2 border-ink/35 pl-2.5 font-mono text-[11px] leading-snug text-ink-soft">
                              {msg.selectedText}
                            </blockquote>
                          ) : null}
                          <p className="whitespace-pre-wrap">{msg.text}</p>
                        </div>
                      ) : (
                        <div className="w-full rounded-2xl border border-line bg-paper-raised px-3.5 py-3">
                          {msg.text ? (
                            <AiMarkdown content={msg.text} />
                          ) : (
                            <div className="flex items-center gap-2 text-xs text-ink-faint">
                              <span className="size-1.5 animate-pulse rounded-full bg-sun-deep" />
                              <span>Reading page context…</span>
                            </div>
                          )}
                          {msg.streaming && msg.text ? (
                            <span className="mt-1 inline-block h-3.5 w-1.5 animate-pulse rounded-xs bg-ink/40 align-middle" />
                          ) : null}
                        </div>
                      )}
                    </div>
                  ))}

                  {aiError ? (
                    <div className="rounded-2xl border border-[color:var(--wrong)]/25 bg-wrong-wash px-3.5 py-2.5 text-xs text-wrong">
                      {aiError}
                    </div>
                  ) : null}

                  <div ref={bottomRef} />
                </div>

                {/* Composer */}
                <form
                  onSubmit={handleSubmitAi}
                  className="shrink-0 space-y-2 border-t border-line bg-paper-raised px-4 py-3"
                >
                  {attachedSelection ? (
                    <div className="flex items-start justify-between gap-2 rounded-xl border border-sun-deep/40 bg-sun-wash/55 px-3 py-2 text-xs">
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-[10px] font-semibold tracking-wider text-ink-soft uppercase">
                          Highlighted excerpt
                        </div>
                        <p className="line-clamp-3 font-mono text-[11px] leading-snug text-ink">
                          “{attachedSelection}”
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAttachedSelection("")}
                        aria-label="Remove highlighted excerpt"
                        className="shrink-0 cursor-pointer rounded-full p-0.5 text-ink-soft hover:bg-ink/10 hover:text-ink"
                      >
                        <X className="size-3.5" aria-hidden />
                      </button>
                    </div>
                  ) : null}

                  {connectNotice ? (
                    <p className="rounded-xl border border-line-strong bg-sun-wash/45 px-3 py-1.5 text-xs text-ink-soft">
                      {connectNotice}
                    </p>
                  ) : null}

                  <div className="flex items-end gap-2">
                    <Textarea
                      value={draft}
                      onChange={(e) => {
                        setDraft(e.target.value);
                        if (connectNotice) setConnectNotice(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleSubmitAi();
                        }
                      }}
                      placeholder={
                        attachedSelection
                          ? "Ask about your highlighted excerpt…"
                          : effectiveAiCtx
                            ? `Ask about ${effectiveAiCtx.title}…`
                            : "Open a topic or reference page first…"
                      }
                      rows={2}
                      className="min-h-11 max-h-32 resize-none rounded-2xl border-line-strong bg-paper px-3.5 py-2 text-sm text-ink"
                    />
                    {streaming ? (
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        onClick={stopStream}
                        aria-label="Stop response"
                        className="shrink-0 cursor-pointer"
                      >
                        <Square className="size-3.5" aria-hidden />
                      </Button>
                    ) : (
                      <Button
                        type="submit"
                        size="icon"
                        disabled={!draft.trim() || !effectiveAiCtx}
                        aria-label="Send message"
                        className="shrink-0 cursor-pointer"
                      >
                        <ArrowUp className="size-4" aria-hidden />
                      </Button>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-ink-faint">
                    <span className="truncate">
                      {effectiveAiCtx
                        ? `Grounded · ${chatModel}`
                        : "No active page"}
                    </span>
                    <span>Enter to send</span>
                  </div>
                </form>
              </div>
            ) : null}

            {/* ================= NOTES TAB ================= */}
            {activeTab === "notes" ? (
              <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-4">
                {/* Pinned References */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-medium tracking-[0.06em] text-ink-soft uppercase">
                      Pinned references ({pinnedRefs.length})
                    </p>
                    {pinnedRefs.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => persistPinned([])}
                        className="cursor-pointer text-[11px] text-ink-faint hover:text-ink"
                      >
                        Clear all
                      </button>
                    ) : null}
                  </div>
                  {pinnedRefs.length === 0 ? (
                    <p className="rounded-xl border border-line bg-paper-raised px-3.5 py-3 text-xs leading-relaxed text-ink-soft">
                      Pin C++ reference cards from the Reference tab to keep syntax &amp; rules one keystroke away while reading or taking quizzes.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {pinnedRefs.map((pin) => (
                        <li
                          key={`${pin.lang}:${pin.path}`}
                          className="flex items-start justify-between gap-2 rounded-xl border border-line bg-paper-raised p-3"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              openReference({ lang: pin.lang, path: pin.path })
                            }
                            className="min-w-0 flex-1 cursor-pointer text-left"
                          >
                            <div className="truncate font-mono text-xs font-medium text-ink hover:underline">
                              {pin.title}
                            </div>
                            {pin.summary ? (
                              <p className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-ink-soft">
                                {pin.summary}
                              </p>
                            ) : null}
                          </button>
                          <button
                            type="button"
                            onClick={() => unpinReference(pin.lang, pin.path)}
                            aria-label={`Unpin ${pin.title}`}
                            className="shrink-0 cursor-pointer rounded-full p-1 text-ink-faint hover:bg-ink/5 hover:text-ink"
                          >
                            <X className="size-3.5" aria-hidden />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* Page Mental Models & Key Rules */}
                {pageContext?.keyTakeaways &&
                pageContext.keyTakeaways.length > 0 ? (
                  <section className="space-y-2.5 border-t border-line pt-5">
                    <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-[0.06em] text-ink-soft uppercase">
                      <Lightbulb className="size-3.5 text-sun-deep" aria-hidden />
                      <span>Key rules on this page</span>
                    </p>
                    <ul className="space-y-2">
                      {pageContext.keyTakeaways.map((item, idx) => (
                        <li
                          key={idx}
                          className={cn(
                            "rounded-xl px-3.5 py-2.5 text-xs leading-relaxed text-ink-body",
                            item.kind === "mental-model" &&
                              "bg-sun-wash/70 border border-sun-deep/20",
                            item.kind === "pitfall" &&
                              "border-l-4 border-ink bg-paper-sunk/80",
                            item.kind === "remember" &&
                              "border border-line bg-paper-raised"
                          )}
                        >
                          <span className="mr-1.5 font-semibold text-ink">
                            {item.kind === "mental-model"
                              ? "Mental model:"
                              : item.kind === "pitfall"
                                ? "Pitfall:"
                                : "Remember:"}
                          </span>
                          {item.text}
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}

                {/* ISO C++ Clauses */}
                {pageContext?.clauses && pageContext.clauses.length > 0 ? (
                  <section className="space-y-2.5 border-t border-line pt-5">
                    <p className="text-[11px] font-medium tracking-[0.06em] text-ink-soft uppercase">
                      ISO C++ standard clauses
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {pageContext.clauses.map((clause) => (
                        <a
                          key={clause}
                          href={standardRefToUrl(clause)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-[var(--radius-chip)] border border-line bg-paper-raised px-2 py-1 font-mono text-xs text-ink-soft hover:border-ink/40 hover:text-ink"
                        >
                          <span>{clause}</span>
                          <ExternalLink className="size-2.5" aria-hidden />
                        </a>
                      ))}
                    </div>
                  </section>
                ) : null}
              </div>
            ) : null}
          </aside>
        </>
      ) : null}
    </StudyWorkbenchContext.Provider>
  );
}
