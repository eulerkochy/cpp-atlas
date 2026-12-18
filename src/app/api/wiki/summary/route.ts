import { NextResponse } from "next/server";

interface WikiRestSummary {
  type?: string;
  title?: string;
  description?: string;
  extract?: string;
  thumbnail?: { source?: string; width?: number; height?: number };
  content_urls?: { desktop?: { page?: string } };
}

const WIKI_HEADERS = {
  "User-Agent": "CPPAtlas/1.0 (https://cppatlas.com; educational C++ reference)",
  Accept: "application/json",
};

async function fetchJsonWithTimeout<T>(url: string, ms = 4000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, {
      headers: WIKI_HEADERS,
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSummaryByTitle(title: string): Promise<WikiRestSummary | null> {
  const normalized = title.trim().replace(/\s+/g, "_");
  if (!normalized) return null;
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
    normalized
  )}`;
  return fetchJsonWithTimeout<WikiRestSummary>(url);
}

async function searchWikiTitle(query: string): Promise<string | null> {
  const url = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(
    query
  )}&limit=5&namespace=0&format=json`;
  const data = await fetchJsonWithTimeout<unknown[]>(url);
  if (!Array.isArray(data) || !Array.isArray(data[1])) return null;
  const titles = data[1].filter((t): t is string => typeof t === "string");
  return titles[0] ?? null;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawQuery = (searchParams.get("q") ?? "").trim().slice(0, 160);

  if (!rawQuery) {
    return NextResponse.json({ found: false }, { status: 400 });
  }

  let summary = await fetchSummaryByTitle(rawQuery);

  if (!summary || summary.type === "disambiguation" || !summary.extract) {
    const candidates = [
      rawQuery,
      `${rawQuery} (computing)`,
      `${rawQuery} computer science`,
    ];
    for (const candidate of candidates) {
      const hitTitle = await searchWikiTitle(candidate);
      if (hitTitle) {
        const hit = await fetchSummaryByTitle(hitTitle);
        if (hit && hit.type !== "disambiguation" && hit.extract) {
          summary = hit;
          break;
        }
      }
    }
  }

  if (!summary || !summary.extract) {
    return NextResponse.json(
      { found: false, query: rawQuery },
      {
        headers: {
          "Cache-Control": "public, max-age=300",
        },
      }
    );
  }

  return NextResponse.json(
    {
      found: true,
      title: summary.title ?? rawQuery,
      description: summary.description ?? "",
      extract: summary.extract,
      url:
        summary.content_urls?.desktop?.page ??
        `https://en.wikipedia.org/wiki/${encodeURIComponent(
          (summary.title ?? rawQuery).replace(/\s+/g, "_")
        )}`,
      thumbnail: summary.thumbnail?.source ?? null,
    },
    {
      headers: {
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      },
    }
  );
}
