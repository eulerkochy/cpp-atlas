"use client";

import { createContext, useContext } from "react";
import type { SkillRef } from "@/lib/socratic";

export interface SocraticTopicDescriptor {
  slug: string;
  title: string;
  skills: SkillRef[];
}

export const SOCRATIC_OPEN_EVENT = "cppatlas:open-socratic";

function isTopicDescriptor(value: unknown): value is SocraticTopicDescriptor {
  return (
    Boolean(value) &&
    typeof value === "object" &&
    typeof (value as SocraticTopicDescriptor).slug === "string" &&
    typeof (value as SocraticTopicDescriptor).title === "string" &&
    Array.isArray((value as SocraticTopicDescriptor).skills)
  );
}

/**
 * Opens the unified Socratic Tutor drawer from anywhere in the app.
 * Accepts an optional topic descriptor or slug; DOM events passed directly as
 * `onClick={openSocraticTutor}` are ignored safely.
 */
export function openSocraticTutor(target?: unknown) {
  if (typeof window === "undefined") return;
  const detail =
    typeof target === "string" || isTopicDescriptor(target) ? target : null;
  window.dispatchEvent(new CustomEvent(SOCRATIC_OPEN_EVENT, { detail }));
}

export interface SocraticTutorContextValue {
  registerPageTopic: (topic: SocraticTopicDescriptor | null) => void;
  openTutor: (target?: SocraticTopicDescriptor | string) => void;
}

export const SocraticTutorContext =
  createContext<SocraticTutorContextValue | null>(null);

export function useSocraticTutor(): SocraticTutorContextValue {
  const ctx = useContext(SocraticTutorContext);
  if (!ctx) {
    throw new Error(
      "useSocraticTutor must be used inside SocraticTutorProvider"
    );
  }
  return ctx;
}
