import { cn } from "@/lib/utils";

const MONO = "var(--font-mono-face), ui-monospace, monospace";

function VectorSchematic() {
  const cells = [0, 1, 2, 3, 4, 5];
  const cellW = 38;
  const cellH = 34;
  const x0 = 66;
  const y0 = 40;

  return (
    <svg
      viewBox="0 0 360 128"
      className="h-full max-h-[126px] w-full max-w-[350px] transition-transform duration-300 ease-out group-hover:scale-[1.02]"
      aria-hidden="true"
    >
      {/* Top region labels */}
      <text
        x={x0 + cellW * 2}
        y={24}
        textAnchor="middle"
        fontFamily={MONO}
        fontSize="11"
        fontWeight="500"
        fill="var(--ink-soft)"
      >
        memory
      </text>
      <path
        d={`M ${x0 + 2} 33 V 29 H ${x0 + cellW * 4 - 2} V 33`}
        fill="none"
        stroke="var(--line-strong)"
        strokeWidth="1.1"
      />
      <text
        x={x0 + cellW * 5}
        y={24}
        textAnchor="middle"
        fontFamily={MONO}
        fontSize="11"
        fontWeight="500"
        fill="var(--ink-soft)"
      >
        capacity
      </text>
      <path
        d={`M ${x0 + cellW * 4 + 2} 33 V 29 H ${x0 + cellW * 6 - 2} V 33`}
        fill="none"
        stroke="var(--line-strong)"
        strokeWidth="1.1"
      />

      {/* Contiguous buffer cells */}
      {cells.map((idx) => {
        const x = x0 + idx * cellW;
        const filled = idx < 4;
        return (
          <g key={idx}>
            <rect
              x={x}
              y={y0}
              width={cellW}
              height={cellH}
              fill={filled ? "var(--sun)" : "var(--paper-raised)"}
              stroke={filled ? "rgb(0 0 0 / 0.6)" : "var(--line-strong)"}
              strokeWidth="1.35"
            />
            {filled ? (
              <text
                x={x + cellW / 2}
                y={y0 + cellH / 2 + 4}
                textAnchor="middle"
                fontFamily={MONO}
                fontSize="11.5"
                fontWeight="600"
                fill="var(--on-sun)"
              >
                [{idx}]
              </text>
            ) : null}
          </g>
        );
      })}

      {/* Pointer / size / capacity boundary arrows */}
      {[
        { x: x0, label: "ptr" },
        { x: x0 + cellW * 4, label: "size" },
        { x: x0 + cellW * 6, label: "cap" },
      ].map((m) => (
        <g key={m.label}>
          <line
            x1={m.x}
            y1={99}
            x2={m.x}
            y2={78}
            stroke="var(--ink)"
            strokeWidth="1.35"
            strokeLinecap="round"
          />
          <path
            d={`M ${m.x - 3.5} 83 L ${m.x} 77.5 L ${m.x + 3.5} 83`}
            fill="none"
            stroke="var(--ink)"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text
            x={m.x}
            y={114}
            textAnchor="middle"
            fontFamily={MONO}
            fontSize="11"
            fontWeight="500"
            fill="var(--ink)"
          >
            {m.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

const KNIGHT_ATTACKS = new Set([
  "2,3",
  "2,5",
  "3,2",
  "3,6",
  "5,2",
  "5,6",
  "6,3",
  "6,5",
]);

function ChessSchematic() {
  const cell = 11.2;
  const x0 = 32;
  const y0 = 19;
  const rows = [0, 1, 2, 3, 4, 5, 6, 7];
  const cols = [0, 1, 2, 3, 4, 5, 6, 7];

  return (
    <svg
      viewBox="0 0 360 128"
      className="h-full max-h-[126px] w-full max-w-[350px] transition-transform duration-300 ease-out group-hover:scale-[1.02]"
      aria-hidden="true"
    >
      {/* 8x8 bitboard grid */}
      {rows.map((r) =>
        cols.map((c) => {
          const isAttack = KNIGHT_ATTACKS.has(`${r},${c}`);
          const isKnight = r === 4 && c === 4;
          const isDark = (r + c) % 2 === 1;
          return (
            <rect
              key={`${r}-${c}`}
              x={x0 + c * cell}
              y={y0 + r * cell}
              width={cell}
              height={cell}
              fill={
                isAttack
                  ? "var(--sun)"
                  : isDark
                    ? "var(--paper-sunk)"
                    : "var(--paper-raised)"
              }
              stroke={
                isAttack
                  ? "rgb(0 0 0 / 0.45)"
                  : isKnight
                    ? "var(--ink)"
                    : "var(--line-strong)"
              }
              strokeWidth={isKnight ? "1.1" : "0.75"}
            />
          );
        })
      )}

      {/* Outer board border */}
      <rect
        x={x0}
        y={y0}
        width={cell * 8}
        height={cell * 8}
        fill="none"
        stroke="var(--ink)"
        strokeWidth="1.25"
      />

      {/* Knight silhouette centered on e4 (row 4, col 4) */}
      <g
        transform={`translate(${x0 + 4 * cell + 1.4}, ${y0 + 4 * cell + 1.1}) scale(0.35)`}
        fill="var(--ink)"
      >
        <path d="M18 4l-3 2-5 3-3 5 3 2 3-1 1 2-5 4v3h14v-3l-2-4c1-4 0-9-3-13z" />
      </g>

      {/* Bitboard mask readout */}
      <line
        x1={x0 + cell * 8 + 8}
        y1={y0 + cell * 4.5}
        x2={146}
        y2={y0 + cell * 4.5}
        stroke="var(--line-strong)"
        strokeWidth="1.1"
        strokeDasharray="2 2"
      />
      <text
        x={152}
        y={59}
        fontFamily={MONO}
        fontSize="12.5"
        fontWeight="600"
        fill="var(--ink)"
      >
        0x0000284400442800
      </text>
      <text
        x={152}
        y={79}
        fontFamily={MONO}
        fontSize="10.5"
        fill="var(--ink-soft)"
      >
        knight_attacks(e4) · 8 targets
      </text>
    </svg>
  );
}

function AllocatorsSchematic() {
  const blocks = [0, 1, 2, 3, 4];
  const bw = 40;
  const gap = 8;
  const x0 = 24;

  return (
    <svg
      viewBox="0 0 280 124"
      className="h-full max-h-[120px] w-full max-w-[270px] transition-transform duration-300 ease-out group-hover:scale-[1.02]"
      aria-hidden="true"
    >
      <text
        x={x0}
        y={16}
        fontFamily={MONO}
        fontSize="10"
        fontWeight="500"
        fill="var(--ink-soft)"
      >
        monotonic arena
      </text>
      <text
        x={136}
        y={16}
        textAnchor="middle"
        fontFamily={MONO}
        fontSize="10"
        fontWeight="600"
        fill="var(--ink)"
      >
        bump
      </text>

      {/* Monotonic arena slab */}
      <rect
        x={x0}
        y={24}
        width={232}
        height={26}
        rx={4}
        fill="var(--paper-raised)"
        stroke="var(--line-strong)"
        strokeWidth="1.25"
      />
      <rect
        x={x0}
        y={24}
        width={112}
        height={26}
        rx={4}
        fill="var(--sun)"
        stroke="rgb(0 0 0 / 0.55)"
        strokeWidth="1.25"
      />

      {/* Frontier pointer + flow to pool blocks */}
      <line
        x1={x0 + 112}
        y1={19}
        x2={x0 + 112}
        y2={53}
        stroke="var(--ink)"
        strokeWidth="1.4"
      />
      <path
        d={`M ${x0 + 112} 53 C ${x0 + 112} 66, 66 58, 66 74`}
        fill="none"
        stroke="var(--ink-soft)"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path
        d="M 62.5 70.5 L 66 75.5 L 69.5 70.5"
        fill="none"
        stroke="var(--ink-soft)"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Fixed-size pmr::pool chunks */}
      {blocks.map((idx) => {
        const bx = x0 + idx * (bw + gap);
        const used = idx < 2;
        return (
          <g key={idx}>
            <rect
              x={bx}
              y={78}
              width={bw}
              height={24}
              rx={4}
              fill={used ? "var(--sun)" : "var(--paper-raised)"}
              stroke={used ? "rgb(0 0 0 / 0.55)" : "var(--line-strong)"}
              strokeWidth="1.25"
            />
            {idx >= 2 && idx < 4 ? (
              <path
                d={`M ${bx + bw + 1} 90 H ${bx + bw + gap - 1}`}
                stroke="var(--ink-faint)"
                strokeWidth="1.1"
              />
            ) : null}
          </g>
        );
      })}

      <text
        x={140}
        y={117}
        textAnchor="middle"
        fontFamily={MONO}
        fontSize="10"
        fill="var(--ink-soft)"
      >
        pmr::pool · free-list chunks
      </text>
    </svg>
  );
}

function CoroutinesSchematic() {
  return (
    <svg
      viewBox="0 0 280 124"
      className="h-full max-h-[120px] w-full max-w-[270px] transition-transform duration-300 ease-out group-hover:scale-[1.02]"
      aria-hidden="true"
    >
      {/* Coroutine frame */}
      <rect
        x={64}
        y={22}
        width={152}
        height={90}
        rx={12}
        fill="var(--paper-raised)"
        stroke="var(--line-strong)"
        strokeWidth="1.35"
      />

      {/* promise_type header pill */}
      <rect
        x={90}
        y={10}
        width={100}
        height={22}
        rx={6}
        fill="var(--paper-raised)"
        stroke="var(--ink)"
        strokeWidth="1.25"
      />
      <text
        x={140}
        y={24.5}
        textAnchor="middle"
        fontFamily={MONO}
        fontSize="10.5"
        fontWeight="600"
        fill="var(--ink)"
      >
        promise_type
      </text>

      {/* suspend state */}
      <rect
        x={90}
        y={42}
        width={100}
        height={24}
        rx={6}
        fill="var(--paper-sunk)"
        stroke="var(--ink)"
        strokeWidth="1.2"
      />
      <text
        x={140}
        y={57.5}
        textAnchor="middle"
        fontFamily={MONO}
        fontSize="11"
        fontWeight="500"
        fill="var(--ink)"
      >
        suspend
      </text>

      {/* resume state */}
      <rect
        x={90}
        y={76}
        width={100}
        height={24}
        rx={6}
        fill="var(--paper-raised)"
        stroke="var(--ink)"
        strokeWidth="1.2"
      />
      <text
        x={140}
        y={91.5}
        textAnchor="middle"
        fontFamily={MONO}
        fontSize="11"
        fontWeight="500"
        fill="var(--ink)"
      >
        resume
      </text>

      {/* Left return transition (resume -> suspend) */}
      <path
        d="M 88 88 H 56 C 46 88, 46 54, 56 54 H 85"
        fill="none"
        stroke="var(--ink)"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      <path
        d="M 81 50.5 L 86.5 54 L 81 57.5"
        fill="none"
        stroke="var(--ink)"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Right symmetric-transfer loop (suspend -> resume) */}
      <path
        d="M 192 54 H 224 C 234 54, 234 88, 224 88 H 196"
        fill="none"
        stroke="var(--sun-deep)"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M 200 84 L 194 88 L 200 92"
        fill="none"
        stroke="var(--sun-deep)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text
        x={239}
        y={74}
        fontFamily={MONO}
        fontSize="9.5"
        fontWeight="500"
        fill="var(--ink-soft)"
      >
        await
      </text>
    </svg>
  );
}

function ExecutionSchematic() {
  return (
    <svg
      viewBox="0 0 280 124"
      className="h-full max-h-[120px] w-full max-w-[270px] transition-transform duration-300 ease-out group-hover:scale-[1.02]"
      aria-hidden="true"
    >
      {/* Pipeline connectors */}
      {[
        { x1: 8, x2: 24 },
        { x1: 80, x2: 98 },
        { x1: 162, x2: 180 },
        { x1: 256, x2: 271 },
      ].map((arrow, i) => (
        <g key={i}>
          <line
            x1={arrow.x1}
            y1={56}
            x2={arrow.x2}
            y2={56}
            stroke="var(--ink)"
            strokeWidth="1.35"
            strokeLinecap="round"
          />
          <path
            d={`M ${arrow.x2 - 4} 52.5 L ${arrow.x2 + 1} 56 L ${arrow.x2 - 4} 59.5`}
            fill="none"
            stroke="var(--ink)"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      ))}

      {/* just */}
      <rect
        x={28}
        y={39}
        width={52}
        height={34}
        rx={8}
        fill="var(--paper-raised)"
        stroke="var(--ink)"
        strokeWidth="1.35"
      />
      <text
        x={54}
        y={60}
        textAnchor="middle"
        fontFamily={MONO}
        fontSize="11"
        fontWeight="500"
        fill="var(--ink)"
      >
        just
      </text>

      {/* then (active sun stage) */}
      <rect
        x={102}
        y={39}
        width={60}
        height={34}
        rx={8}
        fill="var(--sun)"
        stroke="rgb(0 0 0 / 0.6)"
        strokeWidth="1.35"
      />
      <text
        x={132}
        y={60}
        textAnchor="middle"
        fontFamily={MONO}
        fontSize="11.5"
        fontWeight="600"
        fill="var(--on-sun)"
      >
        then
      </text>

      {/* when_all */}
      <rect
        x={184}
        y={39}
        width={72}
        height={34}
        rx={8}
        fill="var(--paper-raised)"
        stroke="var(--ink)"
        strokeWidth="1.35"
      />
      <text
        x={220}
        y={60}
        textAnchor="middle"
        fontFamily={MONO}
        fontSize="11"
        fontWeight="500"
        fill="var(--ink)"
      >
        when_all
      </text>

      <text
        x={140}
        y={98}
        textAnchor="middle"
        fontFamily={MONO}
        fontSize="10"
        fill="var(--ink-soft)"
      >
        connect() · start() · stop_token
      </text>
    </svg>
  );
}

function FallbackSchematic() {
  return (
    <svg
      viewBox="0 0 280 124"
      className="h-full max-h-[120px] w-full max-w-[270px] transition-transform duration-300 ease-out group-hover:scale-[1.02]"
      aria-hidden="true"
    >
      <rect
        x={70}
        y={36}
        width={140}
        height={52}
        rx={10}
        fill="var(--paper-raised)"
        stroke="var(--ink)"
        strokeWidth="1.35"
      />
      <rect
        x={84}
        y={50}
        width={42}
        height={24}
        rx={6}
        fill="var(--sun)"
        stroke="rgb(0 0 0 / 0.55)"
        strokeWidth="1.2"
      />
      <line
        x1={140}
        y1={56}
        x2={194}
        y2={56}
        stroke="var(--ink-soft)"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <line
        x1={140}
        y1={68}
        x2={182}
        y2={68}
        stroke="var(--line-strong)"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ChallengeBlueprintPlate({
  slug,
  wide = false,
}: {
  slug: string;
  wide?: boolean;
}) {
  return (
    <div
      className={cn(
        "relative flex items-center justify-center overflow-hidden border-b border-line bg-paper-sunk/85 px-5 py-4 dark:bg-[#0f1626]",
        wide ? "h-40 sm:h-44" : "h-36 sm:h-40"
      )}
      style={{
        backgroundImage: "radial-gradient(var(--line) 1px, transparent 1px)",
        backgroundSize: "16px 16px",
      }}
    >
      {slug === "vector" ? (
        <VectorSchematic />
      ) : slug === "chess" ? (
        <ChessSchematic />
      ) : slug === "allocators" ? (
        <AllocatorsSchematic />
      ) : slug === "coroutines" ? (
        <CoroutinesSchematic />
      ) : slug === "execution" ? (
        <ExecutionSchematic />
      ) : (
        <FallbackSchematic />
      )}
    </div>
  );
}
