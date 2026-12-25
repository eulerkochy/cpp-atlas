import type { ReactNode } from "react";

const INLINE_CODE_CLASS =
  "rounded-[5px] border border-ink/12 bg-ink/[0.055] px-[0.34em] py-[0.06em] font-mono text-[0.86em] font-normal tracking-normal text-ink [overflow-wrap:anywhere]";

type Atom = string | { code: string };

const ITALIC_OPEN_PREV_RE = /[\s([{"'—–-]/;
const ITALIC_CLOSE_NEXT_RE = /[\s.,;:!?)\]}"'—–-]/;

function isWhitespaceAtom(atom: Atom | undefined): boolean {
  return atom === undefined || (typeof atom === "string" && /\s/.test(atom));
}

function isNewlineAtom(atom: Atom): boolean {
  return atom === "\n";
}

function isStarAt(atoms: Atom[], i: number): boolean {
  return atoms[i] === "*";
}

function isDoubleStarAt(atoms: Atom[], i: number): boolean {
  return atoms[i] === "*" && atoms[i + 1] === "*";
}

/**
 * Phase 1: tokenize 1- and 2-backtick inline code spans into atoms so asterisks
 * inside code (e.g. `int**`, `*this`, `/*DryRun*\/`) are never parsed as emphasis,
 * while still allowing code spans inside bold/italic (e.g. **`std::from_chars`**).
 */
function tokenizeToAtoms(text: string): Atom[] {
  const atoms: Atom[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const open = text.indexOf("`", cursor);
    if (open === -1) {
      for (const ch of text.slice(cursor)) atoms.push(ch);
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
          for (const ch of text.slice(cursor, open)) atoms.push(ch);
          if (
            ticks > 1 &&
            codeContent.length >= 2 &&
            codeContent.startsWith(" ") &&
            codeContent.endsWith(" ")
          ) {
            codeContent = codeContent.slice(1, -1);
          }
          atoms.push({ code: codeContent });
          cursor = close + ticks;
          continue;
        }
      }
    }

    for (const ch of text.slice(cursor, open + ticks)) atoms.push(ch);
    cursor = open + ticks;
  }

  return atoms;
}

function findDoubleStarClose(atoms: Atom[], start: number): number {
  for (let j = start; j < atoms.length - 1; j++) {
    if (isNewlineAtom(atoms[j])) return -1;
    if (
      j > start &&
      isDoubleStarAt(atoms, j) &&
      !isWhitespaceAtom(atoms[j - 1])
    ) {
      return j;
    }
  }
  return -1;
}

function findSingleStarClose(atoms: Atom[], start: number): number {
  for (let j = start; j < atoms.length; j++) {
    if (isNewlineAtom(atoms[j])) return -1;
    if (isDoubleStarAt(atoms, j)) {
      j++; // Skip past bold delimiter pair
      continue;
    }
    if (j > start && isStarAt(atoms, j) && !isWhitespaceAtom(atoms[j - 1])) {
      const next = atoms[j + 1];
      if (
        next === undefined ||
        (typeof next === "string" && ITALIC_CLOSE_NEXT_RE.test(next))
      ) {
        return j;
      }
    }
  }
  return -1;
}

/**
 * Phase 2: recursively render **bold**, *italic*, and `code` atoms, merging
 * adjacent plain characters back into single string children.
 */
function renderAtoms(
  atoms: Atom[],
  nextKey: () => number
): ReactNode[] {
  const nodes: ReactNode[] = [];
  let buffer = "";

  const flush = () => {
    if (buffer) {
      nodes.push(buffer);
      buffer = "";
    }
  };

  let i = 0;
  while (i < atoms.length) {
    const atom = atoms[i];

    if (typeof atom !== "string") {
      flush();
      nodes.push(
        <code key={nextKey()} className={INLINE_CODE_CLASS}>
          {atom.code}
        </code>
      );
      i++;
      continue;
    }

    if (isDoubleStarAt(atoms, i) && !isWhitespaceAtom(atoms[i + 2])) {
      const close = findDoubleStarClose(atoms, i + 2);
      if (close !== -1) {
        flush();
        nodes.push(
          <strong key={nextKey()} className="font-semibold text-ink">
            {renderAtoms(atoms.slice(i + 2, close), nextKey)}
          </strong>
        );
        i = close + 2;
        continue;
      }
    }

    if (
      isStarAt(atoms, i) &&
      !isDoubleStarAt(atoms, i) &&
      !isWhitespaceAtom(atoms[i + 1])
    ) {
      const prev = atoms[i - 1];
      const validOpen =
        prev === undefined ||
        (typeof prev === "string" && ITALIC_OPEN_PREV_RE.test(prev));
      if (validOpen) {
        const close = findSingleStarClose(atoms, i + 1);
        if (close !== -1) {
          flush();
          nodes.push(
            <em key={nextKey()} className="italic">
              {renderAtoms(atoms.slice(i + 1, close), nextKey)}
            </em>
          );
          i = close + 1;
          continue;
        }
      }
    }

    buffer += atom;
    i++;
  }

  flush();
  return nodes;
}

/**
 * Plain quiz and course prose with inline `code` / ``code``, **bold**, and
 * *italic* spans rendered safely as React elements.
 */
export function InlineCodeText({ text }: { text: string }) {
  let key = 0;
  const nextKey = () => key++;
  return <>{renderAtoms(tokenizeToAtoms(text), nextKey)}</>;
}
