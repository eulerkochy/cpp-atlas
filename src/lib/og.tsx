import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { CSSProperties, ReactNode } from "react";

/**
 * Shared pieces of the social share cards (the home card and /api/og).
 * Colours are literal: the image renderer does not read the site's CSS variables.
 */

export const OG_SIZE = { width: 1200, height: 630 } as const;

export const OG = {
  canvas: "#0c1220",
  surface: "#141c2e",
  surfaceRaised: "#162036",
  border: "rgba(160, 190, 255, 0.22)",
  ink: "#f4f7fd",
  inkSoft: "rgba(214, 225, 246, 0.78)",
  inkFaint: "rgba(214, 225, 246, 0.6)",
  paper: "#fbfaf6",
  sunk: "rgba(160, 190, 255, 0.08)",
  sun: "#ffc93a",
  sky: "#8fb8f5",
  leaf: "#6fd6a4",
  codeInk: "#e3e9f6",
  codeBlue: "#8fb8f5",
  codeSoft: "#9aa5bd",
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

/** The night-navy drafting canvas with a 48px hairline grid and faint warm focus. */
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
        backgroundColor: OG.canvas,
        backgroundImage:
          "linear-gradient(to right, rgba(160, 190, 255, 0.07) 1px, transparent 1px), linear-gradient(to bottom, rgba(160, 190, 255, 0.07) 1px, transparent 1px)",
        backgroundSize: "48px 48px",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          backgroundImage:
            "radial-gradient(circle at 20% 0%, rgba(255, 201, 58, 0.11) 0%, rgba(12, 18, 32, 0) 56%)",
        }}
      />
      {children}
    </div>
  );
}

export function OgBrand({ name }: { name: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <svg viewBox="0 0 32 32" width={40} height={40}>
        <circle cx="16" cy="16" r="16" fill="#24304d" />
        <path
          d="M16 5.5V26.5M5.5 16H26.5"
          stroke="#FBFAF6"
          strokeOpacity="0.28"
          strokeWidth="1.1"
          strokeLinecap="round"
        />
        <circle
          cx="16"
          cy="16"
          r="8.5"
          fill="none"
          stroke="#FBFAF6"
          strokeOpacity="0.82"
          strokeWidth="1.4"
        />
        <circle cx="16" cy="16" r="1.4" fill="#FBFAF6" />
        <circle cx="21.5" cy="10.5" r="3.2" fill="#FFC93A" />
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
                ? "1.5px dashed rgba(160, 190, 255, 0.36)"
                : "1.5px solid rgba(12, 18, 32, 0.85)",
            }}
          >
            {Array.from({ length: field.bytes }, (_, b) => (
              <div
                key={b}
                style={{
                  display: "flex",
                  width: cell,
                  height: "100%",
                  borderLeft:
                    b === 0
                      ? "none"
                      : field.pad
                        ? "1px solid rgba(160, 190, 255, 0.16)"
                        : "1px solid rgba(12, 18, 32, 0.22)",
                }}
              />
            ))}
          </div>
          {labels ? (
            <div
              style={{
                display: "flex",
                fontSize: 15,
                color: field.pad ? OG.inkFaint : OG.ink,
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
