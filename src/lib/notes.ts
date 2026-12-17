import fs from "node:fs";
import path from "node:path";

export interface FieldNote {
  slug: string;
  title: string;
  date: string;
  summary: string;
  tags: string[];
  readingMinutes: number;
  body: string;
}

const NOTES_DIR = path.join(process.cwd(), "content", "notes");

function isSafeSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]*$/.test(slug);
}

function unquoteYaml(raw: string): string {
  const s = raw.trim();
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
    return s
      .slice(1, -1)
      .replace(/\\(["\\/bfnrt])/g, (_m, esc: string) => {
        switch (esc) {
          case '"':
            return '"';
          case "\\":
            return "\\";
          case "/":
            return "/";
          case "b":
            return "\b";
          case "f":
            return "\f";
          case "n":
            return "\n";
          case "r":
            return "\r";
          case "t":
            return "\t";
          default:
            return esc;
        }
      });
  }
  if (s.length >= 2 && s.startsWith("'") && s.endsWith("'")) {
    return s.slice(1, -1).replace(/''/g, "'");
  }
  return s;
}

function parseInlineArray(raw: string): string[] {
  const inner = raw.trim().slice(1, -1).trim();
  if (!inner) return [];
  return inner
    .split(",")
    .map((item) => unquoteYaml(item))
    .filter(Boolean);
}

function parseFrontmatter(raw: string, filePath: string): {
  title: string;
  date: string;
  summary: string;
  tags: string[];
  body: string;
} {
  const normalized = raw.replace(/\r\n?/g, "\n");
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) {
    throw new Error(`[notes] ${filePath}: missing YAML frontmatter block`);
  }

  const frontmatter = match[1];
  const body = match[2].trim();
  const fields: Record<string, string | string[]> = {};
  let activeArrayKey: string | null = null;

  for (const line of frontmatter.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    if (activeArrayKey && trimmed.startsWith("- ")) {
      const list = fields[activeArrayKey];
      if (Array.isArray(list)) {
        const value = unquoteYaml(trimmed.slice(2));
        if (value) list.push(value);
      }
      continue;
    }

    activeArrayKey = null;
    const colon = line.indexOf(":");
    if (colon < 0) continue;

    const key = line.slice(0, colon).trim();
    const rest = line.slice(colon + 1).trim();
    if (!key) continue;

    if (!rest) {
      fields[key] = [];
      activeArrayKey = key;
    } else if (rest.startsWith("[") && rest.endsWith("]")) {
      fields[key] = parseInlineArray(rest);
    } else {
      fields[key] = unquoteYaml(rest);
    }
  }

  const title = typeof fields.title === "string" ? fields.title.trim() : "";
  const date = typeof fields.date === "string" ? fields.date.trim() : "";
  const summary = typeof fields.summary === "string" ? fields.summary.trim() : "";
  const tags = Array.isArray(fields.tags) ? fields.tags : [];

  if (!title) throw new Error(`[notes] ${filePath}: "title" is required`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`[notes] ${filePath}: "date" must be YYYY-MM-DD`);
  }
  if (!summary) throw new Error(`[notes] ${filePath}: "summary" is required`);

  return { title, date, summary, tags, body };
}

function countReadingMinutes(body: string): number {
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

function readNoteFile(slug: string): FieldNote | null {
  if (!isSafeSlug(slug)) return null;
  const filePath = path.join(NOTES_DIR, `${slug}.md`);
  if (!fs.existsSync(filePath)) return null;

  const raw = fs.readFileSync(filePath, "utf8");
  const { title, date, summary, tags, body } = parseFrontmatter(
    raw,
    path.relative(process.cwd(), filePath)
  );

  return {
    slug,
    title,
    date,
    summary,
    tags,
    readingMinutes: countReadingMinutes(body),
    body,
  };
}

/** Format an ISO YYYY-MM-DD date string deterministically in UTC. */
export function formatNoteDate(isoDate: string): string {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

/** All Field Notes ordered newest first by ISO date. */
export function getAllNotes(): FieldNote[] {
  if (!fs.existsSync(NOTES_DIR)) return [];
  const entries = fs.readdirSync(NOTES_DIR, { withFileTypes: true });
  const notes: FieldNote[] = [];

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
    const slug = entry.name.slice(0, -3);
    const note = readNoteFile(slug);
    if (note) notes.push(note);
  }

  return notes.sort(
    (a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug)
  );
}

/** Single Field Note by slug, or null if missing. */
export function getNote(slug: string): FieldNote | null {
  return readNoteFile(slug);
}
