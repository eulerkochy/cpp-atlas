import Link from "next/link";
import { CalendarClock } from "lucide-react";

/** Shown under a missed question: it is now in the spaced-review queue. */
export function ReviewQueueNote() {
  return (
    <p className="inline-flex items-center gap-1.5 text-[0.82rem] text-ink-soft">
      <CalendarClock className="size-3.5" aria-hidden />
      <span>
        Added to your{" "}
        <Link
          href="/review"
          className="font-medium text-ink underline underline-offset-3 hover:text-ink-body"
        >
          review queue
        </Link>
        ; it comes back tomorrow.
      </span>
    </p>
  );
}
