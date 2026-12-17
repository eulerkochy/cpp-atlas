import type { ReactNode } from "react";

const SKETCH_FONT =
  '"Virgil", "Bradley Hand", "Segoe Print", "Chalkboard SE", cursive, var(--font-sans)';
const MONO_FONT = "var(--font-mono)";

function SketchBox({
  x,
  y,
  w,
  h,
  fill = "var(--paper-raised)",
  stroke = "var(--ink)",
  strokeWidth = 1.65,
  dashed = false,
  doubleStroke = false,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  dashed?: boolean;
  doubleStroke?: boolean;
}) {
  const r = 10;
  // Slight organic bow on edges for a clean Excalidraw feel without clutter
  const mainPath = [
    `M ${x + r} ${y + 0.6}`,
    `Q ${x + w * 0.5} ${y - 1.1} ${x + w - r} ${y + 0.4}`,
    `Q ${x + w + 0.6} ${y + 0.4} ${x + w - 0.3} ${y + r}`,
    `Q ${x + w + 1.0} ${y + h * 0.5} ${x + w - 0.4} ${y + h - r}`,
    `Q ${x + w + 0.3} ${y + h + 0.6} ${x + w - r} ${y + h - 0.5}`,
    `Q ${x + w * 0.5} ${y + h + 1.1} ${x + r} ${y + h - 0.4}`,
    `Q ${x - 0.6} ${y + h + 0.3} ${x + 0.4} ${y + h - r}`,
    `Q ${x - 1.0} ${y + h * 0.5} ${x + 0.5} ${y + r}`,
    `Q ${x - 0.4} ${y + 0.3} ${x + r} ${y + 0.6} Z`,
  ].join(" ");

  return (
    <g>
      <path
        d={mainPath}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeDasharray={dashed ? "7 5" : undefined}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {doubleStroke ? (
        <path
          d={`M ${x + r + 1} ${y + 1.8} Q ${x + w * 0.5} ${y + 0.4} ${x + w - r - 1} ${y + 1.6}`}
          fill="none"
          stroke={stroke}
          strokeOpacity={0.35}
          strokeWidth={1.1}
          strokeLinecap="round"
        />
      ) : null}
    </g>
  );
}

function SketchArrow({
  d,
  head,
  stroke = "var(--ink)",
  dashed = false,
}: {
  d: string;
  /** Two-segment open V arrowhead path */
  head: string;
  stroke?: string;
  dashed?: boolean;
}) {
  return (
    <g
      fill="none"
      stroke={stroke}
      strokeWidth={1.65}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} strokeDasharray={dashed ? "6 4" : undefined} />
      <path d={head} />
    </g>
  );
}

function DiagramFrame({
  caption,
  children,
}: {
  caption: string;
  children: ReactNode;
}) {
  return (
    <figure className="my-8 overflow-hidden rounded-[var(--radius-window)] border border-line bg-paper-raised shadow-[0_10px_30px_-22px_rgb(0_0_0/0.2)] md:-mx-6 lg:-mx-14">
      <div className="overflow-x-auto p-3 sm:p-5">{children}</div>
      <figcaption className="border-t border-line bg-paper-sunk/55 px-4 py-2.5 text-xs leading-relaxed text-ink-soft sm:px-6">
        {caption}
      </figcaption>
    </figure>
  );
}

export function RemoteGraderArchitectureDiagram() {
  return (
    <DiagramFrame caption="Production Fly.io topology: submissions enter the single-VM API on 0.0.0.0:8080, while ephemeral secretless microVMs in cppatlas-grader fetch each job once over private 6PN (:8081).">
      <svg
        viewBox="0 0 940 436"
        className="h-auto w-full min-w-[680px]"
        role="img"
        aria-label="Excalidraw-style architecture diagram of the C++ Atlas remote sanitizer grader"
      >
        <defs>
          <pattern
            id="excali-dots-arch"
            width="20"
            height="20"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="1.5" cy="1.5" r="1" fill="var(--line-strong)" opacity="0.45" />
          </pattern>
        </defs>
        <rect x="0" y="0" width="940" height="436" rx="12" fill="url(#excali-dots-arch)" />

        {/* Left: Entry points */}
        <SketchBox x={20} y={68} w={172} h={84} fill="var(--sun-wash)" doubleStroke />
        <text
          x="106"
          y="98"
          textAnchor="middle"
          fill="var(--ink)"
          fontSize="16"
          fontWeight="600"
          style={{ fontFamily: SKETCH_FONT }}
        >
          ./cppatlas submit
        </text>
        <text
          x="106"
          y="120"
          textAnchor="middle"
          fill="var(--ink-soft)"
          fontSize="11"
          style={{ fontFamily: MONO_FONT }}
        >
          POST /runs
        </text>
        <text
          x="106"
          y="137"
          textAnchor="middle"
          fill="var(--ink-soft)"
          fontSize="11"
          style={{ fontFamily: MONO_FONT }}
        >
          GET /runs/&#123;id&#125;?wait=25
        </text>

        <SketchBox x={20} y={208} w={172} h={84} fill="var(--sky-wash)" doubleStroke />
        <text
          x="106"
          y="238"
          textAnchor="middle"
          fill="var(--ink)"
          fontSize="16"
          fontWeight="600"
          style={{ fontFamily: SKETCH_FONT }}
        >
          GitHub Push
        </text>
        <text
          x="106"
          y="260"
          textAnchor="middle"
          fill="var(--ink-soft)"
          fontSize="11"
          style={{ fontFamily: MONO_FONT }}
        >
          POST /github/webhook
        </text>
        <text
          x="106"
          y="277"
          textAnchor="middle"
          fill="var(--ink-soft)"
          fontSize="11"
          style={{ fontFamily: MONO_FONT }}
        >
          HMAC-SHA256 + check run
        </text>

        {/* Arrows from callers into public listener */}
        <SketchArrow
          d="M 193 110 Q 222 114 248 122"
          head="M 240 115 L 249 122 L 238 127"
        />
        <SketchArrow
          d="M 193 246 Q 222 214 248 158"
          head="M 239 163 L 249 157 L 249 169"
        />

        {/* Center trust boundary: cppatlas-runner */}
        <SketchBox
          x={234}
          y={22}
          w={258}
          h={340}
          fill="var(--paper)"
          stroke="var(--line-strong)"
          strokeWidth={1.6}
          dashed
        />
        <text
          x="250"
          y="46"
          fill="var(--ink)"
          fontSize="14"
          fontWeight="600"
          style={{ fontFamily: SKETCH_FONT }}
        >
          cppatlas-runner (Fly app)
        </text>
        <text
          x="250"
          y="63"
          fill="var(--ink-soft)"
          fontSize="11"
          style={{ fontFamily: MONO_FONT }}
        >
          1 VM · secrets + RAM only
        </text>

        {/* Go API Public listener */}
        <SketchBox x={250} y={84} w={226} h={84} fill="var(--paper-raised)" doubleStroke />
        <text
          x="363"
          y="109"
          textAnchor="middle"
          fill="var(--ink)"
          fontSize="15"
          fontWeight="600"
          style={{ fontFamily: SKETCH_FONT }}
        >
          Go API · Public (0.0.0.0:8080)
        </text>
        <text
          x="363"
          y="130"
          textAnchor="middle"
          fill="var(--ink-soft)"
          fontSize="11"
          style={{ fontFamily: MONO_FONT }}
        >
          IPv4 only · /64 rate limit
        </text>
        <text
          x="363"
          y="148"
          textAnchor="middle"
          fill="var(--ink-soft)"
          fontSize="11"
          style={{ fontFamily: MONO_FONT }}
        >
          queue 20 · max 4 concurrent
        </text>

        {/* Go API Private 6PN listener */}
        <SketchBox x={250} y={184} w={226} h={80} fill="var(--right-wash)" />
        <text
          x="363"
          y="209"
          textAnchor="middle"
          fill="var(--ink)"
          fontSize="15"
          fontWeight="600"
          style={{ fontFamily: SKETCH_FONT }}
        >
          Private 6PN (:8081)
        </text>
        <text
          x="363"
          y="230"
          textAnchor="middle"
          fill="var(--ink-soft)"
          fontSize="11"
          style={{ fontFamily: MONO_FONT }}
        >
          GET /internal/job (1x token)
        </text>
        <text
          x="363"
          y="248"
          textAnchor="middle"
          fill="var(--ink-soft)"
          fontSize="11"
          style={{ fontFamily: MONO_FONT }}
        >
          POST /internal/result
        </text>

        {/* In-memory store */}
        <SketchBox x={250} y={280} w={226} h={66} fill="var(--paper-sunk)" />
        <text
          x="363"
          y="304"
          textAnchor="middle"
          fill="var(--ink)"
          fontSize="15"
          fontWeight="600"
          style={{ fontFamily: SKETCH_FONT }}
        >
          In-Memory State (Zero DB)
        </text>
        <text
          x="363"
          y="325"
          textAnchor="middle"
          fill="var(--ink-soft)"
          fontSize="11"
          style={{ fontFamily: MONO_FONT }}
        >
          15m TTL · 500 runs / 64 MiB
        </text>

        {/* Right trust boundary: cppatlas-grader */}
        <SketchBox
          x={620}
          y={22}
          w={300}
          h={340}
          fill="var(--paper)"
          stroke="var(--wrong)"
          strokeWidth={1.6}
          dashed
        />
        <text
          x="636"
          y="46"
          fill="var(--wrong)"
          fontSize="14"
          fontWeight="600"
          style={{ fontFamily: SKETCH_FONT }}
        >
          cppatlas-grader (separate app)
        </text>
        <text
          x="636"
          y="63"
          fill="var(--ink-soft)"
          fontSize="11"
          style={{ fontFamily: MONO_FONT }}
        >
          zero secrets · no public IP
        </text>

        {/* Ephemeral Firecracker VM */}
        <SketchBox x={638} y={84} w={264} h={262} fill="var(--paper-raised)" doubleStroke />
        <text
          x="770"
          y="108"
          textAnchor="middle"
          fill="var(--ink)"
          fontSize="15"
          fontWeight="600"
          style={{ fontFamily: SKETCH_FONT }}
        >
          Ephemeral Firecracker VM
        </text>
        <text
          x="770"
          y="126"
          textAnchor="middle"
          fill="var(--ink-soft)"
          fontSize="11"
          style={{ fontFamily: MONO_FONT }}
        >
          4 vCPU · 4 GB · auto_destroy
        </text>

        {/* Supervisor step */}
        <SketchBox x={656} y={142} w={228} h={56} fill="var(--paper-sunk)" />
        <text
          x="770"
          y="165"
          textAnchor="middle"
          fill="var(--ink)"
          fontSize="13.5"
          fontWeight="600"
          style={{ fontFamily: SKETCH_FONT }}
        >
          Supervisor (cmd/grader)
        </text>
        <text
          x="770"
          y="183"
          textAnchor="middle"
          fill="var(--ink-soft)"
          fontSize="10.5"
          style={{ fontFamily: MONO_FONT }}
        >
          re-exec wipes /proc/1/environ
        </text>

        {/* Sandbox box */}
        <SketchBox
          x={656}
          y={214}
          w={228}
          h={114}
          fill="var(--wrong-wash)"
          stroke="var(--wrong)"
        />
        <text
          x="770"
          y="238"
          textAnchor="middle"
          fill="var(--wrong)"
          fontSize="14.5"
          fontWeight="600"
          style={{ fontFamily: SKETCH_FONT }}
        >
          Sandbox (uid 10001)
        </text>
        <text
          x="770"
          y="260"
          textAnchor="middle"
          fill="var(--ink)"
          fontSize="11"
          style={{ fontFamily: MONO_FONT }}
        >
          GCC 16.2 / Clang 21
        </text>
        <text
          x="770"
          y="278"
          textAnchor="middle"
          fill="var(--ink)"
          fontSize="11"
          style={{ fontFamily: MONO_FONT }}
        >
          ASan + UBSan + doctest
        </text>
        <text
          x="770"
          y="298"
          textAnchor="middle"
          fill="var(--ink-soft)"
          fontSize="10.5"
          style={{ fontFamily: MONO_FONT }}
        >
          5 ns · seccomp · cgroup v2
        </text>
        <text
          x="770"
          y="314"
          textAnchor="middle"
          fill="var(--ink-soft)"
          fontSize="10.5"
          style={{ fontFamily: MONO_FONT }}
        >
          no network · no solution/
        </text>

        {/* Cross-app arrows in three clean non-crossing lanes */}
        <SketchArrow
          d="M 477 116 L 636 116"
          head="M 627 110 L 636 116 L 627 122"
        />
        <rect x="513" y="92" width="86" height="19" rx="5" fill="var(--paper-raised)" />
        <text
          x="556"
          y="105"
          textAnchor="middle"
          fill="var(--ink)"
          fontSize="11"
          style={{ fontFamily: SKETCH_FONT }}
        >
          1. boot VM
        </text>

        <SketchArrow
          d="M 655 170 Q 566 172 478 202"
          head="M 488 204 L 477 202 L 484 193"
          stroke="var(--right)"
        />
        <rect x="510" y="156" width="92" height="19" rx="5" fill="var(--paper-raised)" />
        <text
          x="556"
          y="169"
          textAnchor="middle"
          fill="var(--right)"
          fontSize="11"
          style={{ fontFamily: SKETCH_FONT }}
        >
          2. fetch job
        </text>

        <SketchArrow
          d="M 655 244 L 478 244"
          head="M 487 238 L 478 244 L 487 250"
          stroke="var(--right)"
          dashed
        />
        <rect x="502" y="253" width="108" height="19" rx="5" fill="var(--paper-raised)" />
        <text
          x="556"
          y="266"
          textAnchor="middle"
          fill="var(--right)"
          fontSize="11"
          style={{ fontFamily: SKETCH_FONT }}
        >
          3. post + destroy
        </text>

        {/* Footer note */}
        <SketchBox
          x={20}
          y={380}
          w={900}
          h={38}
          fill="var(--paper-sunk)"
          stroke="var(--line-strong)"
          strokeWidth={1.2}
        />
        <text
          x="470"
          y="404"
          textAnchor="middle"
          fill="var(--ink-soft)"
          fontSize="12"
          style={{ fontFamily: MONO_FONT }}
        >
          Local dev (BACKEND=docker): swaps right side for docker run --network none --read-only (stdin/stdout)
        </text>
      </svg>
    </DiagramFrame>
  );
}

export function RemoteGraderSandboxDiagram() {
  return (
    <DiagramFrame caption="Defense-in-depth inside a single Fly run machine: five nested boundaries separate learner C++ execution from the host kernel and private 6PN network.">
      <svg
        viewBox="0 0 880 356"
        className="h-auto w-full min-w-[660px]"
        role="img"
        aria-label="Excalidraw-style diagram of the five sandbox isolation layers inside a grader microVM"
      >
        <defs>
          <pattern
            id="excali-dots-sandbox"
            width="20"
            height="20"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="1.5" cy="1.5" r="1" fill="var(--line-strong)" opacity="0.45" />
          </pattern>
        </defs>
        <rect x="0" y="0" width="880" height="356" rx="12" fill="url(#excali-dots-sandbox)" />

        {/* Layer 1: Firecracker microVM */}
        <SketchBox x={20} y={16} w={840} h={324} fill="var(--paper)" doubleStroke />
        <text
          x="38"
          y="42"
          fill="var(--ink)"
          fontSize="15"
          fontWeight="600"
          style={{ fontFamily: SKETCH_FONT }}
        >
          1. Firecracker microVM (cppatlas-grader)
        </text>
        <text
          x="842"
          y="41"
          textAnchor="end"
          fill="var(--ink-soft)"
          fontSize="11.5"
          style={{ fontFamily: MONO_FONT }}
        >
          4 vCPU · 4 GB · 120s RUN_TIMEOUT · auto_destroy
        </text>

        {/* Layer 2: Root Supervisor */}
        <SketchBox x={40} y={58} w={800} h={264} fill="var(--paper-sunk)" />
        <text
          x="58"
          y="83"
          fill="var(--ink)"
          fontSize="15"
          fontWeight="600"
          style={{ fontFamily: SKETCH_FONT }}
        >
          2. Root Supervisor (cmd/grader)
        </text>
        <text
          x="822"
          y="82"
          textAnchor="end"
          fill="var(--ink-soft)"
          fontSize="11"
          style={{ fontFamily: MONO_FONT }}
        >
          oom_score_adj -1000 · re-exec wipes env · pre-warms threads
        </text>

        {/* Layer 3: Per-command Namespaces + Cgroup v2 */}
        <SketchBox
          x={60}
          y={100}
          w={760}
          h={204}
          fill="var(--sky-wash)"
          dashed
        />
        <text
          x="78"
          y="125"
          fill="var(--ink)"
          fontSize="15"
          fontWeight="600"
          style={{ fontFamily: SKETCH_FONT }}
        >
          3. __sandbox-init: 5 Namespaces + cgroup v2 Leaf
        </text>
        <text
          x="78"
          y="145"
          fill="var(--ink-soft)"
          fontSize="11"
          style={{ fontFamily: MONO_FONT }}
        >
          pid (hidepid=invisible) · mnt (ro, /.fly masked) · net (lo only) · ipc · uts · pids.max 128 · mem 2048 MB
        </text>

        {/* Layer 4: __sandbox-exec + Seccomp BPF */}
        <SketchBox
          x={80}
          y={162}
          w={720}
          h={124}
          fill="var(--sun-wash)"
        />
        <text
          x="98"
          y="186"
          fill="var(--ink)"
          fontSize="15"
          fontWeight="600"
          style={{ fontFamily: SKETCH_FONT }}
        >
          4. __sandbox-exec + Seccomp BPF (uid 10001, no_new_privs)
        </text>
        <text
          x="98"
          y="206"
          fill="var(--ink-soft)"
          fontSize="11"
          style={{ fontFamily: MONO_FONT }}
        >
          fds 0–2 only · blocks AF_INET / AF_VSOCK / io_uring · allows ptrace (LSan) &amp; ADDR_NO_RANDOMIZE (ASan)
        </text>

        {/* Layer 5: Untrusted Compiler / Test Binary */}
        <SketchBox
          x={100}
          y={220}
          w={680}
          h={50}
          fill="var(--wrong-wash)"
          stroke="var(--wrong)"
          doubleStroke
        />
        <text
          x="440"
          y="243"
          textAnchor="middle"
          fill="var(--wrong)"
          fontSize="15"
          fontWeight="600"
          style={{ fontFamily: SKETCH_FONT }}
        >
          5. Untrusted C++ Build &amp; Stage Binary
        </text>
        <text
          x="440"
          y="260"
          textAnchor="middle"
          fill="var(--ink)"
          fontSize="11"
          style={{ fontFamily: MONO_FONT }}
        >
          60s build · 20s test · 64 MB RLIMIT_FSIZE · 16 MiB output cap · 1 GB /work tmpfs
        </text>
      </svg>
    </DiagramFrame>
  );
}
