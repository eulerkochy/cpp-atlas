"use client";

import { createContext, useContext, useEffect } from "react";
import type { AiPageContext } from "@/lib/ai-links";
import type { ReferenceLang } from "@/types/cpp";

export type WorkbenchTab = "reference" | "ai" | "notes";

export interface WorkbenchRefTarget {
  lang?: ReferenceLang;
  path?: string;
  query?: string;
  symbol?: string;
}

export interface PinnedRefItem {
  lang: ReferenceLang;
  path: string;
  title: string;
  summary: string;
  href: string;
}

export interface PageTakeaway {
  kind: "mental-model" | "pitfall" | "remember";
  text: string;
}

export interface PageCppRefItem {
  title: string;
  path: string;
  href: string;
  local: boolean;
}

export interface PageWorkbenchContext {
  aiContext: AiPageContext;
  clauses?: string[];
  cppreference?: PageCppRefItem[];
  keyTakeaways?: PageTakeaway[];
}

export interface OpenAiOptions {
  selectedText?: string;
  autoSend?: boolean;
}

export const WORKBENCH_EVENT = "cppatlas:workbench";

export type WorkbenchEventDetail =
  | { type: "toggle" }
  | { type: "open"; tab?: WorkbenchTab }
  | { type: "close" };

export function openStudyWorkbench(tab?: WorkbenchTab) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<WorkbenchEventDetail>(WORKBENCH_EVENT, {
      detail: { type: "open", tab },
    })
  );
}

export function toggleStudyWorkbench() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<WorkbenchEventDetail>(WORKBENCH_EVENT, {
      detail: { type: "toggle" },
    })
  );
}

export interface StudyWorkbenchContextValue {
  open: boolean;
  activeTab: WorkbenchTab;
  setActiveTab: (tab: WorkbenchTab) => void;
  toggleWorkbench: () => void;
  openWorkbench: (tab?: WorkbenchTab) => void;
  closeWorkbench: () => void;
  pageContext: PageWorkbenchContext | null;
  registerPageContext: (ctx: PageWorkbenchContext | null) => void;
  openReference: (ref: WorkbenchRefTarget) => void;
  openWikipedia: (query: string) => void;
  openAi: (
    ctx?: AiPageContext,
    initialPrompt?: string,
    options?: OpenAiOptions
  ) => void;
  pinnedRefs: PinnedRefItem[];
  pinReference: (item: PinnedRefItem) => void;
  unpinReference: (lang: ReferenceLang, path: string) => void;
  isPinned: (lang: ReferenceLang, path: string) => boolean;
  activeSelection: string;
  setActiveSelection: (text: string) => void;
}

export const StudyWorkbenchContext =
  createContext<StudyWorkbenchContextValue | null>(null);

export function useStudyWorkbench(): StudyWorkbenchContextValue {
  const ctx = useContext(StudyWorkbenchContext);
  if (!ctx) {
    throw new Error(
      "useStudyWorkbench must be used inside StudyWorkbenchProvider"
    );
  }
  return ctx;
}

/**
 * Registers the active topic or reference page context with the StudyWorkbench
 * without converting the parent route into a client component.
 */
export function WorkbenchPageBridge({
  context,
}: {
  context: PageWorkbenchContext;
}) {
  const { registerPageContext } = useStudyWorkbench();

  useEffect(() => {
    registerPageContext(context);
    return () => registerPageContext(null);
  }, [context, registerPageContext]);

  return null;
}
