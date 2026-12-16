import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { ReviewClient } from "@/components/ReviewClient";

export const metadata: Metadata = {
  title: "Review missed questions",
  description:
    "Spaced review of the C++ quiz questions you missed: each comes back after one, three and seven days until you get it right every time.",
  alternates: { canonical: "/review" },
  // The queue lives in the reader's browser, so the page has nothing to index.
  robots: { index: false, follow: true },
};

export default function ReviewPage() {
  return (
    <>
      <PageHeader title="Review">
        Questions you missed come back here after one day, then three, then
        seven. Answer one correctly each time it returns and it leaves the
        queue; miss it again and it starts over.
      </PageHeader>
      <div className="mx-auto max-w-4xl px-4 pb-24 sm:px-6">
        <ReviewClient />
      </div>
    </>
  );
}
