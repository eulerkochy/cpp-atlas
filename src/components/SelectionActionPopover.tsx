"use client";

import { useCallback, useEffect, useState } from "react";
import { BookOpen, Globe, Sparkles } from "lucide-react";
import { useStudyWorkbench } from "@/components/StudyWorkbenchContext";

interface SelectionPillState {
  text: string;
  x: number;
  y: number;
  placeBelow: boolean;
}

function getElementForNode(node: Node | null): Element | null {
  if (!node) return null;
  return node.nodeType === Node.ELEMENT_NODE
    ? (node as Element)
    : node.parentElement;
}

function isDisallowedContainer(el: Element | null): boolean {
  if (!el) return true;
  if (
    el.closest(
      "input, textarea, select, [contenteditable='true'], [data-workbench-root], [data-selection-popover], [data-ref-hover-card]"
    )
  ) {
    return true;
  }
  return !el.closest("main#main");
}

export function SelectionActionPopover() {
  const { openAi, openReference, openWikipedia, setActiveSelection } =
    useStudyWorkbench();
  const [pill, setPill] = useState<SelectionPillState | null>(null);

  const syncSelection = useCallback(
    (showPill: boolean) => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
        setActiveSelection("");
        setPill(null);
        return;
      }

      const anchorEl = getElementForNode(sel.anchorNode);
      const focusEl = getElementForNode(sel.focusNode);
      if (isDisallowedContainer(anchorEl) || isDisallowedContainer(focusEl)) {
        setPill(null);
        return;
      }

      const text = sel.toString().replace(/\s+\n/g, "\n").trim();
      if (text.length < 2) {
        setActiveSelection("");
        setPill(null);
        return;
      }

      const clipped = text.slice(0, 2000);
      setActiveSelection(clipped);

      if (!showPill) return;

      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        setPill(null);
        return;
      }

      const placeBelow = rect.top < 112;
      const x = Math.max(
        140,
        Math.min(window.innerWidth - 140, rect.left + rect.width / 2)
      );
      const y = placeBelow ? rect.bottom + 10 : rect.top - 10;

      setPill({ text: clipped, x, y, placeBelow });
    },
    [setActiveSelection]
  );

  useEffect(() => {
    const onMouseUp = () => {
      // Wait one tick so the browser finalizes click-clearing vs drag-selection
      window.setTimeout(() => syncSelection(true), 10);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPill(null);
        return;
      }
      if (e.shiftKey || e.key === "Shift") {
        syncSelection(true);
      }
    };
    const onSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        setActiveSelection("");
        setPill(null);
      } else {
        const anchorEl = getElementForNode(sel.anchorNode);
        if (!isDisallowedContainer(anchorEl)) {
          const t = sel.toString().trim();
          if (t.length >= 2) {
            setActiveSelection(t.slice(0, 2000));
          }
        }
      }
    };
    const onScrollOrResize = () => {
      setPill(null);
    };

    document.addEventListener("mouseup", onMouseUp);
    document.addEventListener("keyup", onKeyUp);
    document.addEventListener("selectionchange", onSelectionChange);
    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });

    return () => {
      document.removeEventListener("mouseup", onMouseUp);
      document.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("selectionchange", onSelectionChange);
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [setActiveSelection, syncSelection]);

  if (!pill) return null;

  const isSingleShortPhrase =
    !pill.text.includes("\n") && pill.text.length <= 64;
  const isWikiEligible =
    !pill.text.includes("\n") && pill.text.length <= 80;

  return (
    <div
      data-selection-popover
      role="toolbar"
      aria-label="Actions for selected text"
      style={{
        left: `${pill.x}px`,
        top: `${pill.y}px`,
        transform: pill.placeBelow
          ? "translate(-50%, 0)"
          : "translate(-50%, -100%)",
      }}
      className="fixed z-50 flex items-center gap-0.5 rounded-full border border-line-strong bg-paper-raised/95 p-1 shadow-[var(--shadow-float)] backdrop-blur-md animate-in fade-in zoom-in-95 duration-150"
    >
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          openAi(undefined, undefined, { selectedText: pill.text });
          setPill(null);
        }}
        className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full bg-sun px-2.5 text-xs font-medium text-ink transition-transform hover:brightness-95"
      >
        <Sparkles className="size-3" aria-hidden />
        <span>Ask AI</span>
      </button>

      {isSingleShortPhrase ? (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            openReference({ query: pill.text });
            setPill(null);
          }}
          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-medium text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink"
        >
          <BookOpen className="size-3" aria-hidden />
          <span>Ref</span>
        </button>
      ) : null}

      {isWikiEligible ? (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            openWikipedia(pill.text);
            setPill(null);
          }}
          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-medium text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink"
        >
          <Globe className="size-3" aria-hidden />
          <span>Wiki</span>
        </button>
      ) : null}
    </div>
  );
}
