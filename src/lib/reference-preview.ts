import {
  extractAllSignatures,
  getReferencePage,
  stripTags,
} from "@/lib/cppref-engine";
import {
  getReferenceChildren,
  getReferenceEntry,
  getReferencePageData,
  listedReferenceEntries,
  referenceHref,
  type ReferenceIndexEntry,
} from "@/lib/reference";
import type { PageSignatureInsight, ReferenceLang } from "@/types/cpp";
import type {
  ReferencePreviewPayload,
  ReferenceSheetPayload,
} from "@/types/reference-preview";

export type { ReferencePreviewPayload, ReferenceSheetPayload };

function cleanSummaryText(raw: string): string {
  return raw
    .replace(/(\S)\((until|since)\s+(C\+\+\d+|C\d+)\)/gi, "$1 ($2 $3)")
    .replace(/\)(?=[A-Za-z0-9_])/g, ") ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractReturnValue(html: string): string | undefined {
  const m = html.match(
    /<h[23]\b[^>]*\bid="Return_value"[^>]*>[\s\S]*?<\/h[23]>\s*<p\b[^>]*>([\s\S]*?)<\/p>/i
  );
  if (!m) return undefined;
  const text = cleanSummaryText(stripTags(m[1]));
  if (!text) return undefined;
  if (text.length <= 220) return text;
  const clipped = text.slice(0, 217);
  const lastSpace = clipped.lastIndexOf(" ");
  return (lastSpace > 140 ? clipped.slice(0, lastSpace) : clipped) + "…";
}

function isVolatileSignature(code: string): boolean {
  return /\)\s*(?:const\s+)?volatile\b/.test(code) || /\bvolatile\s+noexcept\b/.test(code);
}

function prioritizeSignatures(
  all: PageSignatureInsight[],
  symbol?: string,
  cap = 4
): PageSignatureInsight[] {
  if (all.length === 0) return [];
  const sym = symbol?.trim().toLowerCase();
  const matchesSym = (code: string) =>
    Boolean(sym && code.toLowerCase().includes(sym));

  const sorted = [...all].sort((a, b) => {
    const aMatch = matchesSym(a.code) ? 0 : 1;
    const bMatch = matchesSym(b.code) ? 0 : 1;
    if (aMatch !== bMatch) return aMatch - bMatch;

    const aVol = isVolatileSignature(a.code) ? 1 : 0;
    const bVol = isVolatileSignature(b.code) ? 1 : 0;
    return aVol - bVol;
  });

  return sorted.slice(0, cap);
}

function resolveNonRedirectEntry(
  lang: ReferenceLang,
  rawPath: string
): ReferenceIndexEntry | undefined {
  const entry = getReferenceEntry(lang, rawPath);
  if (!entry) return undefined;
  if (entry.kind === "redirect") {
    if (entry.redirectTo === undefined) return undefined;
    const target = getReferenceEntry(lang, entry.redirectTo);
    if (!target || target.kind === "redirect") return undefined;
    return target;
  }
  return entry;
}

export function buildReferencePreview(
  lang: ReferenceLang,
  rawPath: string,
  options?: { symbol?: string; includeBody?: boolean }
): ReferencePreviewPayload | ReferenceSheetPayload | null {
  const entry = resolveNonRedirectEntry(lang, rawPath);
  if (!entry) return null;

  const page = getReferencePage(lang, entry.path);
  if (!page) return null;
  const rawData = getReferencePageData(lang, entry);

  const { signatures: allSignatures, totalSignatures } = extractAllSignatures(
    rawData.html,
    16
  );

  const previewSigs = prioritizeSignatures(
    allSignatures,
    options?.symbol,
    options?.includeBody ? 16 : 3
  );

  const base: ReferencePreviewPayload = {
    lang,
    path: page.pagePath,
    href: referenceHref(lang, page.pagePath),
    title: page.title,
    summary: cleanSummaryText(page.summary),
    standards: page.cppStandards,
    headers: page.insights.definedInHeaders,
    signatures: previewSigs,
    totalSignatures,
    returnValue: extractReturnValue(rawData.html),
    originalUrl: page.originalUrl,
    domain: page.domain,
    breadcrumbs: page.breadcrumbs,
  };

  if (options?.includeBody) {
    return {
      ...base,
      bodyHtml: page.bodyHtml,
      headings: page.headings,
    };
  }

  return base;
}

// ---------------------------------------------------------------------------
// C++ Symbol Resolver for Inline Code Spans
// ---------------------------------------------------------------------------

interface SymbolIndex {
  byQualified: Map<string, ReferenceIndexEntry>;
  byLeaf: Map<string, ReferenceIndexEntry[]>;
  byPath: Map<string, ReferenceIndexEntry>;
}

const SKIP_PREFIXES = ["experimental/", "symbol_index/", "compiler_support/"];

const NOISY_UNQUALIFIED = new Set([
  "int",
  "bool",
  "char",
  "void",
  "auto",
  "const",
  "static",
  "struct",
  "class",
  "enum",
  "return",
  "while",
  "for",
  "if",
  "else",
  "true",
  "false",
  "nullptr",
  "main",
  "this",
  "new",
  "delete",
  "t",
  "u",
  "n",
  "size",
  "data",
  "value",
  "state",
  "type",
  "name",
  "node",
  "next",
  "head",
  "tail",
  "count",
  "index",
  "result",
  "error",
  "flag",
  "lock",
  "wait",
  "load",
  "store",
  "push",
  "pop",
  "begin",
  "end",
  "get",
  "set",
]);

const MEMORY_ORDER_ENUM_VALUES = new Set([
  "memory_order_relaxed",
  "memory_order_consume",
  "memory_order_acquire",
  "memory_order_release",
  "memory_order_acq_rel",
  "memory_order_seq_cst",
  "relaxed",
  "consume",
  "acquire",
  "release",
  "acq_rel",
  "seq_cst",
]);

let cachedCppSymbolIndex: SymbolIndex | null = null;

function stripTemplateArgs(raw: string): string {
  let out = "";
  let depth = 0;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "<") {
      // Preserve operator<, operator<=, operator<=>, operator<<
      const before = out.trimEnd();
      if (before.endsWith("operator")) {
        out += ch;
        continue;
      }
      depth++;
    } else if (ch === ">" && depth > 0) {
      depth--;
    } else if (depth === 0) {
      out += ch;
    }
  }
  return out.trim();
}

function cleanEntryTitleVariants(title: string): string[] {
  return title
    .split(",")
    .map((part) =>
      stripTemplateArgs(
        part
          .replace(/\s*\((?:since|until|deprecated|removed|c\+\+)[^)]*\)/gi, "")
          .trim()
      )
    )
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function entryRank(entry: ReferenceIndexEntry): number {
  let rank = 0;
  if (entry.path.startsWith("header/")) rank += 20;
  if (entry.kind === "index") rank += 5;
  return rank + entry.path.length * 0.01;
}

function pickBestEntry(entries: ReferenceIndexEntry[]): ReferenceIndexEntry {
  return [...entries].sort((a, b) => entryRank(a) - entryRank(b))[0];
}

function getCppSymbolIndex(): SymbolIndex {
  if (cachedCppSymbolIndex) return cachedCppSymbolIndex;

  const listed = listedReferenceEntries("cpp").filter(
    (e) =>
      e.path !== "" &&
      !SKIP_PREFIXES.some((prefix) => e.path.startsWith(prefix))
  );

  const byQualified = new Map<string, ReferenceIndexEntry>();
  const byLeaf = new Map<string, ReferenceIndexEntry[]>();
  const byPath = new Map<string, ReferenceIndexEntry>();

  for (const entry of listed) {
    byPath.set(entry.path, entry);
    const variants = cleanEntryTitleVariants(entry.title);
    for (const v of variants) {
      if (/\s/.test(v) && !v.startsWith("operator")) continue;
      const qKey = v.toLowerCase();
      const existing = byQualified.get(qKey);
      if (!existing || entryRank(entry) < entryRank(existing)) {
        byQualified.set(qKey, entry);
      }

      const parts = qKey.split("::");
      const leaf = parts[parts.length - 1];
      if (leaf && /^[a-z_][a-z0-9_]*$/i.test(leaf)) {
        const list = byLeaf.get(leaf);
        if (list) list.push(entry);
        else byLeaf.set(leaf, [entry]);
      }
    }
  }

  cachedCppSymbolIndex = { byQualified, byLeaf, byPath };
  return cachedCppSymbolIndex;
}

function normalizeInputSymbol(rawCode: string): {
  cleaned: string;
  isStdQualified: boolean;
  leaf: string;
} | null {
  let s = rawCode.trim();
  if (!s || s.length > 80) return null;
  if (/[;=(){}[\]"']|\/\//.test(s)) {
    // Allow trailing empty parens `()` only
    if (/\(\)$/.test(s)) {
      s = s.slice(0, -2).trim();
    }
    if (!s || /[;=(){}[\]"']|\/\//.test(s)) return null;
  }
  if (/^\d/.test(s)) return null;

  const stripped = stripTemplateArgs(s);
  if (!stripped || /\s/.test(stripped)) return null;

  // Strip leading `.` or `->` if written like `.compare_exchange_weak`
  const noDot = stripped.replace(/^(?:\.|->)/, "");
  if (!/^(?:std::)?[A-Za-z_][A-Za-z0-9_]*(?:::[A-Za-z_][A-Za-z0-9_]*)*$/.test(noDot)) {
    return null;
  }

  const lower = noDot.toLowerCase();
  const isStdQualified = lower.startsWith("std::");
  const segments = lower.split("::");
  const leaf = segments[segments.length - 1] ?? lower;

  return { cleaned: lower, isStdQualified, leaf };
}

export function resolveCppSymbolToHref(
  rawCode: string,
  contextRefPaths?: string[]
): { href: string; path: string; lang: "cpp"; symbol: string } | null {
  const parsed = normalizeInputSymbol(rawCode);
  if (!parsed) return null;

  const { cleaned, isStdQualified, leaf } = parsed;
  const idx = getCppSymbolIndex();

  // Special-case memory_order enumerators & scoped values
  if (
    cleaned === "std::memory_order" ||
    cleaned === "memory_order" ||
    MEMORY_ORDER_ENUM_VALUES.has(leaf) &&
      (isStdQualified ||
        cleaned.startsWith("memory_order::") ||
        cleaned.startsWith("memory_order_"))
  ) {
    const mo = idx.byPath.get("atomic/memory_order");
    if (mo) {
      return {
        href: referenceHref("cpp", mo.path),
        path: mo.path,
        lang: "cpp",
        symbol: leaf,
      };
    }
  }

  // 1. Check topic's linked cppreference pages + direct children first
  if (contextRefPaths && contextRefPaths.length > 0 && !NOISY_UNQUALIFIED.has(leaf)) {
    const candidateEntries: ReferenceIndexEntry[] = [];
    for (const ctxPath of contextRefPaths) {
      const ctxEntry = idx.byPath.get(ctxPath);
      if (ctxEntry) candidateEntries.push(ctxEntry);
      for (const child of getReferenceChildren("cpp", ctxPath)) {
        if (child.kind !== "redirect") candidateEntries.push(child);
      }
    }

    for (const entry of candidateEntries) {
      const variants = cleanEntryTitleVariants(entry.title);
      for (const v of variants) {
        const vLower = v.toLowerCase();
        const vLeaf = vLower.split("::").pop();
        if (
          vLower === cleaned ||
          (leaf.length >= 6 && vLeaf === leaf)
        ) {
          return {
            href: referenceHref("cpp", entry.path),
            path: entry.path,
            lang: "cpp",
            symbol: leaf,
          };
        }
      }
    }
  }

  // 2. Global exact match on std::-qualified symbol
  if (isStdQualified) {
    const exact = idx.byQualified.get(cleaned);
    if (exact) {
      return {
        href: referenceHref("cpp", exact.path),
        path: exact.path,
        lang: "cpp",
        symbol: leaf,
      };
    }
    // Try stripping nested member e.g. std::memory_order::acquire -> std::memory_order
    const segs = cleaned.split("::");
    if (segs.length >= 3) {
      const parentKey = segs.slice(0, 2).join("::");
      const parentEntry = idx.byQualified.get(parentKey);
      if (parentEntry) {
        return {
          href: referenceHref("cpp", parentEntry.path),
          path: parentEntry.path,
          lang: "cpp",
          symbol: leaf,
        };
      }
    }
  }

  // 3. Unambiguous snake_case library identifier (underscore + >= 8 chars)
  if (
    !NOISY_UNQUALIFIED.has(leaf) &&
    leaf.includes("_") &&
    leaf.length >= 8
  ) {
    const exactStd = idx.byQualified.get(`std::${leaf}`);
    if (exactStd) {
      return {
        href: referenceHref("cpp", exactStd.path),
        path: exactStd.path,
        lang: "cpp",
        symbol: leaf,
      };
    }
    const candidates = idx.byLeaf.get(leaf);
    if (candidates && candidates.length > 0) {
      // Only accept if all non-header candidates share the same path (or there's a clear primary)
      const nonHeader = candidates.filter((c) => !c.path.startsWith("header/"));
      const pool = nonHeader.length > 0 ? nonHeader : candidates;
      const best = pickBestEntry(pool);
      if (pool.length <= 2) {
        return {
          href: referenceHref("cpp", best.path),
          path: best.path,
          lang: "cpp",
          symbol: leaf,
        };
      }
    }
  }

  return null;
}
