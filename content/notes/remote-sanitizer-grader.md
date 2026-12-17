---
title: "Inside the remote sanitizer grader"
date: "2026-12-14"
summary: "How C++ Atlas compiles and grades untrusted learner C++23 submissions with GCC 16.2, Clang 21, ASan, and UBSan using a stateless Go API, Firecracker microVMs, and zero database."
tags:
  - runner
  - sandboxing
  - infrastructure
---

Asking a learner to install GCC 16.2, Clang 21, CMake, Ninja, and working AddressSanitizer and UndefinedBehaviorSanitizer runtimes before writing stage 1 of a container is a great way to lose half of them to toolchain setup. At the same time, grading arbitrary C++ templates on a server means compiling and executing untrusted code—including fork bombs, template recursion bombs, and disk-filling static initializers.

The `runner/` service behind [Build your own `std::vector`](/build/vector) and [Build your own chess engine](/build/chess) solves this with a small Go API (`cmd/api`) and throwaway sandboxes running on Fly.io at `run.cppatlas.com`.

## Two entry points, one queue

Every submission enters through the same Go process, whether it comes from the CLI or a push to GitHub:

- **`./cppatlas submit`** (from the challenge template repository) needs only `curl` and `python3` or `jq`. It `POST`s the allowlisted headers—such as `include/my/vector.hpp`—to `POST /runs` and long-polls `GET /runs/{id}?wait=N` (up to 25 seconds per poll). Passing `--compiler clang` switches from GCC 16.2 to Clang 21; passing `--sanitize` builds with AddressSanitizer and UndefinedBehaviorSanitizer.
- **The GitHub App** listens on `POST /github/webhook`, verifies `X-Hub-Signature-256` HMAC-SHA256 in constant time over the raw body, fetches only `.cppatlas.json` and the challenge's allowlisted files at the pushed commit SHA (never the repo's `tests/`), enqueues the run, and reports a check run back to GitHub.

Request bodies are capped at 512 KB, files are checked against a per-challenge allowlist and size cap, and client rate limits group IPv6 addresses by `/64` so a single prefix cannot rotate addresses past the limit.

## Fail-fast stage progression

By default, `stage: N` grades stages `1..N` in order and stops at the first failure, returning structured JSON with per-stage statuses (`passed`, `failed`, `compile_error`, `timeout`, `crashed`, `skipped`) and compiler diagnostics. When stages `1..N` all pass, `./cppatlas submit` advances `.cppatlas.json` to the next stage. Earlier stages re-run every time, so breaking an invariant from stage 2 while implementing stage 6 fails immediately at stage 2 rather than letting regressions accumulate silently. You can also pass `--only N` to grade a single stage without advancing.

A stage passes only if four conditions all hold: the test binary exits normally with code `0`, no sanitizer report appears in its output, the doctest XML report parses completely, and every test case inside it passed. Compiler diagnostics are filtered before returning to the caller so accidental `#include` probes outside the submission, challenge tree, and toolchain are replaced rather than leaking host files.

## Isolation inside `cppatlas-grader`

In production (`BACKEND=fly`), the API process (`cppatlas-runner`) spawns one ephemeral Firecracker microVM per run inside a *separate* Fly app, `cppatlas-grader`. Keeping the grader in its own app is deliberate: Fly injects app secrets into every machine in an app, so `cppatlas-grader` holds zero secrets, zero public IPs, and no deployed services.

The submission itself is never placed into the machine's environment config. Each run machine boots with only `CPPATLAS_API_URL` and a 32-byte random `CPPATLAS_TOKEN` (stored in API memory as a SHA-256 hash and bound to the machine's private 6PN IP). At startup, the grader supervisor re-executes itself over an inherited pipe to wipe the token from `/proc/1/environ` so it lives only in the supervisor's heap, fetches the job once over Fly's private 6PN network (`fly-local-6pn:8081`), runs the build and tests, posts the result once, and is destroyed.

Inside the VM, `__sandbox-init` and `__sandbox-exec` run every compiler invocation and test binary as uid `10001` inside fresh `pid`, `mount`, `net`, `ipc`, and `uts` namespaces:

- **No network egress from learner code.** Each command sits in an empty network namespace with only `lo`, paired with a seccomp filter that returns `EAFNOSUPPORT` for any socket family other than `AF_UNIX` (blocking `AF_INET`, `AF_INET6`, `AF_VSOCK`, and netlink).
- **Hard resource ceilings.** Cgroup v2 `pids.max` is `128`, `memory.max` is `2048 MB` with swap `0`, `RLIMIT_FSIZE` is `64 MB`, builds get `60 s`, each test stage gets `20 s`, output is killed after `16 MiB`, and the outer `RUN_TIMEOUT` is `120 s`.
- **No reference solutions in the image.** Three separate checks—rsync exclusion in `scripts/build-grader.sh`, a Dockerfile build guard, and a `cppatlas-grader prebuild` check—ensure `solution/` never enters the grader image.

Local development and self-hosting use `BACKEND=docker`, which runs the exact same grader image with `--network none --read-only --cap-drop ALL --user 10001:10001`.

## Fifteen-minute TTL and zero database

There is no Postgres, no Redis, and no S3 bucket. All queued runs, active tokens, rate-limit buckets, and finished results live in the single API process's memory. Submitted file contents are dropped from the job as soon as the run finishes, and finished results expire after `RESULT_TTL` (`15m`), bounded further by `MAX_STORED_RUNS` (`500`) and `MAX_STORED_BYTES` (`64 MiB`).

Running single-instance in memory keeps the operational surface tiny and makes the privacy promise literal—as documented on [About C++ Atlas](/about), there is simply nowhere persistent for learner submissions to linger.
