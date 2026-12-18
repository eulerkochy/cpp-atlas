import { NextResponse } from "next/server";
import { searchCppRefIndex } from "@/lib/cppref-index";
import {
  buildReferencePreview,
  resolveCppSymbolToHref,
} from "@/lib/reference-preview";
import type { ReferenceLang } from "@/types/cpp";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const full = searchParams.get("full") === "1";
  const symbolParam = searchParams.get("symbol")?.trim() || undefined;
  const query = searchParams.get("q")?.trim() || "";
  const rawLang = searchParams.get("lang");
  const lang: ReferenceLang = rawLang === "c" ? "c" : "cpp";
  const rawPath = searchParams.get("path")?.trim();

  let targetLang: ReferenceLang = lang;
  let targetPath: string | undefined = rawPath ?? undefined;
  let targetSymbol: string | undefined = symbolParam;

  if (!targetPath && query) {
    const resolved = resolveCppSymbolToHref(query);
    if (resolved) {
      targetLang = resolved.lang;
      targetPath = resolved.path;
      targetSymbol = targetSymbol ?? resolved.symbol;
    } else {
      const hits = searchCppRefIndex(query, undefined, 5, lang);
      if (hits.length > 0) {
        targetLang = hits[0].lang;
        targetPath = hits[0].path;
        targetSymbol = targetSymbol ?? query;
      }
    }
  }

  if (targetPath === undefined) {
    return NextResponse.json({ error: "Reference page not found" }, { status: 404 });
  }

  const payload = buildReferencePreview(targetLang, targetPath, {
    symbol: targetSymbol,
    includeBody: full,
  });

  if (!payload) {
    return NextResponse.json({ error: "Reference page not found" }, { status: 404 });
  }

  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
}
