// State and rules of a Socratic tutoring session ("Teach me this" on a topic page).
//
// The teaching method is adapted from Jane Street's socratic-tutor skill
// (https://github.com/janestreet/agent_skills/tree/master/socratic-tutor, MIT, see LICENSE).
// The model asks the questions and judges each answer; everything that decides progress
// lives here, so a level is never raised because the model felt generous.
//
// Keep this file free of runtime imports: scripts/check-socratic.mjs runs it with plain Node.

/** Default topics sampled by scripts/eval-socratic.mjs. Every topic with 4–10 map skills enables the tutor. */
export const SOCRATIC_TOPICS: readonly string[] = [
  "copy-and-move",
  "overload-resolution",
  "object-lifetime-and-storage",
];

export const MIN_SKILLS = 4;
export const MAX_SKILLS = 10;

export const TARGET_LEVEL = 4;
export const MAX_LEVEL = 5;
export const LEVEL_NAMES = [
  "Unaware",
  "Heard of it",
  "Can follow along",
  "Can do with help",
  "Independent",
  "Could teach it",
] as const;

const DIAGNOSTIC_QUESTIONS = 5;
const DIAGNOSTIC_DIFFICULTY: Difficulty[] = [1, 2, 2, 3, 2];
/** Every n-th teaching question goes back to an earlier skill. */
const REVIEW_EVERY = 4;
/** Failed attempts at one idea before the tutor may explain it. */
export const MISSES_BEFORE_EXPLAINING = 2;
const MAX_MESSAGES = 60;
export const MAX_ANSWER_CHARS = 4_000;
const MAX_TEXT_CHARS = 8_000;
export const INTEGRATIVE = "integrative";

/** 1 basic, 2 apply it to a new case, 3 edge case */
export type Difficulty = 1 | 2 | 3;
export type SocraticPhase = "diagnostic" | "teaching" | "final" | "done";
export type QuestionPurpose =
  | "diagnostic"
  | "teach"
  | "review"
  | "final"
  | "integrative";
export type Verdict = "correct" | "partial" | "incorrect";
export type MessageVerdict =
  | "correct"
  | "partial"
  | "incorrect"
  | "clarify"
  | "explained"
  | "diagnostic";

export interface SkillRef {
  id: string;
  label: string;
}

export interface SkillState extends SkillRef {
  /** 0-5, or null until the first answer places it. */
  level: number | null;
  /** Correct answers since the level last changed. */
  passes: number;
  /** Those given without a hint or an explanation just before. */
  independentPasses: number;
  /** Those on an edge case. */
  edgePasses: number;
  /** Failed attempts in a row. */
  misses: number;
  /** The answer was just explained, so the next correct answer is not independent. */
  primed: boolean;
  /** Turn of the last question on this skill. */
  lastAsked: number;
}

export interface PendingQuestion {
  /** A skill id, or INTEGRATIVE. */
  skillId: string;
  purpose: QuestionPurpose;
  difficulty: Difficulty;
  independent: boolean;
  text: string;
  /** What a complete answer contains. Used for grading, never shown. */
  rubric: string;
}

export interface TutorMessage {
  role: "user" | "tutor";
  text: string;
  /** Tutor only: the question, shown after `text`. */
  question?: string;
  /** Tutor only: outcome tag for the reaction to the previous user message. */
  verdict?: MessageVerdict;
  /** Tutor only: skill level transition caused by the previous user message. */
  levelChange?: LevelChange;
}

export interface LevelChange {
  skillId: string;
  label: string;
  from: number | null;
  to: number;
}

export interface SocraticSession {
  v: 1;
  phase: SocraticPhase;
  skills: SkillState[];
  focusId: string | null;
  /** The reader's "easier" / "harder" setting. */
  nudge: -1 | 0 | 1;
  /** Questions asked so far. */
  turn: number;
  integrativeMisses: number;
  finalPassed: string[];
  finalFailed: string[];
  pending: PendingQuestion | null;
  messages: TutorMessage[];
}

export interface NextQuestion {
  skillId: string;
  purpose: QuestionPurpose;
  difficulty: Difficulty;
  independent: boolean;
}

function newSkill(ref: SkillRef): SkillState {
  return {
    id: ref.id,
    label: ref.label,
    level: null,
    passes: 0,
    independentPasses: 0,
    edgePasses: 0,
    misses: 0,
    primed: false,
    lastAsked: 0,
  };
}

export function createSession(skills: SkillRef[]): SocraticSession {
  return {
    v: 1,
    phase: "diagnostic",
    skills: skills.map(newSkill),
    focusId: null,
    nudge: 0,
    turn: 0,
    integrativeMisses: 0,
    finalPassed: [],
    finalFailed: [],
    pending: null,
    messages: [],
  };
}

const clampDifficulty = (n: number): Difficulty =>
  Math.min(3, Math.max(1, n)) as Difficulty;

function patchSkill(
  session: SocraticSession,
  id: string,
  patch: Partial<SkillState>
): SocraticSession {
  return {
    ...session,
    skills: session.skills.map((s) => (s.id === id ? { ...s, ...patch } : s)),
  };
}

const CLEARED = { passes: 0, independentPasses: 0, edgePasses: 0 };

/** The level a first answer places a skill at. */
function placementLevel(verdict: Verdict, difficulty: Difficulty): number {
  if (verdict === "correct") return difficulty === 1 ? 2 : 3;
  if (verdict === "partial") return difficulty === 1 ? 1 : 2;
  return difficulty === 1 ? 0 : 1;
}

/** Records the judgement of the reader's answer to the pending question. */
export function applyVerdict(
  session: SocraticSession,
  verdict: Verdict
): { session: SocraticSession; change: LevelChange | null } {
  const q = session.pending;
  if (!q) return { session, change: null };
  const base: SocraticSession = { ...session, pending: null };

  if (q.skillId === INTEGRATIVE) {
    return {
      session:
        verdict === "correct"
          ? {
              ...base,
              integrativeMisses: 0,
              finalPassed: [...base.finalPassed, INTEGRATIVE],
            }
          : { ...base, integrativeMisses: base.integrativeMisses + 1 },
      change: null,
    };
  }

  const skill = base.skills.find((s) => s.id === q.skillId);
  if (!skill) return { session: base, change: null };

  const settle = (to: number, patch: Partial<SkillState>, next = base) => ({
    session: patchSkill(next, skill.id, { ...patch, level: to }),
    change:
      to === skill.level
        ? null
        : { skillId: skill.id, label: skill.label, from: skill.level, to },
  });

  if (skill.level === null) {
    // Placement is not a failed attempt at something being taught.
    return settle(placementLevel(verdict, q.difficulty), { misses: 0 });
  }

  if (q.purpose === "final") {
    if (verdict === "correct") {
      return settle(
        skill.level,
        { misses: 0, primed: false },
        { ...base, finalPassed: [...base.finalPassed, skill.id] }
      );
    }
    return settle(
      Math.min(skill.level, TARGET_LEVEL - 1),
      { ...CLEARED, misses: 0 },
      { ...base, finalFailed: [...base.finalFailed, skill.id] }
    );
  }

  if (verdict !== "correct") {
    const drop = q.purpose === "review" && verdict === "incorrect" ? 1 : 0;
    return settle(Math.max(0, skill.level - drop), {
      ...CLEARED,
      misses: skill.misses + 1,
    });
  }

  const passes = skill.passes + 1;
  const independentPasses = skill.independentPasses + (q.independent ? 1 : 0);
  const edgePasses = skill.edgePasses + (q.difficulty === 3 ? 1 : 0);
  const to = skill.level + 1;
  const earned =
    to <= MAX_LEVEL &&
    passes >= 2 &&
    independentPasses >= (to >= TARGET_LEVEL ? 2 : 1) &&
    (to < MAX_LEVEL || edgePasses >= 1);

  return earned
    ? settle(to, { ...CLEARED, misses: 0, primed: false })
    : settle(skill.level, {
        passes,
        independentPasses,
        edgePasses,
        misses: 0,
        primed: false,
      });
}

/** The tutor explained the answer: the next correct answer on this skill is not independent. */
export function markExplained(
  session: SocraticSession,
  skillId: string
): SocraticSession {
  if (skillId === INTEGRATIVE) return { ...session, integrativeMisses: 0 };
  return patchSkill(session, skillId, { primed: true, misses: 0 });
}

/** Shifts the session difficulty nudge by -1 or +1 and drops any pending question. */
export function nudgeDifficulty(
  session: SocraticSession,
  delta: -1 | 1
): SocraticSession {
  return {
    ...session,
    nudge: Math.min(1, Math.max(-1, session.nudge + delta)) as -1 | 0 | 1,
    pending: null,
  };
}

/** True when the tutor is allowed to explain the previous question's answer. */
export function shouldExplain(
  kind: "start" | "graded" | "clarify" | "tell" | "skip" | "easier" | "harder",
  purpose: QuestionPurpose,
  verdict: Verdict | null,
  missesBefore: number
): boolean {
  if (kind === "skip") return false;
  if (kind === "tell") return purpose !== "diagnostic";
  return (
    kind === "graded" &&
    verdict !== "correct" &&
    (purpose === "teach" || purpose === "integrative") &&
    missesBefore + 1 >= MISSES_BEFORE_EXPLAINING
  );
}

function difficultyFor(session: SocraticSession, skill: SkillState): Difficulty {
  const level = skill.level ?? 0;
  const base = level <= 1 ? 1 : level < TARGET_LEVEL ? 2 : 3;
  // Straight after a miss the question gets narrower, not harder.
  return clampDifficulty(
    base + session.nudge - (skill.misses > 0 || skill.primed ? 1 : 0)
  );
}

function ask(
  session: SocraticSession,
  skill: SkillState,
  purpose: QuestionPurpose,
  difficulty = difficultyFor(session, skill)
): NextQuestion {
  return {
    skillId: skill.id,
    purpose,
    difficulty,
    independent: !skill.primed && skill.misses === 0,
  };
}

/** Decides what to ask next. `next` is null once the session is finished. */
export function planNext(
  session: SocraticSession,
  options?: { skipReview?: boolean }
): {
  session: SocraticSession;
  next: NextQuestion | null;
} {
  let s = session;

  if (s.phase === "diagnostic") {
    const idx = s.skills
      .slice(0, DIAGNOSTIC_QUESTIONS)
      .findIndex((k) => k.level === null);
    if (idx !== -1) {
      const difficulty = clampDifficulty(DIAGNOSTIC_DIFFICULTY[idx] + s.nudge);
      return {
        session: s,
        next: ask(s, s.skills[idx], "diagnostic", difficulty),
      };
    }
    s = { ...s, phase: "teaching" };
  }

  if (s.phase === "teaching") {
    const open = s.skills.filter((k) => (k.level ?? -1) < TARGET_LEVEL);
    if (open.length > 0) {
      const focus =
        open.find((k) => k.id === s.focusId) ??
        open.reduce((a, b) => ((b.level ?? -1) < (a.level ?? -1) ? b : a));
      s = { ...s, focusId: focus.id };

      const midIdea = focus.misses > 0 || focus.primed;
      if (!options?.skipReview && !midIdea && s.turn % REVIEW_EVERY === 0) {
        const earlier = s.skills
          .filter((k) => k.id !== focus.id && (k.level ?? 0) >= 2)
          .sort((a, b) => a.lastAsked - b.lastAsked)[0];
        if (earlier) return { session: s, next: ask(s, earlier, "review") };
      }
      return { session: s, next: ask(s, focus, "teach") };
    }
    s = { ...s, phase: "final", focusId: null, finalFailed: [] };
  }

  if (s.phase === "final") {
    const left = s.skills.find(
      (k) => !s.finalPassed.includes(k.id) && !s.finalFailed.includes(k.id)
    );
    if (left) {
      return {
        session: s,
        next: ask(s, left, "final", clampDifficulty(3 + Math.min(0, s.nudge))),
      };
    }
    if (s.finalFailed.length > 0) {
      return planNext({ ...s, phase: "teaching", finalFailed: [] });
    }
    if (!s.finalPassed.includes(INTEGRATIVE)) {
      return {
        session: s,
        next: {
          skillId: INTEGRATIVE,
          purpose: "integrative",
          difficulty: clampDifficulty(3 + Math.min(0, s.nudge)),
          independent: s.integrativeMisses === 0,
        },
      };
    }
    s = { ...s, phase: "done" };
  }

  return { session: { ...s, pending: null }, next: null };
}

/** Stores the question the tutor just asked. */
export function recordQuestion(
  session: SocraticSession,
  next: NextQuestion,
  text: string,
  rubric: string
): SocraticSession {
  const turn = session.turn + 1;
  return {
    ...patchSkill(session, next.skillId, { lastAsked: turn }),
    turn,
    pending: {
      ...next,
      text: text.slice(0, MAX_TEXT_CHARS),
      rubric: rubric.slice(0, 2_000),
    },
  };
}

export function appendMessages(
  session: SocraticSession,
  ...messages: TutorMessage[]
): SocraticSession {
  return {
    ...session,
    messages: [...session.messages, ...messages].slice(-MAX_MESSAGES),
  };
}

export function skillsAtTarget(session: SocraticSession): number {
  return session.skills.filter((s) => (s.level ?? 0) >= TARGET_LEVEL).length;
}

// --- Reading untrusted input: localStorage, imported backups, request bodies ---

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec =>
  Boolean(v) && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown, max: number): string =>
  typeof v === "string" ? v.slice(0, max) : "";
const int = (v: unknown, min: number, max: number): number =>
  typeof v === "number" && Number.isInteger(v)
    ? Math.min(max, Math.max(min, v))
    : min;
const oneOf = <T>(v: unknown, values: readonly T[]): T | null =>
  values.includes(v as T) ? (v as T) : null;
const ids = (v: unknown): string[] =>
  Array.isArray(v)
    ? [...new Set(v.filter((x): x is string => typeof x === "string"))].slice(0, 20)
    : [];

export function sanitizeSession(raw: unknown): SocraticSession | null {
  if (!isRec(raw) || raw.v !== 1 || !Array.isArray(raw.skills)) return null;
  const phase = oneOf<SocraticPhase>(raw.phase, [
    "diagnostic",
    "teaching",
    "final",
    "done",
  ]);
  if (!phase) return null;

  const skills: SkillState[] = [];
  for (const k of raw.skills.slice(0, 12)) {
    if (!isRec(k) || typeof k.id !== "string" || typeof k.label !== "string") {
      return null;
    }
    skills.push({
      id: k.id.slice(0, 120),
      label: k.label.slice(0, 200),
      level: typeof k.level === "number" ? int(k.level, 0, MAX_LEVEL) : null,
      passes: int(k.passes, 0, 99),
      independentPasses: int(k.independentPasses, 0, 99),
      edgePasses: int(k.edgePasses, 0, 99),
      misses: int(k.misses, 0, 99),
      primed: k.primed === true,
      lastAsked: int(k.lastAsked, 0, 1_000_000),
    });
  }
  if (skills.length === 0) return null;

  let pending: PendingQuestion | null = null;
  if (isRec(raw.pending)) {
    const p = raw.pending;
    const purpose = oneOf<QuestionPurpose>(p.purpose, [
      "diagnostic",
      "teach",
      "review",
      "final",
      "integrative",
    ]);
    const skillId = str(p.skillId, 120);
    const known =
      skillId === INTEGRATIVE || skills.some((s) => s.id === skillId);
    if (purpose && known && typeof p.text === "string" && p.text) {
      pending = {
        skillId,
        purpose,
        difficulty: int(p.difficulty, 1, 3) as Difficulty,
        independent: p.independent === true,
        text: str(p.text, MAX_TEXT_CHARS),
        rubric: str(p.rubric, 2_000),
      };
    }
  }

  const VALID_VERDICTS: readonly MessageVerdict[] = [
    "correct",
    "partial",
    "incorrect",
    "clarify",
    "explained",
    "diagnostic",
  ];
  const messages: TutorMessage[] = [];
  for (const m of Array.isArray(raw.messages)
    ? raw.messages.slice(-MAX_MESSAGES)
    : []) {
    if (!isRec(m) || (m.role !== "user" && m.role !== "tutor")) continue;
    const question = str(m.question, MAX_TEXT_CHARS);
    const verdict =
      m.role === "tutor" ? oneOf<MessageVerdict>(m.verdict, VALID_VERDICTS) : null;
    let levelChange: LevelChange | undefined;
    if (
      m.role === "tutor" &&
      isRec(m.levelChange) &&
      typeof m.levelChange.skillId === "string" &&
      typeof m.levelChange.label === "string" &&
      typeof m.levelChange.to === "number" &&
      Number.isInteger(m.levelChange.to) &&
      (m.levelChange.from === null ||
        (typeof m.levelChange.from === "number" &&
          Number.isInteger(m.levelChange.from)))
    ) {
      levelChange = {
        skillId: m.levelChange.skillId.slice(0, 120),
        label: m.levelChange.label.slice(0, 200),
        from:
          m.levelChange.from === null
            ? null
            : Math.min(MAX_LEVEL, Math.max(0, m.levelChange.from)),
        to: Math.min(MAX_LEVEL, Math.max(0, m.levelChange.to)),
      };
    }
    messages.push({
      role: m.role,
      text: str(m.text, MAX_TEXT_CHARS),
      ...(question ? { question } : {}),
      ...(verdict ? { verdict } : {}),
      ...(levelChange ? { levelChange } : {}),
    });
  }

  return {
    v: 1,
    phase,
    skills,
    focusId: typeof raw.focusId === "string" ? raw.focusId.slice(0, 120) : null,
    nudge: oneOf<-1 | 0 | 1>(raw.nudge, [-1, 0, 1]) ?? 0,
    turn: int(raw.turn, 0, 1_000_000),
    integrativeMisses: int(raw.integrativeMisses, 0, 99),
    finalPassed: ids(raw.finalPassed),
    finalFailed: ids(raw.finalFailed),
    pending,
    messages,
  };
}

/** Matches a saved session to the topic's current skills, in case its map was edited. */
export function reconcileSession(
  session: SocraticSession,
  skills: SkillRef[]
): SocraticSession {
  const saved = new Map(session.skills.map((s) => [s.id, s]));
  const next = skills.map((ref) => {
    const old = saved.get(ref.id);
    return old ? { ...old, label: ref.label } : newSkill(ref);
  });
  const known = (id: string) =>
    id === INTEGRATIVE || next.some((s) => s.id === id);
  const grew = next.some((s) => !saved.has(s.id));
  return {
    ...session,
    skills: next,
    phase:
      grew && (session.phase === "final" || session.phase === "done")
        ? "teaching"
        : session.phase,
    focusId: session.focusId && known(session.focusId) ? session.focusId : null,
    finalPassed: session.finalPassed.filter(known),
    finalFailed: session.finalFailed.filter(known),
    pending:
      session.pending && known(session.pending.skillId) ? session.pending : null,
  };
}
