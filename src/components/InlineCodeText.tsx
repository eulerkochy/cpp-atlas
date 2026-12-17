import type { ReactNode } from "react";

const INLINE_CODE_CLASS =
  "rounded-[5px] border border-ink/12 bg-ink/[0.055] px-[0.34em] py-[0.06em] font-mono text-[0.86em] font-normal tracking-normal text-ink [overflow-wrap:anywhere]";

/** Plain quiz text with `backtick` or ``double-backtick`` spans rendered as inline code. */
export function InlineCodeText({ text }: { text: string }) {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let key = 0;

  while (cursor < text.length) {
    const open = text.indexOf("`", cursor);
    if (open === -1) {
      nodes.push(text.slice(cursor));
      break;
    }

    let ticks = 1;
    while (text[open + ticks] === "`") ticks++;

    // Only support 1- or 2-backtick inline spans; longer runs are left literal.
    if (ticks <= 2) {
      const closeStr = "`".repeat(ticks);
      let close = text.indexOf(closeStr, open + ticks);
      while (close !== -1 && text[close + ticks] === "`") {
        const runLen = text.slice(close).match(/^`+/)?.[0].length ?? ticks;
        close = text.indexOf(closeStr, close + runLen);
      }

      if (close !== -1) {
        let codeContent = text.slice(open + ticks, close);
        if (!codeContent.includes("\n") && codeContent.trim().length > 0) {
          if (open > cursor) {
            nodes.push(text.slice(cursor, open));
          }
          if (
            ticks > 1 &&
            codeContent.length >= 2 &&
            codeContent.startsWith(" ") &&
            codeContent.endsWith(" ")
          ) {
            codeContent = codeContent.slice(1, -1);
          }
          nodes.push(
            <code key={key++} className={INLINE_CODE_CLASS}>
              {codeContent}
            </code>
          );
          cursor = close + ticks;
          continue;
        }
      }
    }

    nodes.push(text.slice(cursor, open + ticks));
    cursor = open + ticks;
  }

  return <>{nodes}</>;
}
