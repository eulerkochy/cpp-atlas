"use client";

import { useMemo, useState } from "react";
import { WorldAtlas } from "@/components/WorldAtlas";
import type { AtlasMap } from "@/components/atlas-map-geometry";
import type { AtlasRegionData } from "@/lib/atlas-data";
import { cn } from "@/lib/utils";

export type AtlasTopic = AtlasRegionData["tracks"][number]["topics"][number];
export type AtlasRegion = AtlasRegionData;

interface GuidedRoute {
  id: string;
  label: string;
  summary: string | null;
  slugs: readonly string[] | null;
}

const GUIDED_ROUTES: readonly GuidedRoute[] = [
  {
    id: "all",
    label: "All 115 towns",
    summary: null,
    slugs: null,
  },
  {
    id: "memory-performance",
    label: "Memory & performance",
    summary:
      "Object lifetimes, alignment, strict aliasing, atomics, PMR allocators, and lock-free structures.",
    slugs: [
      "object-lifetime-and-storage",
      "object-layout-and-alignment",
      "strict-aliasing-and-ub",
      "atomics-and-memory-ordering",
      "allocators-and-pmr",
      "containers-and-iterator-invalidation",
      "lock-free-programming-and-aba",
      "span-and-mdspan",
    ],
  },
  {
    id: "modern-cpp",
    label: "Modern C++20–26",
    summary:
      "Concepts, coroutines, ranges, modules, three-way comparison, C++26 senders, reflection, and contracts.",
    slugs: [
      "concepts-and-constraints",
      "coroutines",
      "coroutine-library-and-generators",
      "ranges-and-views",
      "modules",
      "three-way-comparison",
      "senders-and-receivers",
      "reflection",
      "contracts",
      "inplace-vector-and-new-containers",
    ],
  },
  {
    id: "zero-cost",
    label: "Zero-cost abstractions",
    summary:
      "Value categories, move semantics, copy elision, RAII, lambdas, forwarding, CRTP, and virtual dispatch.",
    slugs: [
      "value-categories",
      "copy-and-move",
      "copy-elision",
      "raii-and-resource-management",
      "lambdas",
      "template-instantiation-and-specialization",
      "forwarding-references-and-perfect-forwarding",
      "crtp-and-deducing-this",
      "inheritance-and-virtual-functions",
    ],
  },
  {
    id: "lawyer-traps",
    label: "Standard lawyer traps",
    summary:
      "Evaluation order, ODR, ADL, overload resolution, dangling temporaries, two-phase lookup, and UB.",
    slugs: [
      "evaluation-order",
      "one-definition-rule",
      "name-lookup-and-adl",
      "overload-resolution",
      "reference-binding-and-temporaries",
      "dependent-names-and-two-phase-lookup",
      "strict-aliasing-and-ub",
      "borrowed-ranges-and-dangling",
    ],
  },
];

/**
 * The home page's interactive World Atlas plate. Wraps `<WorldAtlas mode="home" />`
 * with guided expedition route filters.
 */
export function HomeAtlasPlate({
  regions,
  map,
}: {
  regions: AtlasRegionData[];
  /** Built on the server by `getAtlasPayload()`. */
  map: AtlasMap;
}) {
  const [activeRouteId, setActiveRouteId] = useState<string>("all");

  const activeRoute =
    GUIDED_ROUTES.find((route) => route.id === activeRouteId) ??
    GUIDED_ROUTES[0];

  const activeSlugs = useMemo(
    () => (activeRoute.slugs ? new Set(activeRoute.slugs) : null),
    [activeRoute]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center gap-2">
        <div
          role="group"
          aria-label="Guided routes"
          className="flex flex-wrap items-center justify-center gap-2"
        >
          <span className="mr-1 text-xs font-medium text-ink-soft">
            Guided routes
          </span>
          {GUIDED_ROUTES.map((route) => {
            const isActive = route.id === activeRoute.id;
            return (
              <button
                key={route.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setActiveRouteId(route.id)}
                className={cn(
                  "inline-flex h-8 cursor-pointer items-center rounded-full border px-3.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                  isActive
                    ? "border-ink/30 bg-sun text-ink"
                    : "border-line-strong bg-paper-raised text-ink-soft hover:border-ink/40 hover:text-ink"
                )}
              >
                {route.label}
              </button>
            );
          })}
        </div>

        {activeRoute.slugs && activeRoute.summary ? (
          <p className="max-w-[68ch] text-xs leading-relaxed text-ink-soft">
            <span className="font-medium text-ink tabular-nums">
              {activeRoute.slugs.length} towns highlighted:
            </span>{" "}
            {activeRoute.summary}
          </p>
        ) : null}
      </div>

      <WorldAtlas
        regions={regions}
        map={map}
        mode="home"
        highlightedSlugs={activeSlugs}
      />
    </div>
  );
}
