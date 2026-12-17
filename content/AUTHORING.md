# Writing a topic

A topic is one idea taken deep, for a reader who already writes C++ professionally and wants
standard-accurate, expert-level understanding. cppreference is exhaustive; a topic gives the
mental model, the rules that surprise, and the proof in code. Accuracy against the standard is
the top priority: a wrong quiz answer is worse than no quiz.

Each topic lives in `content/topics/<slug>/` as three files. `src/lib/topics.ts` reads them and
`src/types/topics.ts` holds the types; `scripts/check-content.mjs` is the executable version of
the rules below. `content/topics/copy-elision/` is a good style model: read all three of its files
before writing. The slug must be listed in exactly one track of `content/tracks.json`
(`{"tracks": [{id, title, description, topics: [slug, ...]}]}`), and the frontmatter `track`
must be the `id` of that track. Order within a track is reading order.

## article.md

Frontmatter between `---` lines, then a markdown body. The frontmatter is a small YAML subset:
quote every string with double quotes (JSON escapes), one key per line, lists as `  - item`.

```yaml
---
title: "Value categories"
summary: "One or two plain sentences: what the reader will understand."
track: "value-semantics"
minutes: 12
standard:
  - "[basic.lval]"
  - "[conv.rval]"
cppreference:
  - title: "Value categories"
    path: "language/value_category"
prerequisites:
  - "initialization-forms"
---
```

- `title`, `summary`, `track` and `minutes` (reading time, integer) are required. The summary is
  the page description, the search snippet and the subtitle under the title.
- `standard`: stable section labels such as `[basic.lval]`, shown as chips linking to eel.is. Use
  labels from C++23 (N4950) unless the topic is newer; do not guess a label, leave it out if unsure.
- `cppreference`: `{title, path}` pairs, where `path` is what follows `/w/cpp/` on
  cppreference.com (a full `url` is accepted too). The site links each one to its offline copy at
  `/w/cpp/<path>`, so only use pages that exist in the snapshot: every page has a file at
  `data/reference/md/<path>.md`. A path that is missing (for instance a page newer than the
  snapshot) falls back to cppreference.com and `pnpm check:content` warns about it.
- `prerequisites`: slugs from `content/tracks.json`. They feed the curriculum graph on `/maps`, so
  they must not form a cycle.

Body: 1300 to 2000 words. No h1 (the title is the page's only h1). Five to eight `##` sections,
`###` sparingly; the `##` headings become the "On this page" rail. Open with a short section
stating the one mental model in plain words, then build. Show every surprising claim with a short
`cpp` fence whose comments say what happens; code windows get Copy and Compiler Explorer buttons.
Use a `text` fence for ASCII diagrams. End with `## What to remember`, a tight bullet list. Say
which standard version changed a rule (C++11/14/17/20/23/26) when it matters. Separate what the
standard guarantees from what implementations happen to do.

Callouts are blockquotes whose first words are bold; use three to six in total:

- `> **Mental model.** ...`
- `> **Pitfall.** ...`
- `> **Standardese.** ...` paraphrases what the standard says and names the section.

### Knowledge checks inside the article

A line of its own that reads `::quiz <question-id>` shows that question from the topic's
`quiz.json` inside the reading, as a card the reader answers before going on. Place four to six
of them, each right after the section that teaches what it tests, never before. Leave a blank
line before and after the directive. A question can appear once; the ones not placed in the
article stay in the quiz view. The page lists every question at the top in a "To complete this
topic" checklist (placed ones first, in reading order) and marks the topic complete when all are
answered correctly. Choose for placement questions that check the idea just taught; keep the
hardest, multi-idea ones for the quiz at the end. `::quiz` lines are removed from Markdown
exports, so a sentence must never refer to "the question below".

Plain GFM only: tables are fine; no HTML, images or footnotes. Write in your own words; do not
copy cppreference or the standard beyond short phrases. The article is also exported as markdown
for NotebookLM audio overviews (`/api/notebook/topic/<slug>`), so write full sentences and never
refer to "the table above".

## quiz.json

`{"questions": [...]}`, normally 8 questions: 3 `warmup`, 3 `tricky`, 2 `standardese`.

- `id`: `<topic-slug>-<short-name>` (or another kebab-case id), unique across the whole site:
  progress, bookmarks and spaced review are keyed by it, so never rename a shipped id.
- `kind`: `warmup`, `tricky` or `standardese`.
- `prompt` (inline markdown), optional `code`, `options` (3 to 5), `answer` (0-based index),
  `explanation`, `refs` (section labels).
- Write questions as situations a working C++ programmer meets, not as definitions to recall:
  a code review comment, a colleague's claim to check, a bug report with the code that caused
  it, a refactor that changed behaviour, a compiler warning to explain, a choice between two
  fixes. Name the situation in one sentence ("A reviewer flags `return std::move(result);`
  in this factory. What does removing the `std::move` change?") and keep the domain concrete
  (an order book, a logger, a config parser, a game loop), with real names, not `foo`/`X`.
  Ask what actually happens, what to change, or which claim is right. Keep a few plain
  recall questions only where the fact itself is the point (a `standardese` question that
  names a rule).
- Favour questions with code: what does this print, is this well-formed, what is this type, how
  many copies, is this a data race, what does the standard guarantee here. Offer "Undefined
  behavior", "Ill-formed", "Implementation-defined" or "Unspecified" as options where honest.
- Distractors are the answers a competent programmer is actually tempted by.
- The explanation (2 to 5 sentences) says why the right answer is right and why the most tempting
  wrong one is wrong.
- Exactly one defensible answer. If it depends on the standard version, name the version in the
  prompt. Never ask for a size or layout number unless the prompt pins the ABI or the standard
  guarantees it. Vary the position of the correct answer.

## map.json

`{"root": {label, note?, children?}}`: a mind map for revision. Root is the topic, four to six
main branches, at most three levels below the root, 18 to 32 nodes. Labels are five words or
fewer. Every non-root node has a `note`: one sentence, at most 160 characters, stating the fact
to recall. Topics with an interactive memory simulator (see `SIMULATOR_BY_TOPIC` in
`src/types/topics.ts`) show it next to the map.

## Verification

Use `g++-16 -std=c++23 -Wall -Wextra` (`-std=c++26` for C++26 topics), and cross-check with
`clang++` where cheap.

- Compile every quiz snippet exactly as written in the JSON. Run the ones that ask about output.
- For "ill-formed" answers, confirm the compiler rejects the code for the reason given.
- For undefined behavior and data races, reason from the standard; never trust observed output.
  Constant evaluation diagnoses most undefined behavior, which makes a good check.
- Only ask about results the standard guarantees. Elision, layout and timing vary by compiler.
- When the compiler and your belief disagree, resolve it before shipping the question.
- Compile every complete article snippet.
- Finish with `pnpm check:content` (structure, ids, tracks, prerequisites, links into the offline
  reference) and `pnpm check:snippets` (advisory `-fsyntax-only` pass over every `cpp` fence and
  quiz snippet; `CXX=clang++ pnpm check:snippets` to use another compiler).

## Snippet facts (compiler verdicts and program output)

`content/snippet-facts.json` is generated; never edit it by hand. After changing quiz snippets or
article code, run `pnpm build:snippet-facts` (needs `g++-16` and Homebrew `clang++`; override with
`GXX` and `CLANGXX`, and pass `--only <slug>` to redo one topic). It records:

- **Quiz snippets:** whether GCC and Clang accept each one (`-fsyntax-only`, C++23, or C++26 for
  the `cpp26` track and C++26-only syntax), with the first error's line and message. After an
  answer, the quiz shows these as "What the compilers say", flagged when the compilers disagree.
  When both reject on the same line and the prompt already says the build fails, the code box
  offers "spot the bug": click the failing line. Questions that ask *which* line fails are left
  out, since the exercise would give the answer away.
- **Article snippets** with `main()`: the program's stdout, recorded only when GCC and Clang at
  `-O0` and `-O2` all print the same thing twice. Those code blocks get "Predict the output";
  comments are blurred while the reader predicts, so a `// prints 42` comment is fine to keep.
  Snippets mentioning UB, unspecified behaviour, clocks or randomness are never recorded.

Entries are keyed by a hash of the code, so an edited snippet loses its facts until the script
runs again; the site just stops showing them, nothing breaks.

## Socratic tutor ("Teach me this")

Every topic whose `map.json` defines 4 to 10 distinct top-level branches gets a Socratic tutor that asks questions instead of explaining. Each branch label becomes a testable skill, so branch labels must name concrete capabilities; renaming a branch resets readers' saved level for that skill. `SOCRATIC_TOPICS` (`src/lib/socratic.ts`) lists the default sample topics tested by `pnpm eval:socratic`.

- `pnpm check:socratic` validates every topic's `map.json` skill tree and tests the rules that decide levels. It needs no key.
- `pnpm eval:socratic` plays wrong, vague and "just tell me" replies against a running dev server with a real model and prints the transcript. It needs `GEMINI_API_KEY`. Run it after changing tutor prompts or grading rules.
