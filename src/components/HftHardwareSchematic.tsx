import { AlertTriangle, CheckCircle2, Cpu } from "lucide-react";
import type { HftSchematicData } from "@/data/hft-interview";
import { cn } from "@/lib/utils";

export function HftHardwareSchematic({
  schematic,
  className,
}: {
  schematic: HftSchematicData;
  className?: string;
}) {
  return (
    <figure
      className={cn(
        "overflow-hidden rounded-[var(--radius-window)] border border-[var(--instrument-border)] bg-[var(--instrument-bg)] text-[var(--instrument-ink)] shadow-window",
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--instrument-border)] bg-[var(--instrument-surface)] px-4 py-2.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex shrink-0 gap-1.5" aria-hidden>
            <span className="size-2.5 rounded-full bg-white/15" />
            <span className="size-2.5 rounded-full bg-white/15" />
            <span className="size-2.5 rounded-full bg-white/15" />
          </span>
          <figcaption className="truncate font-mono text-xs text-[var(--instrument-soft)]">
            {schematic.title}
          </figcaption>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-chip)] border border-[var(--instrument-border)] bg-[var(--instrument-bg)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--instrument-soft)]">
          <Cpu className="size-3 text-sun" aria-hidden />
          <span>{schematic.archBadge}</span>
        </span>
      </div>

      <div className="grid gap-4 p-4 sm:p-5 md:grid-cols-2">
        {schematic.lanes.map((lane) => {
          const isTrap = lane.tone === "trap";
          return (
            <div
              key={lane.title}
              className={cn(
                "flex flex-col rounded-[var(--radius-panel)] border p-4",
                isTrap
                  ? "border-[#ff9a8a]/25 bg-[#3a1a22]/30"
                  : "border-[#6fd6a4]/25 bg-[#0f2b27]/30"
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2">
                  {isTrap ? (
                    <AlertTriangle
                      className="mt-0.5 size-4 shrink-0 text-[#ff9a8a]"
                      aria-hidden
                    />
                  ) : (
                    <CheckCircle2
                      className="mt-0.5 size-4 shrink-0 text-[#6fd6a4]"
                      aria-hidden
                    />
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-semibold leading-snug text-[var(--instrument-ink)]">
                      {lane.title}
                    </div>
                    <p className="mt-0.5 text-xs leading-snug text-[var(--instrument-soft)]">
                      {lane.subtitle}
                    </p>
                  </div>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-[var(--radius-chip)] px-2 py-0.5 font-mono text-[10px] font-medium whitespace-nowrap",
                    isTrap
                      ? "bg-[#ff9a8a]/15 text-[#ff9a8a]"
                      : "bg-[#6fd6a4]/15 text-[#6fd6a4]"
                  )}
                >
                  {lane.latencyLabel}
                </span>
              </div>

              <ol className="mt-4 space-y-2.5">
                {lane.steps.map((step, stepIndex) => (
                  <li
                    key={step.label}
                    className="relative flex items-start gap-3 rounded-xl border border-[var(--instrument-border)] bg-[var(--instrument-bg)]/85 px-3 py-2.5"
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-md font-mono text-[10px] font-semibold",
                        isTrap
                          ? "bg-[#ff9a8a]/15 text-[#ff9a8a]"
                          : "bg-sun/20 text-sun"
                      )}
                    >
                      {stepIndex + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-medium text-[var(--instrument-ink)]">
                          {step.label}
                        </span>
                        {step.tag ? (
                          <span
                            className={cn(
                              "rounded px-1.5 py-px font-mono text-[10px]",
                              isTrap
                                ? "bg-[#ff9a8a]/15 text-[#ff9a8a]"
                                : "bg-[#6fd6a4]/15 text-[#6fd6a4]"
                            )}
                          >
                            {step.tag}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--instrument-soft)]">
                        {step.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          );
        })}
      </div>

      <div className="border-t border-[var(--instrument-border)] bg-[var(--instrument-surface)] px-4 py-3 text-xs leading-relaxed text-[var(--instrument-ink)]/90 sm:px-5">
        {schematic.invariant}
      </div>
    </figure>
  );
}
