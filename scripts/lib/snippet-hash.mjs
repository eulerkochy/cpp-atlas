// Keep in sync with src/lib/snippet-facts.ts (hashSnippet).
// FNV-1a over the snippet with line endings and trailing whitespace normalized,
// so the hash survives editors that strip trailing spaces.
export function normalizeSnippet(code) {
  return code
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/\s+$/, ""))
    .join("\n")
    .trim();
}

export function hashSnippet(code) {
  const s = normalizeSnippet(code);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}
