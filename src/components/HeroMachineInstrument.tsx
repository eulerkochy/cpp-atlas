"use client";

import Link from "next/link";
import { useRef, useState, type KeyboardEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  GitCommitHorizontal,
  RotateCcw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { HeroExpressionInspector } from "@/components/HeroExpressionInspector";
import { cn } from "@/lib/utils";

type TabId = "layout" | "sanitizer" | "trap";

const TABS: { id: TabId; label: string; contextLabel: string }[] = [
  { id: "layout", label: "Memory layout", contextLabel: "packet.hpp" },
  {
    id: "sanitizer",
    label: "Sanitizer grader",
    contextLabel: "stage_02 (asan-ubsan)",
  },
  { id: "trap", label: "Standard trap", contextLabel: "abstract-machine.quiz" },
];

interface StructField {
  id: "tag" | "id" | "len";
  type: string;
  name: string;
  size: number;
  align: number;
  color: string;
  labelColor: string;
}

const ORIGINAL_FIELDS: StructField[] = [
  {
    id: "tag",
    type: "char",
    name: "tag",
    size: 1,
    align: 1,
    color: "#ffc93a",
    labelColor: "#0c1220",
  },
  {
    id: "id",
    type: "int",
    name: "id",
    size: 4,
    align: 4,
    color: "#8fb8f5",
    labelColor: "#0c1220",
  },
  {
    id: "len",
    type: "short",
    name: "len",
    size: 2,
    align: 2,
    color: "#6fd6a4",
    labelColor: "#0c1220",
  },
];

type ByteCell =
  | {
      kind: "field";
      offset: number;
      field: StructField;
      byteIndex: number;
    }
  | {
      kind: "padding";
      offset: number;
      reason: string;
    };

interface FieldPlacement {
  field: StructField;
  offset: number;
  leadPad: number;
}

function computeStructLayout(fields: readonly StructField[]) {
  let offset = 0;
  let maxAlign = 1;
  const cells: ByteCell[] = [];
  const placements: FieldPlacement[] = [];

  for (const field of fields) {
    maxAlign = Math.max(maxAlign, field.align);
    const alignedOffset = Math.ceil(offset / field.align) * field.align;
    const leadPad = alignedOffset - offset;
    for (let p = 0; p < leadPad; p++) {
      cells.push({
        kind: "padding",
        offset: offset + p,
        reason: `align ${field.name} (${field.align}B)`,
      });
    }
    for (let b = 0; b < field.size; b++) {
      cells.push({
        kind: "field",
        offset: alignedOffset + b,
        field,
        byteIndex: b,
      });
    }
    placements.push({ field, offset: alignedOffset, leadPad });
    offset = alignedOffset + field.size;
  }

  const totalSize = Math.ceil(offset / maxAlign) * maxAlign;
  const tailPad = totalSize - offset;
  for (let p = 0; p < tailPad; p++) {
    cells.push({
      kind: "padding",
      offset: offset + p,
      reason: `tail pad (${maxAlign}B struct align)`,
    });
  }

  const payloadBytes = fields.reduce((acc, f) => acc + f.size, 0);
  const paddingBytes = totalSize - payloadBytes;
  const wastedPct = Math.round((paddingBytes / totalSize) * 100);
  const perCacheLine = Math.floor(64 / totalSize);

  return {
    cells,
    placements,
    totalSize,
    maxAlign,
    payloadBytes,
    paddingBytes,
    wastedPct,
    perCacheLine,
  };
}

function formatHexOffset(offset: number): string {
  return `0x${offset.toString(16).padStart(2, "0")}`;
}

function MemoryLayoutPanel() {
  const [fields, setFields] = useState<StructField[]>(ORIGINAL_FIELDS);
  const layout = computeStructLayout(fields);

  const isOriginal = fields.every((f, i) => f.id === ORIGINAL_FIELDS[i].id);
  const isPacked =
    fields[0]?.id === "id" && fields[1]?.id === "len" && fields[2]?.id === "tag";

  function moveField(index: number, delta: -1 | 1) {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= fields.length) return;
    setFields((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, item);
      return copy;
    });
  }

  function packByAlignment() {
    setFields([...ORIGINAL_FIELDS].sort((a, b) => b.align - a.align));
  }

  function resetOriginal() {
    setFields(ORIGINAL_FIELDS);
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        {/* Left: Interactive struct Packet field ordering */}
        <div className="space-y-3 rounded-xl border border-[var(--instrument-border,rgb(160_190_255/0.16))] bg-[var(--instrument-surface,#162036)] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-sm font-medium text-[var(--instrument-ink,#f4f7fd)]">
              <span className="text-[#8fb8f5]">struct</span> Packet {"{"}
            </span>
            <div className="flex items-center gap-2">
              {!isPacked ? (
                <button
                  type="button"
                  onClick={packByAlignment}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#ffc93a] px-3 py-1 text-xs font-semibold text-[#0c1220] transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffc93a]"
                >
                  <Sparkles className="size-3" aria-hidden />
                  Pack by alignment
                </button>
              ) : null}
              {!isOriginal ? (
                <button
                  type="button"
                  onClick={resetOriginal}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--instrument-border,rgb(160_190_255/0.22))] px-2.5 py-1 text-xs text-[var(--instrument-soft,#9aa5bd)] transition-colors hover:text-[var(--instrument-ink,#f4f7fd)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffc93a]"
                >
                  <RotateCcw className="size-3" aria-hidden />
                  Reset original
                </button>
              ) : null}
            </div>
          </div>

          <ul className="space-y-2" aria-label="Struct fields">
            {layout.placements.map(({ field, offset, leadPad }, idx) => (
              <li
                key={field.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-[var(--instrument-border,rgb(160_190_255/0.14))] bg-[var(--instrument-bg,#0f1626)] px-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    aria-hidden
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: field.color }}
                  />
                  <div className="min-w-0">
                    <div className="font-mono text-sm text-[var(--instrument-ink,#f4f7fd)]">
                      <span className="text-[#8fb8f5]">{field.type}</span>{" "}
                      <span>{field.name};</span>
                    </div>
                    <div className="flex flex-wrap gap-x-2.5 font-mono text-[11px] text-[var(--instrument-soft,#9aa5bd)]">
                      <span>offset {formatHexOffset(offset)}</span>
                      <span>size {field.size}B</span>
                      <span>align {field.align}B</span>
                      {leadPad > 0 ? (
                        <span className="text-[#ff9a8a]">
                          +{leadPad}B pad before
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveField(idx, -1)}
                    disabled={idx === 0}
                    aria-label={`Move ${field.name} up`}
                    className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md border border-[var(--instrument-border,rgb(160_190_255/0.2))] text-[var(--instrument-soft,#9aa5bd)] transition-colors hover:border-[#ffc93a]/60 hover:text-[var(--instrument-ink,#f4f7fd)] disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <ArrowUp className="size-3.5" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveField(idx, 1)}
                    disabled={idx === fields.length - 1}
                    aria-label={`Move ${field.name} down`}
                    className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md border border-[var(--instrument-border,rgb(160_190_255/0.2))] text-[var(--instrument-soft,#9aa5bd)] transition-colors hover:border-[#ffc93a]/60 hover:text-[var(--instrument-ink,#f4f7fd)] disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <ArrowDown className="size-3.5" aria-hidden />
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <div className="font-mono text-sm text-[var(--instrument-soft,#9aa5bd)]">
            {"};"}
          </div>
        </div>

        {/* Right: Byte strip + live ABI metrics */}
        <div className="flex flex-col justify-between gap-5 rounded-xl border border-[var(--instrument-border,rgb(160_190_255/0.16))] bg-[var(--instrument-surface,#162036)] p-4 sm:p-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-[var(--instrument-ink,#f4f7fd)]">
                Byte layout ({layout.totalSize} bytes)
              </span>
              <span className="font-mono text-xs text-[var(--instrument-soft,#9aa5bd)]">
                0x00 .. {formatHexOffset(layout.totalSize - 1)}
              </span>
            </div>

            <div
              className="grid grid-cols-4 gap-1.5 sm:grid-cols-6"
              role="list"
              aria-label="Struct byte offsets"
            >
              {layout.cells.map((cell) =>
                cell.kind === "field" ? (
                  <div
                    key={cell.offset}
                    role="listitem"
                    className="flex flex-col justify-between rounded-lg px-2 py-2 font-mono transition-all"
                    style={{
                      backgroundColor: cell.field.color,
                      color: cell.field.labelColor,
                    }}
                  >
                    <span className="text-[10px] opacity-75">
                      {formatHexOffset(cell.offset)}
                    </span>
                    <span className="mt-1 truncate text-xs font-semibold">
                      {cell.field.name}[{cell.byteIndex}]
                    </span>
                  </div>
                ) : (
                  <div
                    key={cell.offset}
                    role="listitem"
                    title={cell.reason}
                    className="flex flex-col justify-between rounded-lg border border-dashed border-[#ff9a8a]/55 bg-[#ff9a8a]/10 px-2 py-2 font-mono text-[#ff9a8a]"
                  >
                    <span className="text-[10px] opacity-80">
                      {formatHexOffset(cell.offset)}
                    </span>
                    <span className="mt-1 truncate text-xs">pad</span>
                  </div>
                )
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[var(--instrument-soft,#9aa5bd)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-[#ffc93a]" />
                tag (1B)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-[#8fb8f5]" />
                id (4B)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-[#6fd6a4]" />
                len (2B)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm border border-dashed border-[#ff9a8a]" />
                padding ({layout.paddingBytes}B)
              </span>
            </div>
          </div>

          {/* 4 live ABI readout cells */}
          <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-[var(--instrument-border,rgb(160_190_255/0.14))] bg-[var(--instrument-bg,#0f1626)] px-3 py-2.5">
              <dt className="font-mono text-[11px] text-[var(--instrument-soft,#9aa5bd)]">
                sizeof(Packet)
              </dt>
              <dd
                className={cn(
                  "mt-0.5 font-mono text-lg font-semibold tabular-nums",
                  layout.totalSize === 8 ? "text-[#6fd6a4]" : "text-[#ffc93a]"
                )}
              >
                {layout.totalSize} B
              </dd>
            </div>
            <div className="rounded-lg border border-[var(--instrument-border,rgb(160_190_255/0.14))] bg-[var(--instrument-bg,#0f1626)] px-3 py-2.5">
              <dt className="font-mono text-[11px] text-[var(--instrument-soft,#9aa5bd)]">
                alignof(Packet)
              </dt>
              <dd className="mt-0.5 font-mono text-lg font-semibold text-[var(--instrument-ink,#f4f7fd)] tabular-nums">
                {layout.maxAlign} B
              </dd>
            </div>
            <div className="rounded-lg border border-[var(--instrument-border,rgb(160_190_255/0.14))] bg-[var(--instrument-bg,#0f1626)] px-3 py-2.5">
              <dt className="font-mono text-[11px] text-[var(--instrument-soft,#9aa5bd)]">
                padding waste
              </dt>
              <dd
                className={cn(
                  "mt-0.5 font-mono text-lg font-semibold tabular-nums",
                  layout.paddingBytes === 1
                    ? "text-[#6fd6a4]"
                    : "text-[#ff9a8a]"
                )}
              >
                {layout.paddingBytes} B ({layout.wastedPct}%)
              </dd>
            </div>
            <div className="rounded-lg border border-[var(--instrument-border,rgb(160_190_255/0.14))] bg-[var(--instrument-bg,#0f1626)] px-3 py-2.5">
              <dt className="font-mono text-[11px] text-[var(--instrument-soft,#9aa5bd)]">
                per 64B line
              </dt>
              <dd className="mt-0.5 font-mono text-lg font-semibold text-[var(--instrument-ink,#f4f7fd)] tabular-nums">
                {layout.perCacheLine} structs
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--instrument-border,rgb(160_190_255/0.14))] pt-4 text-sm">
        <span className="text-[var(--instrument-soft,#9aa5bd)]">
          Reorder fields or click Pack by alignment to eliminate internal
          padding.
        </span>
        <Link
          href="/topics/object-layout-and-alignment?view=debugger"
          className="font-medium text-[#ffc93a] underline decoration-[#ffc93a]/50 underline-offset-4 hover:decoration-[#ffc93a]"
        >
          Open full layout debugger
        </Link>
      </div>
    </div>
  );
}

type GraderStep = 0 | 1 | 2;

const GRADER_STEPS: { label: string }[] = [
  { label: "1. Buggy push_back" },
  { label: "2. ASan catches UAF" },
  { label: "3. Fix & green check" },
];

function SanitizerGraderPanel() {
  const [step, setStep] = useState<GraderStep>(0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Stage 2 playthrough steps">
        {GRADER_STEPS.map((s, idx) => {
          const active = step === idx;
          return (
            <button
              key={s.label}
              type="button"
              aria-pressed={active}
              onClick={() => setStep(idx as GraderStep)}
              className={cn(
                "cursor-pointer rounded-full border px-3.5 py-1.5 font-mono text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffc93a]",
                active
                  ? "border-[#ffc93a] bg-[#ffc93a] text-[#0c1220]"
                  : "border-[var(--instrument-border,rgb(160_190_255/0.2))] bg-[var(--instrument-surface,#162036)] text-[var(--instrument-soft,#9aa5bd)] hover:text-[var(--instrument-ink,#f4f7fd)]"
              )}
            >
              {s.label}
            </button>
          );
        })}
      </div>

      {step === 0 ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)]">
          <div className="overflow-hidden rounded-xl border border-[var(--instrument-border,rgb(160_190_255/0.16))] bg-[var(--instrument-surface,#162036)]">
            <div className="flex items-center justify-between border-b border-[var(--instrument-border,rgb(160_190_255/0.14))] px-4 py-2.5 font-mono text-xs text-[var(--instrument-soft,#9aa5bd)]">
              <span>include/my/vector.hpp</span>
              <span className="text-[#ffc93a]">Stage 2: push_back</span>
            </div>
            <pre className="overflow-x-auto px-4 py-3.5 font-mono text-[0.8rem] leading-[1.65] text-[var(--instrument-ink,#f4f7fd)]">
              <code>
                <span className="block text-[var(--instrument-soft,#9aa5bd)]">
                  {"void push_back(const T& value) {"}
                </span>
                <span className="block">{"  if (size_ == capacity_) {"}</span>
                <span className="block">
                  {"    std::size_t new_cap = capacity_ ? capacity_ * 2 : 1;"}
                </span>
                <span className="block">
                  {"    T* fresh = std::allocator<T>{}.allocate(new_cap);"}
                </span>
                <span className="-mx-4 block border-l-2 border-[#ff9a8a] bg-[#ff9a8a]/15 px-4 text-[#ff9a8a]">
                  {"    std::allocator<T>{}.deallocate(data_, cap_);"}
                </span>
                <span className="block">
                  {"    for (std::size_t i = 0; i < size_; ++i)"}
                </span>
                <span className="-mx-4 block border-l-2 border-[#ffc93a] bg-[#ffc93a]/15 px-4 text-[#ffc93a]">
                  {
                    "      std::construct_at(fresh + i, std::move(data_[i]));"
                  }
                </span>
                <span className="block">
                  {"    std::destroy(data_, data_ + size_);"}
                </span>
                <span className="block">{"    data_ = fresh;"}</span>
                <span className="block">{"    capacity_ = new_cap;"}</span>
                <span className="block">{"  }"}</span>
                <span className="block text-[var(--instrument-soft,#9aa5bd)]">
                  {"}"}
                </span>
              </code>
            </pre>
          </div>

          <div className="flex flex-col justify-between gap-4 rounded-xl border border-[var(--instrument-border,rgb(160_190_255/0.16))] bg-[var(--instrument-surface,#162036)] p-4 sm:p-5">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#ffc93a]/40 bg-[#ffc93a]/10 px-2.5 py-1 font-mono text-xs text-[#ffc93a]">
                <ShieldAlert className="size-3.5" aria-hidden />
                Compiles cleanly, undefined behavior at runtime
              </div>
              <p className="text-sm leading-relaxed text-[var(--instrument-ink,#f4f7fd)]">
                <code>deallocate(data_, cap_)</code> returns the old buffer to
                the allocator before the loop moves elements out of{" "}
                <code>data_[i]</code>.
              </p>
              <p className="text-xs leading-relaxed text-[var(--instrument-soft,#9aa5bd)]">
                Plain test output only sees garbage (<code>4696 == 10</code>).
                Run Stage 2 under AddressSanitizer to pinpoint the exact read.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="w-fit cursor-pointer rounded-full bg-[#ffc93a] px-4 py-2 text-xs font-semibold text-[#0c1220] transition-opacity hover:opacity-90"
            >
              Run ASan & UBSan
            </button>
          </div>
        </div>
      ) : null}

      {step === 1 ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)]">
          <div className="overflow-hidden rounded-xl border border-[#ff9a8a]/35 bg-[#0a0f1c]">
            <div className="flex items-center justify-between border-b border-[var(--instrument-border,rgb(160_190_255/0.14))] px-4 py-2.5 font-mono text-xs text-[var(--instrument-soft,#9aa5bd)]">
              <span>terminal (g++-16)</span>
              <span className="text-[#ff9a8a]">SIGABRT (ASan)</span>
            </div>
            <pre className="overflow-x-auto px-4 py-3.5 font-mono text-[0.78rem] leading-[1.65] text-[var(--instrument-ink,#f4f7fd)]">
              <code>
                <span className="block text-[var(--instrument-ink,#f4f7fd)]">
                  $ ./cppatlas test --only 2 --preset asan-ubsan
                </span>
                <span className="block text-[var(--instrument-soft,#9aa5bd)]">
                  configuring (asan-ubsan, CXX=g++-16) ...
                </span>
                <span className="block text-[#ff9a8a]">
                  stage 2 ✗ push-back
                </span>
                <span className="mt-1 block font-semibold text-[#ff9a8a]">
                  ==23996==ERROR: AddressSanitizer: heap-use-after-free
                </span>
                <span className="block text-[#ffc93a]">
                  READ of size 4 at 0x602000000b10 thread T0
                </span>
                <span className="block text-[var(--instrument-ink,#f4f7fd)]">
                  {"    #1 my::vector<int>::push_back(int const&)"}
                </span>
                <span className="mt-1 block text-[#ff9a8a]">
                  freed by thread T0 here (freed by push_back):
                </span>
                <span className="block text-[var(--instrument-soft,#9aa5bd)]">
                  {
                    "    #3 std::__new_allocator<int>::deallocate(int*, unsigned long)"
                  }
                </span>
                <span className="block text-[var(--instrument-ink,#f4f7fd)]">
                  {"    #4 my::vector<int>::push_back(int const&)"}
                </span>
              </code>
            </pre>
          </div>

          <div className="flex flex-col justify-between gap-4 rounded-xl border border-[var(--instrument-border,rgb(160_190_255/0.16))] bg-[var(--instrument-surface,#162036)] p-4 sm:p-5">
            <div className="space-y-4">
              <div className="text-xs font-medium text-[var(--instrument-soft,#9aa5bd)]">
                Buffer state when capacity doubles (2 to 4)
              </div>

              <div className="space-y-2 rounded-lg border border-[#ff9a8a]/40 bg-[#ff9a8a]/10 p-3">
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="text-[#ff9a8a]">old buffer (data_)</span>
                  <span className="rounded bg-[#ff9a8a]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#ff9a8a]">
                    freed
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                  <div className="rounded border border-dashed border-[#ff9a8a]/60 bg-[#0f1626] px-2.5 py-1.5 text-center text-[#ff9a8a]">
                    [10]
                  </div>
                  <div className="rounded border border-dashed border-[#ff9a8a]/60 bg-[#0f1626] px-2.5 py-1.5 text-center text-[#ff9a8a]">
                    [20]
                  </div>
                </div>
                <p className="font-mono text-[11px] text-[#ffc93a]">
                  std::move(data_[i]) reads freed heap memory
                </p>
              </div>

              <div className="space-y-2 rounded-lg border border-[var(--instrument-border,rgb(160_190_255/0.16))] bg-[var(--instrument-bg,#0f1626)] p-3">
                <div className="flex items-center justify-between font-mono text-xs text-[#8fb8f5]">
                  <span>fresh buffer</span>
                  <span className="text-[10px] text-[var(--instrument-soft,#9aa5bd)]">
                    4 slots
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 font-mono text-xs text-[var(--instrument-soft,#9aa5bd)]">
                  <div className="rounded border border-dashed border-[var(--instrument-border,rgb(160_190_255/0.2))] py-1.5 text-center">
                    [ ]
                  </div>
                  <div className="rounded border border-dashed border-[var(--instrument-border,rgb(160_190_255/0.2))] py-1.5 text-center">
                    [ ]
                  </div>
                  <div className="rounded border border-dashed border-[var(--instrument-border,rgb(160_190_255/0.2))] py-1.5 text-center">
                    [ ]
                  </div>
                  <div className="rounded border border-dashed border-[var(--instrument-border,rgb(160_190_255/0.2))] py-1.5 text-center">
                    [ ]
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setStep(2)}
              className="w-fit cursor-pointer rounded-full bg-[#6fd6a4] px-4 py-2 text-xs font-semibold text-[#0c1220] transition-opacity hover:opacity-90"
            >
              Move deallocate below destroy
            </button>
          </div>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div className="overflow-hidden rounded-xl border border-[var(--instrument-border,rgb(160_190_255/0.16))] bg-[var(--instrument-surface,#162036)]">
            <div className="flex items-center justify-between border-b border-[var(--instrument-border,rgb(160_190_255/0.14))] px-4 py-2.5 font-mono text-xs text-[var(--instrument-soft,#9aa5bd)]">
              <span>fixed-vector.hpp</span>
              <span className="text-[#6fd6a4]">deallocate after destroy</span>
            </div>
            <pre className="overflow-x-auto px-4 py-3.5 font-mono text-[0.8rem] leading-[1.65] text-[var(--instrument-ink,#f4f7fd)]">
              <code>
                <span className="block">
                  {"  T* fresh = std::allocator<T>{}.allocate(new_cap);"}
                </span>
                <span className="block">
                  {"  for (std::size_t i = 0; i < size_; ++i)"}
                </span>
                <span className="block">
                  {"    std::construct_at(fresh + i, std::move(data_[i]));"}
                </span>
                <span className="block">
                  {"  std::destroy(data_, data_ + size_);"}
                </span>
                <span className="-mx-4 block border-l-2 border-[#6fd6a4] bg-[#6fd6a4]/15 px-4 text-[#6fd6a4]">
                  {"  std::allocator<T>{}.deallocate(data_, capacity_);"}
                </span>
                <span className="block">{"  data_ = fresh;"}</span>
                <span className="block">{"  capacity_ = new_cap;"}</span>
              </code>
            </pre>
          </div>

          <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#6fd6a4]/35 bg-[#0a0f1c] p-4 sm:p-5">
            <div className="space-y-3 font-mono text-xs leading-relaxed">
              <div className="text-[var(--instrument-ink,#f4f7fd)]">
                $ ./cppatlas submit
              </div>
              <div className="text-[#6fd6a4]">stage 1 ✓ empty-vector</div>
              <div className="text-[#6fd6a4]">stage 2 ✓ push-back</div>
              <div className="rounded-lg border border-[#6fd6a4]/30 bg-[#6fd6a4]/10 px-3 py-2 text-[#6fd6a4]">
                stage 2 passed — advanced to stage 3
              </div>
            </div>

            <div className="rounded-xl border border-[var(--instrument-border,rgb(160_190_255/0.16))] bg-[var(--instrument-surface,#162036)] p-3.5">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[#6fd6a4]/20 text-[#6fd6a4]">
                  <Check className="size-3.5" aria-hidden />
                </span>
                <div className="min-w-0 space-y-1">
                  <div className="font-mono text-xs font-semibold text-[var(--instrument-ink,#f4f7fd)]">
                    cppatlas / vector — Stages 1–2 of 8 passed
                  </div>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--instrument-soft,#9aa5bd)]">
                    <span className="inline-flex items-center gap-1">
                      <GitCommitHorizontal className="size-3" aria-hidden />
                      10ba4ef
                    </span>
                    <span>g++ 16.2.0</span>
                    <span>9/9 + 14/14 passed</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--instrument-border,rgb(160_190_255/0.14))] pt-4 text-sm">
        <span className="text-[var(--instrument-soft,#9aa5bd)]">
          Graded remotely with GCC 16.2 and Clang 21 under ASan and UBSan.
        </span>
        <Link
          href="/build/vector/setup"
          className="font-medium text-[#ffc93a] underline decoration-[#ffc93a]/50 underline-offset-4 hover:decoration-[#ffc93a]"
        >
          Start Build your own std::vector
        </Link>
      </div>
    </div>
  );
}

export function HeroMachineInstrument() {
  const [activeIndex, setActiveIndex] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeTab = TABS[activeIndex];

  function onTabKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    const last = TABS.length - 1;
    let next: number | null = null;
    if (e.key === "ArrowRight") next = activeIndex === last ? 0 : activeIndex + 1;
    else if (e.key === "ArrowLeft")
      next = activeIndex === 0 ? last : activeIndex - 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = last;

    if (next !== null) {
      e.preventDefault();
      setActiveIndex(next);
      tabRefs.current[next]?.focus();
    }
  }

  return (
    <section
      aria-label="Interactive C++ machine explorer"
      className="overflow-hidden rounded-[var(--radius-window)] border border-[var(--instrument-border,rgb(160_190_255/0.18))] bg-[var(--instrument-bg,#0f1626)] text-[var(--instrument-ink,#f4f7fd)] shadow-[var(--shadow-window)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--instrument-border,rgb(160_190_255/0.16))] px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="flex shrink-0 gap-1.5" aria-hidden>
            <span className="size-2.5 rounded-full bg-white/15" />
            <span className="size-2.5 rounded-full bg-white/15" />
            <span className="size-2.5 rounded-full bg-white/15" />
          </span>
          <span className="font-mono text-xs text-[var(--instrument-soft,#9aa5bd)]">
            {activeTab.contextLabel}
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Explorer modes"
          className="flex flex-wrap items-center gap-1 rounded-full border border-[var(--instrument-border,rgb(160_190_255/0.18))] bg-[var(--instrument-surface,#162036)] p-1"
        >
          {TABS.map((tab, i) => {
            const selected = i === activeIndex;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`instrument-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`instrument-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveIndex(i)}
                onKeyDown={onTabKeyDown}
                className={cn(
                  "cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffc93a] sm:text-[0.8125rem]",
                  selected
                    ? "bg-[#ffc93a] font-semibold text-[#0c1220]"
                    : "text-[var(--instrument-soft,#9aa5bd)] hover:text-[var(--instrument-ink,#f4f7fd)]"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        id={`instrument-panel-${activeTab.id}`}
        role="tabpanel"
        aria-labelledby={`instrument-tab-${activeTab.id}`}
        className="p-4 sm:p-6"
      >
        {activeTab.id === "layout" ? <MemoryLayoutPanel /> : null}
        {activeTab.id === "sanitizer" ? <SanitizerGraderPanel /> : null}
        {activeTab.id === "trap" ? (
          <div className="rounded-xl bg-paper-raised p-5 text-ink-body sm:p-6">
            <HeroExpressionInspector embedded />
          </div>
        ) : null}
      </div>
    </section>
  );
}
