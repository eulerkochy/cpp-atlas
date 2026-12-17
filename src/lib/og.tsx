import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { CSSProperties, ReactNode } from "react";

/**
 * Shared pieces of the social share cards (the home card and /api/og).
 * Colours are literal: the image renderer does not read the site's CSS variables.
 */

export const OG_SIZE = { width: 1200, height: 630 } as const;

export const OG = {
  ink: "#000000",
  inkSoft: "rgba(0, 0, 0, 0.68)",
  inkFaint: "rgba(0, 0, 0, 0.56)",
  paper: "#fbfaf6",
  sunk: "#f3f1e9",
  sun: "#ffc93a",
  sky: "#cfe0f3",
  leaf: "#cfe8d6",
  codeInk: "#262626",
  codeBlue: "#2c5684",
  codeSoft: "#6b6b6b",
} as const;

const FONT_DIR = join(process.cwd(), "src", "assets", "fonts");
const font = (file: string) => readFile(join(FONT_DIR, file));

// The same three faces the site uses, read once per server instance.
const [display, sans, sansBold, mono] = await Promise.all([
  font("fraunces-latin-500-normal.woff"),
  font("instrument-sans-latin-500-normal.woff"),
  font("instrument-sans-latin-600-normal.woff"),
  font("jetbrains-mono-latin-500-normal.woff"),
]);

export const OG_FONTS = [
  { name: "Fraunces", data: display, style: "normal" as const, weight: 500 as const },
  { name: "Instrument Sans", data: sans, style: "normal" as const, weight: 500 as const },
  { name: "Instrument Sans", data: sansBold, style: "normal" as const, weight: 600 as const },
  { name: "JetBrains Mono", data: mono, style: "normal" as const, weight: 500 as const },
];

/** The sunlit ground: the hero's yellow with a paler patch where the light lands. */
export function OgCanvas({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        display: "flex",
        fontFamily: "Instrument Sans",
        fontWeight: 500,
        color: OG.ink,
        backgroundColor: OG.sun,
        backgroundImage:
          "radial-gradient(circle at 18% 0%, #fff6d6 0%, rgba(255, 246, 214, 0) 58%), linear-gradient(180deg, #ffe08a 0%, #ffc93a 60%, #ffbd1f 100%)",
      }}
    >
      {children}
    </div>
  );
}

export function OgBrand({ name }: { name: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <svg viewBox="0 0 32 32" width={40} height={40}>
        <rect
          x="0.5"
          y="0.5"
          width="31"
          height="31"
          rx="6.5"
          fill="#0c1220"
          stroke="#1e2b45"
          strokeWidth="0.75"
        />
        <rect x="3.0" y="16.8" width="3.1" height="3.1" rx="0.7" fill="#FFC93A" />
        <path
          fill="none"
          stroke="#FBFAF6"
          strokeWidth="2.15"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12.25 11.7 C11.9 10.85 11.15 10.45 10.25 10.45 C9.0 10.45 8.4 11.25 8.4 12.75 V16.65 C8.4 18.15 9.0 18.95 10.25 18.95 C11.15 18.95 11.9 18.55 12.25 17.7"
        />
        <path
          fill="none"
          stroke="#FBFAF6"
          strokeWidth="2.15"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M16.0 10.45 V23.65 M16.0 12.25 C16.5 10.95 17.35 10.45 18.45 10.45 C19.65 10.45 20.25 11.25 20.25 12.75 V16.65 C20.25 18.15 19.65 18.95 18.45 18.95 C17.35 18.95 16.5 18.45 16.0 17.15"
        />
        <path
          fill="none"
          stroke="#FBFAF6"
          strokeWidth="2.15"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M24.0 10.45 V23.65 M24.0 12.25 C24.5 10.95 25.35 10.45 26.45 10.45 C27.65 10.45 28.25 11.25 28.25 12.75 V16.65 C28.25 18.15 27.65 18.95 26.45 18.95 C25.35 18.95 24.5 18.45 24.0 17.15"
        />
      </svg>
      <div
        style={{
          display: "flex",
          fontSize: 28,
          fontWeight: 600,
          letterSpacing: "-0.02em",
          color: OG.ink,
        }}
      >
        {name}
      </div>
    </div>
  );
}

/**
 * `struct Packet { char tag; int id; short len; }` byte by byte on a typical
 * 64-bit ABI: 12 bytes, 5 of them padding.
 */
const PACKET_LAYOUT = [
  { label: "tag", bytes: 1, fill: OG.sun, pad: false },
  { label: "padding", bytes: 3, fill: OG.sunk, pad: true },
  { label: "id", bytes: 4, fill: OG.sky, pad: false },
  { label: "len", bytes: 2, fill: OG.leaf, pad: false },
  { label: "pad", bytes: 2, fill: OG.sunk, pad: true },
] as const;

/** A row of byte cells. With `labels`, each field is named under its bytes. */
export function OgByteStrip({
  cell,
  height,
  labels = false,
  repeat = 1,
  style,
}: {
  cell: number;
  height: number;
  labels?: boolean;
  repeat?: number;
  style?: CSSProperties;
}) {
  const fields = Array.from({ length: repeat }, () => PACKET_LAYOUT).flat();
  return (
    <div style={{ display: "flex", gap: 4, fontFamily: "JetBrains Mono", ...style }}>
      {fields.map((field, i) => (
        <div key={i} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div
            style={{
              display: "flex",
              height,
              borderRadius: 7,
              overflow: "hidden",
              backgroundColor: field.fill,
              border: field.pad
                ? "1.5px dashed rgba(0, 0, 0, 0.3)"
                : "1.5px solid rgba(0, 0, 0, 0.8)",
            }}
          >
            {Array.from({ length: field.bytes }, (_, b) => (
              <div
                key={b}
                style={{
                  display: "flex",
                  width: cell,
                  height: "100%",
                  borderLeft: b === 0 ? "none" : "1px solid rgba(0, 0, 0, 0.16)",
                }}
              />
            ))}
          </div>
          {labels ? (
            <div
              style={{
                display: "flex",
                fontSize: 15,
                color: field.pad ? "rgba(0, 0, 0, 0.45)" : OG.ink,
              }}
            >
              {field.label}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
