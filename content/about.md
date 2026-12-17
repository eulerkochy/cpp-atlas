## Why I built C++ Atlas

I am [Koustav Chowdhury](https://github.com/eulerkochy) (`eulerkochy`), and I
built C++ Atlas because modern C++ clicks fastest when you can see the abstract
machine directly rather than memorizing prose rules in isolation.

Standard references tell you *what* the rules are; they rarely show you the
bytes, lifetimes, vtables, or happens-before edges in motion, or let you test
your understanding by building real systems primitives under real sanitizers.
C++ Atlas brings those pieces together in one place:

- **Visualizing the abstract machine.** Interactive debuggers let you step
  through struct padding and alignment, value categories, RAII lifetimes,
  iterator invalidation, coroutines, and memory-order graphs.
- **Real compiler checks.** Code snippets across the study topics are checked
  with `g++-16`, and build challenge submissions compile and run in a sandboxed
  grader against GCC 16.2 and Clang 21 with AddressSanitizer and
  UndefinedBehaviorSanitizer enabled.
- **Zero login wall.** Reading topics, running debuggers, and tracking study
  progress work straight out of the box—everything stays in your browser with
  no account required.
- **MIT open source.** The site, study tracks, debuggers, and challenge
  specifications live in the open on
  [GitHub](https://github.com/eulerkochy/cpp-atlas).

For deeper write-ups on the architecture and curriculum, read
[Field Notes](/notes).

## What is here

- **Study topics.** 115 topics in 13 tracks, each with notes, a concept map and
  a quiz. Every quiz answer cites the clause of the standard it relies on.
- **Build challenges.** You implement `std::vector`, allocators, coroutines,
  `std::execution` senders and receivers, or a chess engine, stage by stage,
  in your own repository. A remote grader runs the tests.
- **The reference.** An offline, restyled snapshot of
  [cppreference.com](https://en.cppreference.com), taken on 9 February 2025.

## The cppreference snapshot

The pages under `/w/cpp` and `/w/c` are cppreference.com content, used under
[CC-BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) and the
[GFDL](https://www.gnu.org/licenses/fdl-1.3.html). Each page links to its
original and says how it was changed: restyled, with site navigation removed
and code windows added. Each page also tells search engines that the
cppreference.com original is the canonical version. C++ Atlas is not affiliated
with cppreference. For the current text of a page, especially for C++26, follow
the link to the original.

## Grading and your data

`./cppatlas submit` and the optional GitHub App send only the challenge files
the grader needs. The tests run in a sandbox. Submitted files and results are
kept in memory only, for 15 minutes after a run finishes. There is no database.

If you install the GitHub App, choose **Only select repositories** and pick
your challenge repository. The app can read the repository's contents, write
checks and read its metadata. It has no account permissions and listens only
to push events.

## Optional AI features

The "Ask AI" menu on topic and reference pages is optional. It opens the
current page in an AI assistant. Nothing on the site requires it.

## Report a mistake

Found a wrong answer, a bad citation or a test that is too strict? Please
[open an issue](https://github.com/eulerkochy/cpp-atlas/issues/new). Include
the page address. Quiz questions and challenge stages also have a **Report an
error** link that fills this in for you.

## License

The site's code and original content are under the
[MIT License](https://github.com/eulerkochy/cpp-atlas/blob/main/LICENSE). The
cppreference pages keep their own licenses, as described above. The source is
on [GitHub](https://github.com/eulerkochy/cpp-atlas).
