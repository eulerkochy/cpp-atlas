// Spaced review of missed quiz questions, a small Leitner system.
// A wrong answer puts the question in box 1, due one day later. Each correct answer
// given once it is due moves it up a box (3 days, then 7 days); a correct answer in
// box 3 retires it. A correct answer before it is due changes nothing, so retrying a
// question straight after missing it does not count as having remembered it.

export interface ReviewEntry {
  /** 1, 2 or 3 */
  box: number;
  /** Epoch milliseconds when the question is next due. */
  due: number;
}

const DAY = 24 * 60 * 60 * 1000;
export const REVIEW_INTERVAL_DAYS: Record<number, number> = {
  1: 1,
  2: 3,
  3: 7,
};
export const MAX_REVIEW_BOX = 3;

export function scheduleAfterAnswer(
  entry: ReviewEntry | undefined,
  correct: boolean,
  now: number
): ReviewEntry | undefined {
  if (!correct) return { box: 1, due: now + REVIEW_INTERVAL_DAYS[1] * DAY };
  if (!entry) return undefined;
  if (entry.due > now) return entry;
  const box = entry.box + 1;
  if (box > MAX_REVIEW_BOX) return undefined;
  return { box, due: now + REVIEW_INTERVAL_DAYS[box] * DAY };
}

export function isDue(entry: ReviewEntry, now: number): boolean {
  return entry.due <= now;
}
