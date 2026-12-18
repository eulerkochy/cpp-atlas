import type { PageSignatureInsight, ReferenceLang } from "@/types/cpp";

export interface ReferencePreviewPayload {
  lang: ReferenceLang;
  path: string;
  href: string;
  title: string;
  summary: string;
  standards: string[];
  headers: string[];
  signatures: PageSignatureInsight[];
  totalSignatures: number;
  returnValue?: string;
  originalUrl: string;
  domain: string | null;
  breadcrumbs: { path: string; title: string }[];
}

export interface ReferenceSheetPayload extends ReferencePreviewPayload {
  bodyHtml: string;
  headings: { id: string; text: string; level: number }[];
}

export interface WikiSummaryPayload {
  found: boolean;
  query?: string;
  title?: string;
  description?: string;
  extract?: string;
  url?: string;
  thumbnail?: string | null;
}
