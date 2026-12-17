// Tests the progress rules of the Socratic tutor (src/lib/socratic.ts). No network, no model.
// Run with `pnpm check:socratic`; needs Node 22.18+ (it imports TypeScript directly).
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import * as S from "../src/lib/socratic.ts";

const refs = ["a", "b", "c", "d", "e", "f"].map((id) => ({ id, label: id }));

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[`*_~]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Asks the next planned question. */
function askNext(session, options) {
  const { session: planned, next } = S.planNext(session, options);
  return { next, session: next ? S.recordQuestion(planned, next, "Q?", "R") : planned };
}
const skill = (s, id) => s.skills.find((k) => k.id === id);

/** A session in the teaching phase where every skill has the given level. */
function teaching(level, patch = {}) {
  const s = S.createSession(refs.slice(0, 4));
  return {
    ...s,
    phase: "teaching",
    focusId: "a",
    turn: 1,
    skills: s.skills.map((k) => ({ ...k, level })),
    ...patch,
  };
}
const pend = (s, p) => ({
  ...s,
  pending: {
    skillId: "a", purpose: "teach", difficulty: 2, independent: true, text: "Q?", rubric: "", ...p,
  },
});
const answer = (s, p, verdict) => S.applyVerdict(pend(s, p), verdict);

test("every topic has a map with 4-10 distinct skill labels and slug ids", () => {
  const topicsDir = new URL("../content/topics/", import.meta.url);
  const dirs = readdirSync(topicsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  assert.ok(dirs.length >= 100);

  for (const slug of dirs) {
    const file = new URL(`../content/topics/${slug}/map.json`, import.meta.url);
    assert.ok(existsSync(file), slug);
    const labels = JSON.parse(readFileSync(file, "utf8")).root.children.map((c) => c.label.trim());
    assert.ok(labels.length >= S.MIN_SKILLS && labels.length <= S.MAX_SKILLS, `${slug}: ${labels.length} skills`);
    assert.equal(new Set(labels).size, labels.length, `${slug}: duplicate labels`);
    const ids = labels.map(slugify);
    assert.ok(ids.every(Boolean), `${slug}: empty slug id`);
    assert.equal(new Set(ids).size, ids.length, `${slug}: duplicate slug ids`);
  }
});

test("the diagnostic asks one question on each of at most five skills, then teaches the weakest", () => {
  let s = S.createSession(refs);
  const asked = [];
  for (const verdict of ["correct", "incorrect", "correct", "correct", "partial"]) {
    const step = askNext(s);
    assert.equal(step.next.purpose, "diagnostic");
    asked.push(step.next.skillId);
    s = S.applyVerdict(step.session, verdict).session;
  }
  assert.deepEqual(asked, ["a", "b", "c", "d", "e"]);
  const { next, session } = askNext(s);
  assert.equal(session.phase, "teaching");
  assert.equal(next.skillId, "f"); // never placed, so weakest
});

test("one correct answer never raises a level; two independent ones do", () => {
  const one = answer(teaching(3), {}, "correct");
  assert.equal(one.change, null);
  const two = answer(one.session, {}, "correct");
  assert.equal(skill(two.session, "a").level, 4);
});

test("assisted answers alone do not raise a level, and level 4 needs two independent ones", () => {
  let r = answer(teaching(2), { independent: false }, "correct");
  r = answer(r.session, { independent: false }, "correct");
  assert.equal(skill(r.session, "a").level, 2);
  r = answer(r.session, {}, "correct");
  assert.equal(skill(r.session, "a").level, 3);

  let t = answer(teaching(3), { independent: false }, "correct");
  t = answer(t.session, {}, "correct");
  assert.equal(skill(t.session, "a").level, 3);
});

test("a partial answer is not a pass and clears earlier ones", () => {
  let r = answer(teaching(3), {}, "correct");
  r = answer(r.session, {}, "partial");
  assert.equal(skill(r.session, "a").passes, 0);
  r = answer(r.session, {}, "correct");
  assert.equal(skill(r.session, "a").level, 3);
});

test("level 5 needs an edge case", () => {
  let r = answer(teaching(4), {}, "correct");
  r = answer(r.session, {}, "correct");
  assert.equal(skill(r.session, "a").level, 4);
  r = answer(r.session, { difficulty: 3 }, "correct");
  assert.equal(skill(r.session, "a").level, 5);
});

test("after an explanation the next question is on the same skill and not independent", () => {
  const { next } = askNext(S.markExplained(teaching(2, { turn: 4 }), "a"));
  assert.equal(next.skillId, "a");
  assert.equal(next.independent, false);
});

test("the question after a miss stays on the skill and is not independent", () => {
  const missed = answer(teaching(3, { turn: 4 }), {}, "incorrect").session;
  const { next } = askNext(missed);
  assert.equal(next.skillId, "a");
  assert.equal(next.independent, false);
});

test("every fourth question reviews another skill; failing it lowers that level", () => {
  const { next, session } = askNext(teaching(3, { turn: 4 }));
  assert.equal(next.purpose, "review");
  assert.notEqual(next.skillId, "a");
  const r = S.applyVerdict(session, "incorrect");
  assert.deepEqual([r.change.from, r.change.to], [3, 2]);
});

test("nudgeDifficulty clamps nudge, drops pending, and skipReview keeps active skill", () => {
  const base = pend(teaching(3, { turn: 4 }), {});
  const easier = S.nudgeDifficulty(base, -1);
  assert.equal(easier.nudge, -1);
  assert.equal(easier.pending, null);
  assert.equal(S.nudgeDifficulty(easier, -1).nudge, -1);

  const { next } = askNext(easier, { skipReview: true });
  assert.equal(next.purpose, "teach");
  assert.equal(next.skillId, "a");
  assert.equal(next.difficulty, 1);

  // Integrative respects negative nudge
  const finalSession = {
    ...teaching(4),
    phase: "final",
    finalPassed: ["a", "b", "c", "d"],
    nudge: -1,
  };
  const { next: intNext } = S.planNext(finalSession);
  assert.equal(intNext.skillId, S.INTEGRATIVE);
  assert.equal(intNext.difficulty, 2);
});

test("shouldExplain never explains on diagnostic skip/tell, explains on teaching tell or repeated miss", () => {
  assert.equal(S.shouldExplain("skip", "diagnostic", null, 0), false);
  assert.equal(S.shouldExplain("tell", "diagnostic", null, 0), false);
  assert.equal(S.shouldExplain("tell", "teach", null, 0), true);
  assert.equal(S.shouldExplain("graded", "teach", "incorrect", 0), false);
  assert.equal(S.shouldExplain("graded", "teach", "incorrect", 1), true);
  assert.equal(S.shouldExplain("graded", "integrative", "partial", 1), true);
});

test("a failed final question sends that skill back to teaching", () => {
  let s = teaching(4);
  let step = askNext(s);
  assert.equal(step.session.phase, "final");
  for (const v of ["correct", "incorrect", "correct", "correct"]) {
    s = S.applyVerdict(step.session, v).session;
    step = askNext(s);
  }
  assert.equal(step.session.phase, "teaching");
  assert.equal(step.next.skillId, "b");
  assert.equal(skill(step.session, "b").level, 3);
});

test("always answering correctly finishes; always failing never does", () => {
  let s = S.createSession(refs);
  let n = 0;
  for (; n < 200; n++) {
    const step = askNext(s);
    s = step.session;
    if (!step.next) break;
    s = S.applyVerdict(s, "correct").session;
  }
  assert.equal(s.phase, "done");
  assert.ok(s.finalPassed.includes(S.INTEGRATIVE));
  console.log(`  perfect run, ${refs.length} skills: ${n} questions`);

  s = S.createSession(refs);
  for (let i = 0; i < 200; i++) s = S.applyVerdict(askNext(s).session, "incorrect").session;
  assert.equal(s.phase, "teaching");
  assert.ok(s.skills.every((k) => (k.level ?? 0) <= 1));
});

test("a session survives JSON (including message verdict & levelChange), and bad data is rejected or clamped", () => {
  const { session } = askNext(S.createSession(refs));
  const withMeta = S.appendMessages(session, {
    role: "tutor",
    text: "Right.",
    question: "Next?",
    verdict: "correct",
    levelChange: { skillId: "a", label: "a", from: 2, to: 3 },
  });
  assert.deepEqual(S.sanitizeSession(JSON.parse(JSON.stringify(withMeta))), withMeta);

  const badVerdict = {
    ...session,
    messages: [{ role: "tutor", text: "Hi", verdict: "bogus", levelChange: { skillId: "a", label: "a", from: 2, to: 99 } }],
  };
  const sanitized = S.sanitizeSession(badVerdict);
  assert.equal(sanitized.messages[0].verdict, undefined);
  assert.equal(sanitized.messages[0].levelChange.to, 5);

  for (const bad of [null, 1, [], {}, { v: 2 }, { ...session, phase: "x" }, { ...session, skills: [] }]) {
    assert.equal(S.sanitizeSession(bad), null);
  }
  const high = { ...session, skills: [{ id: "a", label: "a", level: 99 }] };
  assert.equal(S.sanitizeSession(high).skills[0].level, 5);
});

test("editing a topic's map keeps known skills and drops a question on a removed one", () => {
  const { session } = askNext(teaching(3));
  const r = S.reconcileSession(session, [refs[1], { id: "new", label: "New" }]);
  assert.deepEqual(r.skills.map((k) => [k.id, k.level]), [["b", 3], ["new", null]]);
  assert.equal(r.pending, null);
  assert.equal(r.focusId, null);
});
