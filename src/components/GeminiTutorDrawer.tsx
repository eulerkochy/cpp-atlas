"use client";

import { useCallback, type ReactNode } from "react";
import { useStudyWorkbench } from "@/components/StudyWorkbenchContext";
import type { AiPageContext } from "@/lib/ai-links";

export interface TutorOpenOptions {
  selectedText?: string;
  autoSend?: boolean;
}

interface TutorContextValue {
  openTutor: (
    ctx: AiPageContext,
    initialPrompt?: string,
    options?: TutorOpenOptions
  ) => void;
}

/**
 * Backward-compatible hook that routes "Ask Gemini" actions into the
 * non-blocking docked StudyWorkbench AI tab.
 */
export function useGeminiTutor(): TutorContextValue {
  const { openAi } = useStudyWorkbench();

  const openTutor = useCallback(
    (
      ctx: AiPageContext,
      initialPrompt?: string,
      options?: TutorOpenOptions
    ) => {
      openAi(ctx, initialPrompt, options);
    },
    [openAi]
  );

  return { openTutor };
}

/**
 * Pass-through provider preserved for layout compatibility; actual UI lives in
 * StudyWorkbenchProvider.
 */
export function GeminiTutorProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
