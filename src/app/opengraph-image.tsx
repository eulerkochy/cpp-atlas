import { ImageResponse } from "next/og";
import { OG, OG_FONTS, OG_SIZE, OgBrand, OgByteStrip, OgCanvas } from "@/lib/og";
import { AUTHOR, SITE } from "@/lib/site";
import { getSiteStats } from "@/lib/site-stats";

export const alt =
  "C++ Atlas: See the machine behind modern C++. A struct shown byte by byte, padding included.";
export const size = OG_SIZE;
export const contentType = "image/png";

type Token = [text: string, color?: string];

const CODE: Token[][] = [
  [["struct", OG.codeBlue], [" Packet {"]],
  [["  char", OG.codeBlue], ["  tag;"]],
  [["  int", OG.codeBlue], ["   id;"]],
  [["  short", OG.codeBlue], [" len;"]],
  [["};"]],
];

export default function OpenGraphImage() {
  const stats = getSiteStats();
  const counts = [
    { value: String(stats.topics), label: "topics" },
    { value: String(stats.simulators), label: "debuggers" },
    {
      value: stats.referencePages.toLocaleString("en-US"),
      label: "reference pages",
    },
  ];

  return new ImageResponse(
    (
      <OgCanvas>
        <div
          style={{
            position: "absolute",
            left: 64,
            top: 50,
            bottom: 48,
            width: 560,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          <OgBrand name={SITE.name} />

          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div
              style={{
                display: "flex",
                fontFamily: "Fraunces",
                fontSize: 68,
                lineHeight: 1.02,
                letterSpacing: "-0.035em",
                color: OG.ink,
              }}
            >
              See the machine behind modern C++.
            </div>
            <div
              style={{
                display: "flex",
                fontSize: 23,
                lineHeight: 1.35,
                letterSpacing: "-0.01em",
                color: OG.inkSoft,
              }}
            >
              {`Interactive debuggers, sanitizer-graded systems challenges, ${stats.topics} visual topics & offline cppreference.`}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", gap: 28 }}>
              {counts.map((c) => (
                <div
                  key={c.label}
                  style={{ display: "flex", alignItems: "baseline", gap: 8, fontSize: 21 }}
                >
                  <div style={{ display: "flex", fontWeight: 600, color: OG.sun }}>
                    {c.value}
                  </div>
                  <div style={{ display: "flex", color: OG.inkSoft }}>
                    {c.label}
                  </div>
                </div>
              ))}
            </div>
            <div
              style={{
                display: "flex",
                fontFamily: "JetBrains Mono",
                fontSize: 15,
                color: OG.inkFaint,
              }}
            >
              {`${SITE.host} — by ${AUTHOR.name}`}
            </div>
          </div>
        </div>

        <div
          style={{
            position: "absolute",
            left: 668,
            top: 92,
            width: 500,
            display: "flex",
            flexDirection: "column",
            backgroundColor: OG.surface,
            border: `1.5px solid ${OG.border}`,
            borderRadius: 22,
            transform: "rotate(-3deg)",
            boxShadow:
              "0 40px 70px -24px rgba(0, 4, 16, 0.85), 0 4px 12px rgba(0, 0, 0, 0.35)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "16px 22px",
              borderBottom: "1px solid rgba(160, 190, 255, 0.14)",
            }}
          >
            <div style={{ display: "flex", gap: 7 }}>
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  style={{
                    display: "flex",
                    width: 11,
                    height: 11,
                    borderRadius: 9999,
                    backgroundColor:
                      i === 0 ? OG.sun : "rgba(160, 190, 255, 0.24)",
                  }}
                />
              ))}
            </div>
            <div
              style={{
                display: "flex",
                fontFamily: "JetBrains Mono",
                fontSize: 15,
                color: OG.codeSoft,
              }}
            >
              packet.cpp
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              padding: "24px 30px 6px",
              fontFamily: "JetBrains Mono",
              fontSize: 27,
              lineHeight: 1.5,
              color: OG.codeInk,
            }}
          >
            {CODE.map((line, i) => (
              <div key={i} style={{ display: "flex", whiteSpace: "pre" }}>
                {line.map(([text, color], j) => (
                  <div key={j} style={{ display: "flex", color: color ?? OG.codeInk }}>
                    {text}
                  </div>
                ))}
              </div>
            ))}
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 14,
              padding: "20px 30px 28px",
            }}
          >
            <OgByteStrip cell={34} height={46} labels />
            <div
              style={{
                display: "flex",
                fontFamily: "JetBrains Mono",
                fontSize: 16,
                color: OG.codeSoft,
              }}
            >
              sizeof(Packet) == 12, 5 bytes are padding
            </div>
          </div>
        </div>
      </OgCanvas>
    ),
    { ...size, fonts: OG_FONTS }
  );
}
