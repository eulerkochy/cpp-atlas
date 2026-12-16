#!/usr/bin/env node
// Builds content/snippet-facts.json: what GCC and Clang say about every quiz snippet,
// and the observed output of every runnable article snippet.
//
// Usage: node scripts/build-snippet-facts.mjs [--only <slug>]
// Compilers: $GXX (default g++-16) and $CLANGXX (default Homebrew clang++).
//
// Quiz snippets are compiled with -fsyntax-only. Topics in the cpp26 track use
// -std=c++26 (GCC also gets -fcontracts -freflection); others use -std=c++23.
// Article snippets with a main() are built and run at -O0 and -O2 with both
// compilers, twice each; an output is recorded only when every run exits 0 and
// prints the same non-empty stdout, so outputs that depend on UB, timing or
// addresses are left out.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { parseFrontmatter } from "./lib/frontmatter.mjs";
import { hashSnippet } from "./lib/snippet-hash.mjs";

const GXX = process.env.GXX || "g++-16";
const CLANGXX = process.env.CLANGXX || "/opt/homebrew/opt/llvm/bin/clang++";
const ROOT = path.join(process.cwd(), "content");
const TOPICS = path.join(ROOT, "topics");
const OUT = path.join(ROOT, "snippet-facts.json");
const onlyIdx = process.argv.indexOf("--only");
const only = onlyIdx > 0 ? process.argv[onlyIdx + 1] : null;

const tracks = JSON.parse(
  fs.readFileSync(path.join(ROOT, "tracks.json"), "utf8")
);
const trackList = Array.isArray(tracks) ? tracks : tracks.tracks;
const cpp26Topics = new Set(
  (trackList.find((t) => t.id === "cpp26")?.topics ?? []).map((t) =>
    typeof t === "string" ? t : t.slug
  )
);

// C++26-only syntax or headers, for snippets outside the cpp26 track.
const CPP26_CODE_RE =
  /\bcontract_assert\b|\bpre\s*\(|\bpost\s*\(|\^\^|\[:|<meta>|<contracts>|<inplace_vector>|<hive>|<simd>|<hazard_pointer>|<rcu>|std::execution|\.\.\.\[|is_within_lifetime/;
const wantsCpp26 = (slug, code) =>
  cpp26Topics.has(slug) || CPP26_CODE_RE.test(code);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "snippet-facts-"));
let counter = 0;

function exec(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(
      cmd,
      args,
      { encoding: "utf8", maxBuffer: 16 << 20, ...opts },
      (err, stdout, stderr) => {
        resolve({
          ok: !err,
          code: err ? (typeof err.code === "number" ? err.code : -1) : 0,
          killed: Boolean(err?.killed || err?.signal),
          stdout: stdout ?? "",
          stderr: stderr ?? "",
          enoent: err?.code === "ENOENT",
        });
      }
    );
  });
}

async function version(cmd) {
  const r = await exec(cmd, ["--version"]);
  if (r.enoent) throw new Error(`cannot run ${cmd}`);
  const first = r.stdout.split("\n")[0];
  const m = first.match(/(\d+\.\d+(?:\.\d+)?)/);
  return /clang/i.test(first)
    ? `Clang ${m?.[1] ?? ""}`.trim()
    : `GCC ${m?.[1] ?? ""}`.trim();
}

const UNAVAILABLE_RE =
  /fatal error: [^\n]*(No such file or directory|file not found)/;

/** First error of a failed compile, located in the snippet when possible. */
function diagnose(stderr, file) {
  const base = path.basename(file).replace(/\./g, "\\.");
  const lines = stderr.split("\n");
  const errIdx = lines.findIndex((l) => /\berror:/.test(l));
  const errLine =
    errIdx >= 0 ? lines[errIdx] : (lines.find((l) => l.trim()) ?? "");
  let message = errLine.replace(/^.*?\berror:\s*/, "").trim();
  message = message
    .replace(/\s*\[-W[^\]]+\]$/, "")
    .replace(/std::__cxx11::/g, "std::")
    .replace(/std::__n4861::/g, "std::")
    .replace(/std::__1::/g, "std::");
  if (message.length > 220) message = message.slice(0, 217) + "...";
  const locRe = new RegExp(`${base}:(\\d+):\\d+:`);
  let line;
  const own = errLine.match(locRe);
  if (own) line = Number(own[1]);
  else {
    // Error inside a library header: point at the snippet line that led there.
    for (const l of lines) {
      const m = l.match(locRe);
      if (m) {
        line = Number(m[1]);
        break;
      }
    }
  }
  return { line, message, inHeader: !own };
}

async function syntaxCheck(cmd, flags, code) {
  const file = path.join(tmp, `q${counter++}.cpp`);
  fs.writeFileSync(file, code);
  const limit = cmd === CLANGXX ? "-ferror-limit=3" : "-fmax-errors=3";
  // No -w: Clang reports some ill-formed code (such as a misplaced [[fallthrough]]) as an
  // error-by-default warning, which -w would hide. Warnings never fail the compile.
  const r = await exec(cmd, [...flags, "-fsyntax-only", limit, file], {
    timeout: 60_000,
  });
  if (r.enoent) throw new Error(`cannot run ${cmd}`);
  if (r.ok) return { ok: true };
  if (UNAVAILABLE_RE.test(r.stderr)) return { ok: false, unavailable: true };
  const d = diagnose(r.stderr, file);
  return {
    ok: false,
    line: d.line,
    message: d.message,
    ...(d.inHeader ? { inHeader: true } : {}),
  };
}

const gccFlags = (cpp26) =>
  cpp26 ? ["-std=c++26", "-fcontracts", "-freflection"] : ["-std=c++23"];
// Homebrew libc++ 21 on recent macOS SDKs uses INFINITY in <random> without declaring it;
// define it so that environment bug is not reported as a Clang verdict.
const clangFlags = (cpp26) => [
  cpp26 ? "-std=c++2c" : "-std=c++23",
  "-DINFINITY=__builtin_inff()",
];

// A rejection that only shows the feature is missing from this compiler or its library,
// not a different reading of the code.
const MISSING_FEATURE_RE =
  /no (?:template |member |type )?named '[^']+' in namespace 'std|is not a member of 'std|unknown type name '\w+'|'\w+' in namespace 'std(?:::\w+)*' does not name a (?:template )?type|not implemented|unsupported/i;

function isMissing(self, other, cpp26) {
  if (self.ok || self.unavailable) return false;
  if (MISSING_FEATURE_RE.test(self.message ?? "")) return true;
  // In C++26 code, one compiler accepting what the other rejects means the other has not
  // implemented that part of the draft yet.
  return cpp26 && other.ok;
}

async function quizFacts(code, cpp26) {
  let [gcc, clang] = await Promise.all([
    syntaxCheck(GXX, gccFlags(cpp26), code),
    syntaxCheck(CLANGXX, clangFlags(cpp26), code),
  ]);
  const gMissing = isMissing(gcc, clang, cpp26);
  const cMissing = isMissing(clang, gcc, cpp26);
  // When both reject and one is only missing the feature, the other's error is most
  // likely the same gap surfacing differently (e.g. "declared void" after an unknown type).
  const bothFail =
    !gcc.ok && !clang.ok && !gcc.unavailable && !clang.unavailable;
  if (gMissing || (bothFail && cMissing)) gcc = { ...gcc, missing: true };
  if (cMissing || (bothFail && gMissing)) clang = { ...clang, missing: true };
  return { std: cpp26 ? "c++26" : "c++23", gcc, clang };
}

// Module units span several files and need -fmodules; they cannot be checked alone.
const isModuleUnit = (s) =>
  /^\s*(export\s+)?(module\b|import\s+[\w.:<"])/m.test(s);

async function buildAndRun(cmd, flags, code, opt) {
  const file = path.join(tmp, `a${counter++}.cpp`);
  const bin = file.replace(/\.cpp$/, "");
  fs.writeFileSync(file, code);
  const c = await exec(cmd, [...flags, opt, "-w", file, "-o", bin], {
    timeout: 120_000,
  });
  if (!c.ok) return null;
  const outs = [];
  for (let i = 0; i < 2; i++) {
    const r = await exec(bin, [], { timeout: 5_000 });
    if (!r.ok || r.killed) return null;
    outs.push(r.stdout);
  }
  return outs[0] === outs[1] ? outs[0] : null;
}

// Snippets whose output the article itself calls undefined or unspecified are never recorded.
const UNSTABLE_SOURCE_RE =
  /\bUB\b|undefined behavio|unspecified|implementation[- ]defined|indeterminate|data race|std::random_device|\bthis_thread::sleep|chrono::(system|steady|high_resolution)_clock::now|\brand\(|time\(|&\w+\s*<<|<<\s*\(?void\s*\*|%p\b/i;

async function articleOutput(code, cpp26) {
  if (UNSTABLE_SOURCE_RE.test(code)) return null;
  const runs = await Promise.all([
    buildAndRun(GXX, gccFlags(cpp26), code, "-O0"),
    buildAndRun(GXX, gccFlags(cpp26), code, "-O2"),
    buildAndRun(CLANGXX, clangFlags(cpp26), code, "-O0"),
    buildAndRun(CLANGXX, clangFlags(cpp26), code, "-O2"),
  ]);
  if (runs.some((r) => r === null)) return null;
  if (!runs.every((r) => r === runs[0])) return null;
  const out = runs[0];
  if (!out.trim() || out.length > 2000) return null;
  return out.replace(/\s+$/, "");
}

// ---- collect
const fenceRe = /^(```+|~~~+)\s*([A-Za-z0-9_+-]*)[^\n]*\n([\s\S]*?)^\1\s*$/gm;
const jobs = [];
for (const slug of fs.readdirSync(TOPICS).sort()) {
  if (only && slug !== only) continue;
  const dir = path.join(TOPICS, slug);
  if (!fs.statSync(dir).isDirectory()) continue;
  const art = path.join(dir, "article.md");
  if (fs.existsSync(art)) {
    const { body } = parseFrontmatter(fs.readFileSync(art, "utf8"));
    for (const m of body.matchAll(fenceRe)) {
      if (!/^(cpp|c\+\+|cxx)$/i.test(m[2])) continue;
      const code = m[3];
      if (!/\bmain\s*\(/.test(code) || !/#include/.test(code)) continue;
      jobs.push({ type: "article", slug, code, cpp26: wantsCpp26(slug, code) });
    }
  }
  const quiz = path.join(dir, "quiz.json");
  if (fs.existsSync(quiz)) {
    for (const q of JSON.parse(fs.readFileSync(quiz, "utf8")).questions ?? []) {
      if (q.code && !isModuleUnit(q.code))
        jobs.push({
          type: "quiz",
          slug,
          id: q.id,
          code: q.code,
          cpp26: wantsCpp26(slug, q.code),
        });
    }
  }
}

const [gccName, clangName] = await Promise.all([
  version(GXX),
  version(CLANGXX),
]);

const previous = fs.existsSync(OUT)
  ? JSON.parse(fs.readFileSync(OUT, "utf8"))
  : null;
const outputs = only && previous ? { ...previous.outputs } : {};
const quizzes = only && previous ? { ...previous.quiz } : {};
if (only) {
  for (const [id, f] of Object.entries(quizzes))
    if (f.topic === only) delete quizzes[id];
}

let next = 0,
  done = 0;
async function worker() {
  while (next < jobs.length) {
    const job = jobs[next++];
    const hash = hashSnippet(job.code);
    if (job.type === "article") {
      const out = await articleOutput(job.code, job.cpp26);
      if (out !== null) outputs[hash] = out;
    } else {
      const f = await quizFacts(job.code, job.cpp26);
      if (!(f.gcc.unavailable && f.clang.unavailable)) {
        quizzes[job.id] = { topic: job.slug, hash, ...f };
      }
    }
    done++;
    if (done % 100 === 0) process.stderr.write(`  ${done}/${jobs.length}\n`);
  }
}
const workers = Math.max(2, Math.floor((os.cpus().length - 2) / 2));
await Promise.all(Array.from({ length: workers }, worker));
fs.rmSync(tmp, { recursive: true, force: true });

const sortObj = (o) =>
  Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
const result = {
  compilers: { gcc: gccName, clang: clangName },
  outputs: sortObj(outputs),
  quiz: sortObj(quizzes),
};
fs.writeFileSync(OUT, JSON.stringify(result, null, 2) + "\n");

const q = Object.values(result.quiz);
const real = (r) => !r.unavailable && !r.missing;
const disagree = q.filter(
  (f) => real(f.gcc) && real(f.clang) && f.gcc.ok !== f.clang.ok
).length;
const sameLine = q.filter(
  (f) => !f.gcc.ok && !f.clang.ok && f.gcc.line && f.gcc.line === f.clang.line
).length;
console.log(`${gccName} / ${clangName}`);
console.log(
  `article outputs recorded: ${Object.keys(result.outputs).length} (of ${jobs.filter((j) => j.type === "article").length} runnable snippets)`
);
console.log(
  `quiz snippets: ${q.length}; compilers disagree: ${disagree}; both reject on the same line: ${sameLine}`
);
