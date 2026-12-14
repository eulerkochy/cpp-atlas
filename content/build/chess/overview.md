## What you will build

You will write a complete C++23 chess engine across an **11-file engine layout**—10 headers under `include/chess/` (`types.hpp`, `bitboard.hpp`, `magic.hpp`, `position.hpp`, `movegen.hpp`, `eval.hpp`, `tt.hpp`, `search.hpp`, `uci.hpp`, and the `chess.hpp` umbrella) plus `src/main.cpp`—alongside `tools/magic_gen.cpp` (table generator) and `bench/sliding_bench.cpp` (microbenchmark and Perft comparison). By Stage 9 you have a working `chess_engine` binary that parses FENs, computes sliding attacks in under a nanosecond, passes Perft across tricky edge cases, searches with alpha-beta pruning, quiescence, iterative deepening, and a transposition table, detects all draw rules, and plays games over the Universal Chess Interface (UCI).

A chess engine is one of the best systems projects in C++. Every layer is small enough to hold in your head, yet performance and correctness bugs show up immediately in node counts, tactical blunders, or Perft mismatches.

## Why a chess engine

Writing a chess engine forces you to make data representation, bit-level algorithms, state rollback, and search bounds work together without allocating on the hot path:

- **Hybrid board representation.** You pair a 64-square array (for O(1) "what piece is on `e4`?") with 64-bit bitboards (for parallel attack generation and population counts with `<bit>`). Keeping the two in exact sync is the foundation everything else rests on.
- **From 20ns to 1ns sliding attacks.** In Stage 2 you write clean `if constexpr` directional shifts and unary-fold ray loops (~20 ns per lookup). In Stage 3 you compress those rays down to <1 ns O(1) lookups using relevancy masks, Carry-Rippler subset enumeration, sparse random magic numbers, flat fancy tables (`include/chess/magic.hpp`), and a comparison against BMI2 hardware `PEXT`—then measure Amdahl's Law end-to-end with `./cppatlas bench`.
- **Zero-allocation undo.** Copying a `Position` at every node is wasteful; instead `make_move` mutates the board in place and records only the irreversible fields in a tiny `UndoState`, while updating the Zobrist hash with a handful of XORs.
- **Exactness before speed.** Perft verifies legal move generation down to a single miscounted en-passant pin. Once Perft is exact, search bugs stand out clearly in node counts and principal variations.

## Interactive Bitboard Register & Magic/PEXT visualizer

Right here on `/build/chess`, you can use the **Chessboard Workbench** to inspect every stage visually while you code locally:

- Load stage benchmark positions (`Startpos`, `Kiwipete`, `En Passant Pin`, `Mate in 2`, `Quiescence Trap`) or paste any FEN.
- Inspect the live **64-bit Register Strip** (8 rank bytes `[63..56]` down to `[7..0]`) synchronized with board hover, plus `0x...` hex masks, `popcount`, and attack overlays per piece or color in the **Bitboards & Attacks** tab.
- Step through the **20ns → 1ns** pipeline in the **Magic & PEXT** tab: toggle Rook or Bishop on any square to see its relevancy mask, masked occupancy (`occ & mask`), packed `PEXT` bits vs sparse magic multiplication and shift, and constructive collisions.
- Run Perft (`d1`–`d3`) with a clickable per-move divide breakdown, or play moves against a built-in search to check tactical lines.

## How it works

Each stage has a page describing the exact frozen C++23 signatures, design tradeoffs, what the doctest suite checks, and common traps.

1. Read the stage page and implement the described types and functions in `include/chess/`.
2. Run `./cppatlas submit`. It uploads your `include/chess/*.hpp` and `src/main.cpp` files to the grader at `run.cppatlas.com`, prints a live `[tester::#N]` log, and stops at the first failing stage.
3. When the stage passes, `.cppatlas.json` advances to the next stage. Commit it and move on. Earlier stages are re-run every time, so a regression shows up immediately.

Grading needs only `curl` and `python3` or `jq` on your machine. No local compiler is required. The grader compiles with GCC 16.2 or Clang 21 in C++23 mode, optionally with AddressSanitizer and UndefinedBehaviorSanitizer.

## Setup

Start with the [setup page](/build/chess/setup): it gets the template repository, the `./cppatlas submit` loop and the GitHub App working before you write any C++, and covers running the tests locally.
