#!/usr/bin/env bash
# ci.sh - maintainer CI for "Build your own senders and receivers" (not shipped to learners).
#
#   ./ci.sh                      full matrix (all compilers, debug + asan-ubsan)
#   ./ci.sh --quick              debug preset only (the stress leg uses debug too)
#   ./ci.sh --only solution      one leg; comma-separated list allowed:
#                                solution,starter,mutants,stress,tsan,smoke
#   ./ci.sh -j 8                 parallelism for builds and ctest (default: all cores)
#   ./ci.sh --fail-fast          stop after the first failing cell (default: keep going)
#   ./ci.sh --no-ccache          disable ccache (CCACHE_DISABLE=1) for cold timings
#   ./ci.sh --docker [args...]   build .devcontainer/Dockerfile (GCC 16.2 + Clang 21) and run
#                                ./ci.sh [args] inside it, against a copy of this tree
#
# Legs (per compiler):
#   solution  stages 1-9 + harness selftest against solution/include     (debug, asan-ubsan)
#   starter   learner starter: every stage fails to compile with ONLY preflight
#             static_assert diagnostics; the harness selftest passes      (debug)
#   mutants   every broken variant in solution/mutants.txt except race_*: the
#             stages before its target stage pass, its target stage fails (debug)
#   stress    stages 4, 7 and 8 (threads) against the solution, 20 runs each
#                                                                         (asan-ubsan; debug with --quick)
#   tsan      ThreadSanitizer: stages 1-9 against the solution pass, and every
#             race_* mutant makes TSan report in its target stage         (tsan preset)
#             SKIP when the compiler cannot build and run a -fsanitize=thread program
#   smoke     ./cppatlas test: solution -> all 9 pass, exit 0; starter -> exit 1,
#             names stage 1; starter --only 3 -> preflight bullet list only (debug)
#
# Environment:
#   CI_COMPILERS="g++-16 /opt/homebrew/opt/llvm/bin/clang++"   compilers to use
#   CI_DOCKER_COMPILERS="g++ clang++-21"   compilers inside --docker (default: those two)
#   CI_BUILD_ROOT=dir            build root (default: build/ci next to this script)
#   CI_STRESS_RUNS=20            runs per stage in the stress leg
#   CI_MUTANTS="a,b"             only these mutants (names from solution/mutants.txt)
#
# Exit status: 0 if every cell passed (SKIP counts as passed), 1 otherwise, 2 on
# usage/setup errors. Portable to bash 3.2 (macOS) and Linux.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
BR="${CI_BUILD_ROOT:-$ROOT/build/ci}"
STRESS_RUNS="${CI_STRESS_RUNS:-20}"
STAGES="01 02 03 04 05 06 07 08 09"
NSTAGES=9
STRESS_STAGES="04 07 08"

die() { echo "ci.sh: $*" >&2; exit 2; }

ncpu() { getconf _NPROCESSORS_ONLN 2>/dev/null || sysctl -n hw.ncpu 2>/dev/null || echo 4; }

now() { perl -MTime::HiRes=time -e 'printf "%.1f", time' 2>/dev/null || date +%s; }
elapsed() { perl -e 'printf "%.1f", $ARGV[1] - $ARGV[0]' "$1" "$2" 2>/dev/null || echo "?"; }

# ----------------------------------------------------------------- arguments
QUICK=0
ONLY="solution,starter,mutants,stress,tsan,smoke"
JOBS="$(ncpu)"
KEEP_GOING=1
DOCKER=0
PASS_ARGS=""
while [ $# -gt 0 ]; do
    case "$1" in
    --quick) QUICK=1; PASS_ARGS="$PASS_ARGS --quick"; shift ;;
    --only) [ $# -ge 2 ] || die "--only needs a value"; ONLY="$2"; PASS_ARGS="$PASS_ARGS --only $2"; shift 2 ;;
    --only=*) ONLY="${1#--only=}"; PASS_ARGS="$PASS_ARGS $1"; shift ;;
    -j) [ $# -ge 2 ] || die "-j needs a value"; JOBS="$2"; PASS_ARGS="$PASS_ARGS -j $2"; shift 2 ;;
    -j*) JOBS="${1#-j}"; PASS_ARGS="$PASS_ARGS -j ${1#-j}"; shift ;;
    --keep-going) KEEP_GOING=1; PASS_ARGS="$PASS_ARGS $1"; shift ;;
    --fail-fast | --no-keep-going) KEEP_GOING=0; PASS_ARGS="$PASS_ARGS $1"; shift ;;
    --no-ccache) export CCACHE_DISABLE=1; PASS_ARGS="$PASS_ARGS $1"; shift ;;
    --docker) DOCKER=1; shift ;;
    -h | --help) sed -n '2,39p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) die "unknown argument '$1' (try --help)" ;;
    esac
done
case "$JOBS" in '' | *[!0-9]*) die "-j needs a number" ;; esac
for leg in $(echo "$ONLY" | tr ',' ' '); do
    case "$leg" in solution | starter | mutants | stress | tsan | smoke) ;; *) die "unknown leg '$leg' for --only" ;; esac
done
want() { case ",$ONLY," in *",$1,"*) return 0 ;; *) return 1 ;; esac; }

# ----------------------------------------------------------------- docker mode
if [ $DOCKER -eq 1 ]; then
    command -v docker >/dev/null 2>&1 || die "docker not found"
    docker info >/dev/null 2>&1 || die "docker daemon not reachable (macOS + Colima: run 'colima start')"
    IMG="cppatlas-execution-ci:local"
    mkdir -p "$BR"
    echo "docker: building $IMG from .devcontainer/Dockerfile ..."
    docker build -q -t "$IMG" -f "$ROOT/.devcontainer/Dockerfile" "$ROOT/.devcontainer" >"$BR/docker-build.log" 2>&1 ||
        { tail -30 "$BR/docker-build.log"; die "docker build failed (log: $BR/docker-build.log)"; }
    # The tree is copied in (docker cp), not bind-mounted: the Docker VM may not
    # share this host path (Colima does not share /private/tmp, for example).
    DARGS="--cap-add=SYS_PTRACE --security-opt seccomp=unconfined -e NO_COLOR=1 -e CI_BUILD_ROOT=/tmp/ci-build"
    # CI_DOCKER_COMPILERS (not CI_COMPILERS: host paths mean nothing in the container)
    # picks the compilers inside the container; default: the image's GCC 16.2 (g++)
    # and Clang 21 (clang++-21), the verified pair.
    ENVF="$BR/docker-env.txt"
    echo "CI_COMPILERS=${CI_DOCKER_COMPILERS:-g++ clang++-21}" >"$ENVF"
    [ -n "${CI_STRESS_RUNS:-}" ] && echo "CI_STRESS_RUNS=$CI_STRESS_RUNS" >>"$ENVF"
    [ -n "${CI_MUTANTS:-}" ] && echo "CI_MUTANTS=$CI_MUTANTS" >>"$ENVF"
    # shellcheck disable=SC2086 # DARGS / PASS_ARGS are intentionally word-split
    CID="$(docker create $DARGS --env-file "$ENVF" "$IMG" \
        bash -c 'cd /workspaces/execution && ./ci.sh "$@"' ci.sh $PASS_ARGS)"
    trap 'docker rm -f "$CID" >/dev/null 2>&1 || true' EXIT
    parent="$(dirname "$ROOT")"
    base="$(basename "$ROOT")"
    # bsdtar (macOS): rename with -s and drop xattrs / AppleDouble files, which
    # the container filesystem rejects (com.apple.provenance).
    if tar --version 2>/dev/null | grep -q GNU; then
        tflags="--transform=s,^$base,execution,"
    else
        tflags="-s,^$base,execution, --no-xattrs --no-mac-metadata"
    fi
    # shellcheck disable=SC2086 # tflags is intentionally word-split
    (cd "$parent" && COPYFILE_DISABLE=1 tar -cf - --exclude "$base/build" --exclude "$base/.cache" \
        $tflags "$base") | docker cp - "$CID:/workspaces/"
    rc=0
    docker start -a "$CID" || rc=$?
    if [ $rc -ne 0 ]; then
        rm -rf "$BR/docker-logs"
        docker cp "$CID:/tmp/ci-build" "$BR/docker-logs" >/dev/null 2>&1 &&
            echo "docker: container build root copied to $BR/docker-logs"
    fi
    exit $rc
fi

command -v cmake >/dev/null 2>&1 || die "cmake not found"
command -v ninja >/dev/null 2>&1 || die "ninja not found"
command -v ctest >/dev/null 2>&1 || die "ctest not found"

# ----------------------------------------------------------------- compilers
discover_compilers() {
    local c v best=""
    if [ "$(uname -s)" = "Darwin" ]; then
        for d in /opt/homebrew/bin /usr/local/bin; do
            for c in "$d"/g++-[0-9]*; do
                [ -x "$c" ] || continue
                v="${c##*/g++-}"
                case "$v" in *[!0-9]*) continue ;; esac
                if [ -z "$best" ] || [ "$v" -gt "${best##*/g++-}" ]; then best="$c"; fi
            done
        done
        [ -n "$best" ] && echo "$best"
        for c in /opt/homebrew/opt/llvm/bin/clang++ /usr/local/opt/llvm/bin/clang++ /usr/bin/clang++; do
            if [ -x "$c" ]; then echo "$c"; break; fi
        done
    else
        for c in g++-16 g++; do
            if command -v "$c" >/dev/null 2>&1; then command -v "$c"; break; fi
        done
        for c in clang++-21 clang++; do
            if command -v "$c" >/dev/null 2>&1; then command -v "$c"; break; fi
        done
    fi
}

# A short, stable tag per compiler: gcc16, clang21, appleclang17.
compiler_tag() {
    local cxx="$1" ver id
    ver="$("$cxx" --version 2>/dev/null | head -n 1)"
    if echo "$ver" | grep -q 'Apple clang'; then id=appleclang
    elif echo "$ver" | grep -q 'clang'; then id=clang
    else id=gcc
    fi
    v="$("$cxx" -dumpversion 2>/dev/null || echo 0)"
    echo "$id${v%%.*}"
}

COMPILERS="${CI_COMPILERS:-$(discover_compilers | tr '\n' ' ')}"
[ -n "${COMPILERS// /}" ] || die "no C++ compiler found (set CI_COMPILERS)"
TAGS=""
CXXS=""
for c in $COMPILERS; do
    p="$(command -v "$c" 2>/dev/null)" || die "compiler '$c' not found"
    t="$(compiler_tag "$p")"
    while echo " $TAGS " | grep -q " $t "; do t="${t}x"; done
    TAGS="$TAGS $t"
    CXXS="$CXXS $p"
done

if [ $QUICK -eq 1 ]; then PRESETS="debug"; else PRESETS="debug asan-ubsan"; fi
CCACHE="$(command -v ccache 2>/dev/null || true)"
[ -n "${CCACHE_DISABLE:-}" ] && CCACHE=""

mkdir -p "$BR"
SUMMARY="$BR/summary.txt"
: >"$SUMMARY"
rm -f "$BR"/asan-probe-*.txt
FAILED_CELLS=0
CELL_NO=0
T_START="$(now)"

echo "ci.sh: build root $BR, -j $JOBS, ccache: ${CCACHE:-off}"
set -- $CXXS
i=0
for t in $TAGS; do
    i=$((i + 1))
    eval "cxx=\${$i}"
    echo "  $t = $cxx ($("$cxx" --version | head -n 1))"
done
echo

# ----------------------------------------------------------------- cell plumbing
# begin_cell NAME ; end_cell STATUS PASSED TOTAL LOGDIR [DETAIL]
begin_cell() {
    CELL_NAME="$1"
    CELL_NO=$((CELL_NO + 1))
    CELL_T0="$(now)"
    printf '%-34s ' "$CELL_NAME"
}
end_cell() {
    local status="$1" passed="$2" total="$3" logdir="$4" detail="${5:-}" secs
    secs="$(elapsed "$CELL_T0" "$(now)")"
    printf '%-4s %5s %7ss\n' "$status" "$passed/$total" "$secs"
    printf '%s\t%s\t%s\t%s\t%s\n' "$CELL_NAME" "$status" "$passed/$total" "$secs" "$logdir" >>"$SUMMARY"
    if [ -n "$detail" ]; then echo "$detail" >"$logdir/ci-detail.txt"; fi
    if [ "$status" != "PASS" ] && [ "$status" != "SKIP" ]; then
        FAILED_CELLS=$((FAILED_CELLS + 1))
        [ -n "$detail" ] && echo "$detail" | sed 's/^/    /'
        echo "    logs: $logdir"
        if [ $KEEP_GOING -eq 0 ]; then print_summary; exit 1; fi
    fi
}

print_summary() {
    echo
    echo "Summary ($(elapsed "$T_START" "$(now)")s total)"
    printf '%-34s %-4s %7s %8s\n' "cell" "res" "passed" "time"
    printf '%-34s %-4s %7s %8s\n' "----" "---" "------" "----"
    while IFS="$(printf '\t')" read -r name status counts secs logdir; do
        printf '%-34s %-4s %7s %7ss\n' "$name" "$status" "$counts" "$secs"
    done <"$SUMMARY"
    echo
    if [ $FAILED_CELLS -eq 0 ]; then
        echo "ci.sh: all $CELL_NO cells passed"
    else
        echo "ci.sh: $FAILED_CELLS of $CELL_NO cells FAILED:"
        awk -F'\t' '$2 != "PASS" && $2 != "SKIP" { print "  " $1 "  ->  " $5 "/ci-detail.txt" }' "$SUMMARY"
    fi
}

# configure DIR PRESET CXX [cmake args...] -> 0/1, log DIR/ci-configure.log
# Every cell starts from an empty build dir (ccache keeps that cheap).
configure() {
    local dir="$1" preset="$2" cxx="$3"
    shift 3
    rm -rf "$dir"
    mkdir -p "$dir"
    seed_asan_probe "$dir" "$cxx"
    (cd "$ROOT" && cmake --preset "$preset" -B "$dir" -C "$dir/ci-cache-seed.cmake" -DCMAKE_CXX_COMPILER="$cxx" "$@") \
        >"$dir/ci-configure.log" 2>&1 || return 1
    remember_asan_probe "$dir"
}

# cmake/Sanitizers.cmake probes the ASan runtime once per build dir on macOS +
# Clang (up to 20 s when the runtime hangs). Probe once per compiler per ci run
# and pre-seed the result into the other fresh build dirs.
seed_asan_probe() {
    local dir="$1" cxx="$2" f="$BR/asan-probe-$(echo "$2" | tr -c 'A-Za-z0-9' '_').txt"
    : >"$dir/ci-cache-seed.cmake"
    if [ -f "$f" ]; then cp "$f" "$dir/ci-cache-seed.cmake"; fi
    CI_SEED_FILE="$f"
}
remember_asan_probe() {
    local dir="$1" mode probed
    [ -s "$CI_SEED_FILE" ] && return 0
    mode="$(sed -n 's/^CPPATLAS_ASAN_MODE:INTERNAL=//p' "$dir/CMakeCache.txt")"
    probed="$(sed -n 's/^CPPATLAS_ASAN_PROBED_FOR:INTERNAL=//p' "$dir/CMakeCache.txt")"
    if [ -n "$mode" ] && [ -n "$probed" ]; then
        printf 'set(CPPATLAS_ASAN_MODE "%s" CACHE INTERNAL "")\nset(CPPATLAS_ASAN_PROBED_FOR "%s" CACHE INTERNAL "")\n' \
            "$mode" "$probed" >"$CI_SEED_FILE"
    fi
}

# Parse ctest output into DIR/ci-results.txt: "name<TAB>status" per test.
parse_ctest() {
    sed -nE 's/^ *[0-9]+\/[0-9]+ Test +#[0-9]+: ([^ ]+) \.*[ *]*([A-Za-z][A-Za-z :-]*[A-Za-z]).*/\1	\2/p' "$1"
}

# ----------------------------------------------------------------- leg: matrix cell
matrix_cell() {
    local tag="$1" cxx="$2" preset="$3" subject="$4" dir arg expected
    dir="$BR/$tag/$preset-$subject"
    arg="-DCPPATLAS_SOLUTION=ON"
    expected=$((NSTAGES + 1))
    begin_cell "$tag $preset $subject"
    if ! configure "$dir" "$preset" "$cxx" "$arg"; then
        end_cell FAIL 0 "$expected" "$dir" "configure failed: $dir/ci-configure.log"
        return
    fi
    # -k 0: build every target that can be built, so one broken stage
    # does not hide the results of the others.
    local brc=0
    cmake --build "$dir" -j "$JOBS" -- -k 0 >"$dir/ci-build.log" 2>&1 || brc=$?
    local warnings
    warnings="$(grep -c 'warning:' "$dir/ci-build.log" || true)"
    (cd "$dir" && ctest -j "$JOBS" --output-on-failure --timeout 120) >"$dir/ci-test.log" 2>&1 || true
    parse_ctest "$dir/ci-test.log" >"$dir/ci-results.txt"
    local total passed failing
    total="$(wc -l <"$dir/ci-results.txt" | tr -d ' ')"
    passed="$(awk -F'\t' '$2 == "Passed"' "$dir/ci-results.txt" | wc -l | tr -d ' ')"
    failing="$(awk -F'\t' '$2 != "Passed" { printf "%s%s (%s)", sep, $1, $2; sep = ", " }' "$dir/ci-results.txt")"
    local detail=""
    [ $brc -ne 0 ] && detail="build failed (see $dir/ci-build.log)"
    [ -n "$failing" ] && detail="${detail:+$detail; }failing: $failing"
    [ "$total" -ne "$expected" ] && detail="${detail:+$detail; }expected $expected tests, ctest ran $total"
    [ "$warnings" -gt 0 ] && detail="${detail:+$detail; }$warnings compiler warning(s)"
    if [ $brc -eq 0 ] && [ -z "$failing" ] && [ "$total" -eq "$expected" ] && [ "$warnings" -eq 0 ]; then
        end_cell PASS "$passed" "$total" "$dir"
    else
        end_cell FAIL "$passed" "$expected" "$dir" "$detail"
    fi
}

# ----------------------------------------------------------------- leg: starter
# Splits a ninja -k 0 log into DIR/ci-stage-NN.err, one file per failed stage
# object: the compiler output that ninja prints after "FAILED: <object>" and
# the command line.
split_ninja_log() {
    local log="$1" dir="$2"
    rm -f "$dir"/ci-stage-*.err
    awk -v dir="$dir" '
        /^FAILED: / {
            cur = ""
            if (match($0, /stage_[0-9][0-9]\.cpp\.o/)) cur = substr($0, RSTART + 6, 2)
            else cur = "other"
            out = dir "/ci-stage-" cur ".err"; printf "" > out
            skipcmd = 1; next
        }
        /^\[[0-9]+\/[0-9]+\] / || /^ninja: / { cur = ""; next }
        skipcmd == 1 { skipcmd = 0; next }
        cur != "" { print >> out }
    ' "$log"
}

starter_cell() {
    local tag="$1" cxx="$2" dir="$BR/$tag/debug-starter"
    begin_cell "$tag debug starter"
    if ! configure "$dir" debug "$cxx" -DCPPATLAS_SOLUTION=OFF; then
        end_cell FAIL 0 $((NSTAGES + 1)) "$dir" "configure failed: $dir/ci-configure.log"
        return
    fi
    cmake --build "$dir" -j "$JOBS" -- -k 0 >"$dir/ci-build.log" 2>&1 || true
    split_ninja_log "$dir/ci-build.log" "$dir"
    (cd "$dir" && ctest -j "$JOBS" --output-on-failure --timeout 120) >"$dir/ci-test.log" 2>&1 || true
    parse_ctest "$dir/ci-test.log" >"$dir/ci-results.txt"

    local ok=0 problems="" nn n st errs bad total_err=0
    status_of() { awk -F'\t' -v t="$1" '$1 == t { print $2 }' "$dir/ci-results.txt"; }

    # harness selftest must pass even with the starter.
    st="$(status_of harness-selftest)"
    if [ "$st" = "Passed" ]; then ok=$((ok + 1)); else problems="$problems
harness-selftest: expected Passed, got '${st:-missing}'"; fi

    for nn in $STAGES; do
        n="${nn#0}"
        # Must fail to compile with ONLY preflight static_asserts. Stage N also
        # checks what stages 1..N-1 introduced, each labelled with its own stage.
        if [ ! -f "$dir/ci-stage-$nn.err" ]; then
            problems="$problems
stage $n: expected a compile failure with the starter, but it compiled"
            continue
        fi
        errs="$(grep -c 'error:' "$dir/ci-stage-$nn.err" || true)"
        total_err=$((total_err + errs))
        bad="$(grep 'error:' "$dir/ci-stage-$nn.err" |
            grep -vE "static assert(ion)? failed.*: stage [1-$n] \(" || true)"
        if [ "$errs" -eq 0 ]; then
            problems="$problems
stage $n: compile failed without any 'error:' line ($dir/ci-stage-$nn.err)"
        elif [ -n "$bad" ]; then
            problems="$problems
stage $n: non-preflight compiler errors ($dir/ci-stage-$nn.err):
$(echo "$bad" | head -5 | cut -c1-200 | sed 's/^/  /')"
        elif grep -q 'warning:' "$dir/ci-stage-$nn.err"; then
            problems="$problems
stage $n: compiler warnings next to the preflight errors ($dir/ci-stage-$nn.err)"
        else
            ok=$((ok + 1))
        fi
    done
    # Nothing else may have failed or produced errors (e.g. doctest main, selftest).
    if [ -f "$dir/ci-stage-other.err" ]; then
        problems="$problems
a non-stage target failed to build ($dir/ci-stage-other.err)"
    fi
    local all_err
    all_err="$(grep -c 'error:' "$dir/ci-build.log" || true)"
    if [ "$all_err" -ne "$total_err" ]; then
        problems="$problems
$all_err 'error:' lines in the build log, but only $total_err belong to stages 1-$NSTAGES"
    fi
    if [ -z "$problems" ] && [ $ok -eq $((NSTAGES + 1)) ]; then
        end_cell PASS "$ok" $((NSTAGES + 1)) "$dir"
    else
        end_cell FAIL "$ok" $((NSTAGES + 1)) "$dir" "$(echo "$problems" | sed '/^$/d')"
    fi
}

# ----------------------------------------------------------------- leg: mutants
# One cell per compiler; every mutant is a configure + build + ctest of the
# stages up to its target, against a mutated copy of solution/include.
mutants_cell() {
    local tag="$1" cxx="$2" dir="$BR/$tag/debug-mutants"
    local list="$ROOT/solution/mutants.txt"
    begin_cell "$tag debug mutants"
    rm -rf "$dir"
    mkdir -p "$dir"
    [ -f "$list" ] || { end_cell FAIL 0 0 "$dir" "$list not found"; return; }
    local ok=0 total=0 problems="" name stage file expr nn mdir
    local tabc
    tabc="$(printf '\t')"
    while IFS="$tabc" read -r name stage file expr; do
        case "$name" in '' | '#'* | race_*) continue ;; esac
        if [ -n "${CI_MUTANTS:-}" ]; then
            case ",$CI_MUTANTS," in *",$name,"*) ;; *) continue ;; esac
        fi
        total=$((total + 1))
        mdir="$dir/$name"
        mkdir -p "$mdir/src"
        cp -R "$ROOT/solution/include/my" "$mdir/src/"
        if ! perl -0pi -e "$expr" "$mdir/src/my/$file" 2>"$mdir/ci-perl.log" ||
            cmp -s "$ROOT/solution/include/my/$file" "$mdir/src/my/$file"; then
            problems="$problems
$name: the substitution did not change $file (solution/mutants.txt is stale?)"
            continue
        fi
        nn="0$stage"
        if ! configure "$mdir/build" debug "$cxx" -DCPPATLAS_SOLUTION=ON \
            "-DCPPATLAS_SOLUTION_DIR=$mdir/src"; then
            problems="$problems
$name: configure failed ($mdir/build/ci-configure.log)"
            continue
        fi
        local targets="" n=1
        while [ $n -le "$stage" ]; do targets="$targets stage_0$n"; n=$((n + 1)); done
        # shellcheck disable=SC2086
        cmake --build "$mdir/build" -j "$JOBS" --target $targets -- -k 0 >"$mdir/build/ci-build.log" 2>&1 || true
        (cd "$mdir/build" && ctest -j "$JOBS" --timeout 60 -R "^stage-0[1-$stage]\$") \
            >"$mdir/build/ci-test.log" 2>&1 || true
        parse_ctest "$mdir/build/ci-test.log" >"$mdir/build/ci-results.txt"
        local bad="" st
        n=1
        while [ $n -lt "$stage" ]; do
            st="$(awk -F'\t' -v t="stage-0$n" '$1 == t { print $2 }' "$mdir/build/ci-results.txt")"
            [ "$st" = "Passed" ] || bad="${bad:+$bad, }stage $n ${st:-did not build}"
            n=$((n + 1))
        done
        st="$(awk -F'\t' -v t="stage-$nn" '$1 == t { print $2 }' "$mdir/build/ci-results.txt")"
        local how
        case "$st" in
        Passed) bad="${bad:+$bad, }target stage $stage PASSED (the tests do not catch this bug)" ;;
        "") how="does not compile" ;;
        *) how="$st" ;;
        esac
        if [ -z "$bad" ]; then
            ok=$((ok + 1))
            echo "$name: stage $stage fails ($how)" >>"$dir/ci-mutants.txt"
        else
            problems="$problems
$name (target stage $stage): $bad ($mdir/build)"
        fi
    done <"$list"
    if [ -z "$problems" ] && [ $total -gt 0 ]; then
        end_cell PASS "$ok" "$total" "$dir"
    else
        end_cell FAIL "$ok" "$total" "$dir" "$(echo "$problems" | sed '/^$/d')"
    fi
}

# ----------------------------------------------------------------- leg: stress
# The threaded stages, many times: a race that bites one run in twenty fails here.
stress_cell() {
    local tag="$1" cxx="$2" preset="$3" dir
    dir="$BR/$tag/$preset-stress"
    begin_cell "$tag $preset stress (4, 7, 8) x$STRESS_RUNS"
    local nstress=0 targets="" nn
    for nn in $STRESS_STAGES; do nstress=$((nstress + 1)); targets="$targets stage_$nn"; done
    if ! configure "$dir" "$preset" "$cxx" -DCPPATLAS_SOLUTION=ON; then
        end_cell FAIL 0 $((nstress * STRESS_RUNS)) "$dir" "configure failed: $dir/ci-configure.log"
        return
    fi
    # shellcheck disable=SC2086
    if ! cmake --build "$dir" -j "$JOBS" --target $targets >"$dir/ci-build.log" 2>&1; then
        end_cell FAIL 0 $((nstress * STRESS_RUNS)) "$dir" "build failed: $dir/ci-build.log"
        return
    fi
    local ok=0 i rc problems=""
    # shellcheck disable=SC2046
    for nn in $STRESS_STAGES; do
        i=1
        while [ $i -le "$STRESS_RUNS" ]; do
            rc=0
            (export $(grep -v '^$' "$dir/cppatlas-test-env.txt" | tr '\n' ' ') &&
                "$dir/stage_$nn") >"$dir/ci-stage-$nn-run-$i.log" 2>&1 || rc=$?
            if [ $rc -eq 0 ] && ! grep -qE 'Sanitizer|runtime error:' "$dir/ci-stage-$nn-run-$i.log"; then
                ok=$((ok + 1))
                rm -f "$dir/ci-stage-$nn-run-$i.log"
            else
                problems="$problems
stage $nn run $i: exit $rc ($dir/ci-stage-$nn-run-$i.log)"
            fi
            i=$((i + 1))
        done
    done
    if [ -z "$problems" ]; then
        end_cell PASS "$ok" $((nstress * STRESS_RUNS)) "$dir"
    else
        end_cell FAIL "$ok" $((nstress * STRESS_RUNS)) "$dir" "$(echo "$problems" | sed '/^$/d' | head -n 10)"
    fi
}

# ----------------------------------------------------------------- leg: tsan
# tsan_works CXX DIR -> 0 if CXX can build and run a threaded -fsanitize=thread program.
tsan_works() {
    local cxx="$1" dir="$2" sysroot=""
    if [ "$(uname -s)" = "Darwin" ] && [ -z "${SDKROOT:-}" ]; then
        sysroot="$(xcrun --show-sdk-path 2>/dev/null || true)"
    fi
    printf '#include <thread>\nint x;\nint main() { std::thread t([] { x = 1; }); t.join(); return x - 1; }\n' \
        >"$dir/tsan-probe.cpp"
    "$cxx" -std=c++23 -fsanitize=thread -g ${sysroot:+-isysroot "$sysroot"} "$dir/tsan-probe.cpp" \
        -o "$dir/tsan-probe" >"$dir/tsan-probe.log" 2>&1 || return 1
    # (in a subshell whose stderr is discarded, so a crash notice from the
    # shell does not land in the CI output)
    ("$dir/tsan-probe" >>"$dir/tsan-probe.log" 2>&1) 2>/dev/null
}

tsan_cell() {
    local tag="$1" cxx="$2" dir="$BR/$tag/tsan"
    local list="$ROOT/solution/mutants.txt"
    begin_cell "$tag tsan (solution + race_*)"
    rm -rf "$dir"
    mkdir -p "$dir"
    if ! tsan_works "$cxx" "$dir"; then
        end_cell SKIP 0 0 "$dir" "this compiler cannot build or run -fsanitize=thread programs ($dir/tsan-probe.log)"
        return
    fi
    local ok=0 total=$((NSTAGES + 1)) problems=""
    # 1. the solution: every stage passes under TSan.
    if ! configure "$dir/solution" tsan "$cxx" -DCPPATLAS_SOLUTION=ON; then
        end_cell FAIL 0 "$total" "$dir" "configure failed: $dir/solution/ci-configure.log"
        return
    fi
    cmake --build "$dir/solution" -j "$JOBS" -- -k 0 >"$dir/solution/ci-build.log" 2>&1 || true
    (cd "$dir/solution" && ctest -j "$JOBS" --output-on-failure --timeout 300) >"$dir/solution/ci-test.log" 2>&1 || true
    parse_ctest "$dir/solution/ci-test.log" >"$dir/solution/ci-results.txt"
    ok="$(awk -F'\t' '$2 == "Passed"' "$dir/solution/ci-results.txt" | wc -l | tr -d ' ')"
    local failing
    failing="$(awk -F'\t' '$2 != "Passed" { printf "%s%s (%s)", sep, $1, $2; sep = ", " }' "$dir/solution/ci-results.txt")"
    [ -n "$failing" ] && problems="$problems
solution under TSan: failing: $failing ($dir/solution/ci-test.log)"
    [ "$ok" -ne "$total" ] && [ -z "$failing" ] && problems="$problems
solution under TSan: expected $total tests, ctest ran $ok ($dir/solution/ci-build.log)"

    # 2. every race_* mutant: TSan reports a race in its target stage.
    local name stage file expr mdir tabc rc
    tabc="$(printf '\t')"
    while IFS="$tabc" read -r name stage file expr; do
        case "$name" in race_*) ;; *) continue ;; esac
        if [ -n "${CI_MUTANTS:-}" ]; then
            case ",$CI_MUTANTS," in *",$name,"*) ;; *) continue ;; esac
        fi
        total=$((total + 1))
        mdir="$dir/$name"
        mkdir -p "$mdir/src"
        cp -R "$ROOT/solution/include/my" "$mdir/src/"
        if ! perl -0pi -e "$expr" "$mdir/src/my/$file" 2>"$mdir/ci-perl.log" ||
            cmp -s "$ROOT/solution/include/my/$file" "$mdir/src/my/$file"; then
            problems="$problems
$name: the substitution did not change $file (solution/mutants.txt is stale?)"
            continue
        fi
        if ! configure "$mdir/build" tsan "$cxx" -DCPPATLAS_SOLUTION=ON "-DCPPATLAS_SOLUTION_DIR=$mdir/src"; then
            problems="$problems
$name: configure failed ($mdir/build/ci-configure.log)"
            continue
        fi
        if ! cmake --build "$mdir/build" -j "$JOBS" --target "stage_0$stage" >"$mdir/build/ci-build.log" 2>&1; then
            problems="$problems
$name: stage $stage does not build ($mdir/build/ci-build.log)"
            continue
        fi
        rc=0
        (TSAN_OPTIONS="halt_on_error=1:second_deadlock_stack=1" "$mdir/build/stage_0$stage" \
            >"$mdir/build/ci-run.log" 2>&1) 2>/dev/null || rc=$?
        if [ $rc -ne 0 ] && grep -q 'ThreadSanitizer' "$mdir/build/ci-run.log"; then
            ok=$((ok + 1))
        else
            problems="$problems
$name: TSan did not report a race in stage $stage (exit $rc, $mdir/build/ci-run.log)"
        fi
    done <"$list"
    if [ -z "$problems" ]; then
        end_cell PASS "$ok" "$total" "$dir"
    else
        end_cell FAIL "$ok" "$total" "$dir" "$(echo "$problems" | sed '/^$/d')"
    fi
}

# ----------------------------------------------------------------- leg: smoke
smoke_cell() {
    local tag="$1" cxx="$2" dir="$BR/$tag/smoke" rc out problems="" ok=0
    begin_cell "$tag debug smoke (./cppatlas)"
    rm -rf "$dir"
    mkdir -p "$dir"

    # 1. solution: all 9 stages pass, exit 0.
    rc=0
    out="$dir/ci-solution.log"
    CXX="$cxx" NO_COLOR=1 CPPATLAS_BUILD_DIR="$dir/solution" CPPATLAS_CMAKE_ARGS="-DCPPATLAS_SOLUTION=ON" \
        "$ROOT/cppatlas" test 9 >"$out" 2>&1 </dev/null || rc=$?
    local passes
    passes="$(grep -cE '^stage [1-9] ✓' "$out" || true)"
    if [ $rc -eq 0 ] && [ "$passes" -eq $NSTAGES ] && grep -q "All $NSTAGES stages pass" "$out"; then
        ok=$((ok + 1))
    else
        problems="$problems
solution: exit $rc, $passes/$NSTAGES stages passed ($out)"
    fi

    # 2. starter: exit non-zero and name stage 1 as the failing stage.
    rc=0
    out="$dir/ci-starter.log"
    CXX="$cxx" NO_COLOR=1 CPPATLAS_BUILD_DIR="$dir/starter" CPPATLAS_CMAKE_ARGS="" \
        "$ROOT/cppatlas" test >"$out" 2>&1 </dev/null || rc=$?
    if [ $rc -ne 0 ] && grep -qE '^stage 1 ✗' "$out" && ! grep -qE '^stage [2-9] ' "$out" &&
        grep -q 'next: read https://cppatlas.com/build/execution/just-and-receivers' "$out" &&
        ! grep -qE 'crashed|did not finish' "$out"; then
        ok=$((ok + 1))
    else
        problems="$problems
starter: exit $rc, expected non-zero with 'stage 1 ✗' and nothing after it ($out)"
    fi

    # 3. starter, --only 3: "does not compile" + the preflight bullet list, and
    #    no raw compiler errors ("fix these first").
    rc=0
    out="$dir/ci-starter-only3.log"
    CXX="$cxx" NO_COLOR=1 CPPATLAS_BUILD_DIR="$dir/starter" CPPATLAS_CMAKE_ARGS="" \
        "$ROOT/cppatlas" test --only 3 >"$out" 2>&1 </dev/null || rc=$?
    if [ $rc -ne 0 ] && grep -qE '^stage 3 ✗ pipes-and-signatures \(does not compile\)' "$out" &&
        grep -q 'Your senders and receivers are missing something this stage needs' "$out" &&
        grep -qE '^    - stage 3 \(pipes-and-signatures\): the concept my::execution::sender<S>' "$out" &&
        ! grep -q 'fix these first' "$out" && ! grep -q 'error:' "$out"; then
        ok=$((ok + 1))
    else
        problems="$problems
starter --only 3: exit $rc, expected only the preflight bullet list ($out)"
    fi

    if [ -z "$problems" ]; then
        end_cell PASS "$ok" 3 "$dir"
    else
        end_cell FAIL "$ok" 3 "$dir" "$(echo "$problems" | sed '/^$/d')"
    fi
}

# ----------------------------------------------------------------- run
i=0
for tag in $TAGS; do
    i=$((i + 1))
    eval "cxx=\${$i}"
    for preset in $PRESETS; do
        if want solution; then matrix_cell "$tag" "$cxx" "$preset" solution; fi
    done
    if want starter; then starter_cell "$tag" "$cxx"; fi
    if want mutants; then mutants_cell "$tag" "$cxx"; fi
    if want stress; then
        if [ $QUICK -eq 1 ]; then stress_cell "$tag" "$cxx" debug; else stress_cell "$tag" "$cxx" asan-ubsan; fi
    fi
    if want tsan; then tsan_cell "$tag" "$cxx"; fi
    if want smoke; then smoke_cell "$tag" "$cxx"; fi
done

[ $CELL_NO -gt 0 ] || die "nothing to run"
print_summary
[ $FAILED_CELLS -eq 0 ]
