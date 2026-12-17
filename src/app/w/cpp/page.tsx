import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { CppReferenceHub } from "@/components/CppReferenceHub";
import { JsonLd } from "@/components/JsonLd";
import { SunlitHeader } from "@/components/SunlitHeader";
import { REFERENCE_LICENSE, REFERENCE_SNAPSHOT } from "@/lib/cppref-engine";
import { getDomainsForLang, getIndexStats } from "@/lib/cppref-index";
import { loadReferencePage, referenceMetadata } from "@/lib/reference-route";
import { absoluteUrl, SITE } from "@/lib/site";

export function generateMetadata(): Metadata {
  return referenceMetadata("cpp", []);
}

export default function CppRootPage() {
  const page = loadReferencePage("cpp", []);
  const stats = getIndexStats("cpp");
  const domains = getDomainsForLang("cpp");

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "C++ Reference",
      description: `Offline snapshot of ${stats.pages.toLocaleString("en-US")} C++ pages across ${stats.domainCount} domains from cppreference.com.`,
      url: absoluteUrl("/w/cpp"),
      inLanguage: "en",
      isPartOf: { "@type": "WebSite", name: SITE.name, url: SITE.url },
      license: REFERENCE_LICENSE.ccBySa,
      dateModified: REFERENCE_SNAPSHOT,
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Portal", item: absoluteUrl("/w") },
        { "@type": "ListItem", position: 2, name: "C++ reference", item: absoluteUrl("/w/cpp") },
      ],
    },
  ];

  return (
    <>
      <JsonLd data={jsonLd} />

      <SunlitHeader maxWidth="7xl" className="mb-8 sm:mb-10">
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-ink-soft">
            <li>
              <Link
                href="/w"
                className="underline decoration-transparent underline-offset-4 hover:text-ink hover:decoration-line-strong"
              >
                Portal
              </Link>
            </li>
            <li aria-hidden className="text-ink-faint">
              /
            </li>
            <li>
              <span aria-current="page" className="font-medium text-ink">
                C++ reference
              </span>
            </li>
          </ol>
        </nav>

        <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-3">
            <h1 className="font-display text-[clamp(2.2rem,5.5vw,4rem)] leading-[1.04] font-[450] tracking-[-0.035em] text-ink">
              C++ Reference
            </h1>
            <p className="max-w-[60ch] text-[1.0625rem] leading-relaxed text-ink-soft">
              All {stats.pages.toLocaleString("en-US")} C++ pages from an offline
              snapshot of cppreference.com, organized by subsystem at the exact
              same addresses.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-sm">
            <Link
              href="/w/c"
              className="rounded-full border border-line-strong bg-paper-raised px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-ink"
            >
              Switch to C reference
            </Link>
            <Link
              href="/explore?lang=cpp"
              className="text-ink-soft underline decoration-line-strong underline-offset-4 hover:text-ink hover:decoration-ink"
            >
              Full directory
            </Link>
            <a
              href={page.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-ink-soft underline decoration-line-strong underline-offset-4 hover:text-ink hover:decoration-ink"
            >
              View on cppreference
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
          </div>
        </div>
      </SunlitHeader>

      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <CppReferenceHub totalPages={stats.pages} />
      </div>

      <section
        aria-labelledby="cpp-domains-heading"
        className="mx-auto mt-20 max-w-7xl px-4 sm:px-6"
      >
        <div className="border-t border-line pt-10">
          <div className="mb-6 flex flex-wrap items-baseline justify-between gap-4">
            <h2
              id="cpp-domains-heading"
              className="font-display text-2xl font-[450] tracking-[-0.02em] text-ink"
            >
              Browse {stats.pages.toLocaleString("en-US")} C++ pages across{" "}
              {stats.domainCount} domains
            </h2>
            <Link
              href="/explore?lang=cpp"
              className="text-sm text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
            >
              Open full directory
            </Link>
          </div>

          <ul className="grid border-t border-line sm:grid-cols-2 lg:grid-cols-3 sm:gap-x-10">
            {domains.map((d) => (
              <li key={d.slug} className="border-b border-line">
                <Link
                  href={`/explore?lang=cpp&domain=${encodeURIComponent(d.name)}`}
                  className="group flex items-baseline justify-between gap-4 py-3.5"
                >
                  <span className="font-display text-lg font-[450] text-ink decoration-sun decoration-2 underline-offset-[5px] group-hover:underline">
                    {d.name}
                  </span>
                  <span className="text-sm text-ink-faint tabular-nums">
                    {d.count}
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <p className="mt-8 text-xs leading-relaxed text-ink-faint">
            Snapshot from{" "}
            <a
              href={page.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-line-strong underline-offset-3 hover:text-ink"
            >
              cppreference.com
            </a>{" "}
            (9 February 2025), licensed under{" "}
            <a
              href={REFERENCE_LICENSE.ccBySa}
              target="_blank"
              rel="license noopener noreferrer"
              className="underline decoration-line-strong underline-offset-3 hover:text-ink"
            >
              CC-BY-SA 3.0
            </a>{" "}
            and the GFDL. Restyled for focused reading; site navigation removed.
          </p>
        </div>
      </section>
    </>
  );
}
