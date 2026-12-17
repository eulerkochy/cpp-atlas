---
title: "Inside the remote sanitizer grader"
date: "2026-12-14"
summary: "How C++ Atlas compiles and grades untrusted learner C++23 submissions with GCC 16.2, Clang 21, ASan, and UBSan using a stateless Go API, Firecracker microVMs, and zero database."
tags:
  - runner
  - sandboxing
  - infrastructure
---

Asking a learner to install GCC 16.2, Clang 21, CMake, Ninja, and working AddressSanitizer and UndefinedBehaviorSanitizer runtimes before writing stage 1 of a container is a great way to lose half of them to toolchain setup. At the same time, grading arbitrary C++ templates on a server means compiling and executing untrusted code—including fork bombs, template recursion bombs, `AF_VSOCK` escape probes, and disk-filling static initializers.

The `runner/` service behind [Build your own `std::vector`](/build/vector), [Build your own chess engine](/build/chess), and the rest of the [build challenges](/build) solves this with a single-instance Go API (`cmd/api`) and throwaway Firecracker microVMs running on Fly.io at `run.cppatlas.com`.

## System architecture & trust boundaries

The design splits cleanly across two separate Fly apps connected by a dedicated private 6PN network (`cppatlas`):

1. **`cppatlas-runner` (the control plane):** One always-on `shared-cpu-1x` VM (`512 MB`, `auto_stop_machines = "off"`) in Singapore (`sin`). It holds all secrets (`FLY_API_TOKEN`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`) and keeps the entire queue, token table, and result cache in RAM.
2. **`cppatlas-grader` (the untrusted execution plane):** A separate Fly app with **zero secrets**, **zero public IPs**, and **no deployed services**. Fly injects an app's secrets into every machine in that app, so keeping `cppatlas-grader` isolated guarantees learner code never shares an app boundary with credentials.

::diagram remote-grader-architecture

Both production (`BACKEND=fly`) and local development (`BACKEND=docker`) speak the same `protocol.Job -> protocol.Result` contract in `internal/backend`: locally, `docker run` writes the job JSON to stdin and reads the result from stdout; in production, the API boots an ephemeral 4-vCPU, 4 GB Firecracker machine via the Machines API and lets it pull its job once over private 6PN.

## Two entry points, one fair-share queue

Every submission enters the same Go queue (`internal/runs`), whether it comes from a terminal or a commit push:

- **`./cppatlas submit`** (from a challenge template repo) needs only `curl` and `python3` or `jq`. It `POST`s the allowlisted files to `POST /runs` and long-polls `GET /runs/{id}?wait=25`. Passing `--compiler clang` switches from GCC 16.2 to Clang 21; passing `--sanitize` enables ASan + UBSan.
- **The GitHub App** listens on `POST /github/webhook`, verifies `X-Hub-Signature-256` HMAC-SHA256 in constant time over the raw body (capped at `1 MiB`), deduplicates deliveries (4,096-entry LRU) and commits (`repoID@sha`), mints a single-repository installation token scoped strictly to `checks:write`, `contents:read`, and `metadata:read`, fetches only `.cppatlas.json` and the challenge's allowlisted learner files at the pushed SHA (never the repo's `tests/`), and posts a clean Check Run back to GitHub. Any untrusted text rendered into Check Runs is sanitized against ANSI escapes, bidi overrides, and `@mention` injection inside closed code fences.

To keep one source from starving the other, the bounded queue (`QUEUE_SIZE=20`) enforces fair shares (`QUEUE_MAX_WEB=15`, `QUEUE_MAX_GITHUB=10`) with `MAX_CONCURRENT_RUNS=4`, `MAX_RUNS_PER_CLIENT=2`, and a `GLOBAL_RUNS_PER_10MIN=120` ceiling (`burst=40`). Long-poll waiters are capped at `4` per client and `64` overall—past the cap, `GET /runs/{id}` returns immediately with `X-Long-Poll: degraded` so callers poll again without tying up sockets. Client keys bucket IPv6 addresses by `/64` so rotating addresses within a prefix cannot bypass rate limits.

## Dual listeners and the fetch-once rendezvous

The Go API exposes two deliberately asymmetric network listeners:

- **Public listener (`0.0.0.0:8080`, IPv4 only):** Reached solely through Fly's proxy, which supplies `Fly-Client-IP`. Binding IPv4-only (`0.0.0.0:8080`) rather than wildcard `:8080` is intentional: wildcard also binds on IPv6 6PN, which would let a compromised grader VM connect directly to port `8080` and spoof `Fly-Client-IP`.
- **Private 6PN listener (`fly-local-6pn:8081`):** Never published in `fly.toml`, refuses requests carrying any `Fly-*` proxy header or non-private source address, and serves `/internal/job` and `/internal/result`.

Submissions are never passed in the VM's environment config. Each run machine boots with only `CPPATLAS_API_URL` and a 32-byte random `CPPATLAS_TOKEN` (stored in API memory as a SHA-256 hash and peer-bound to that machine's `private_ip` from the create-machine response). At startup, `cmd/grader` re-executes itself over an inherited pipe so `CPPATLAS_TOKEN` is wiped from `/proc/1/environ` and lives solely in the supervisor's heap, fetches the job once, grades it, posts the result once, and is destroyed (`auto_destroy`).

## Inside the microVM: five layers of isolation

Before any compiler invocation or stage binary runs, `cmd/grader` sets up five nested isolation boundaries:

::diagram remote-grader-sandbox

1. **Supervisor hardening:** `cmd/grader` locks its own `oom_score_adj` to `-1000` (children get `+1000`), pre-warms its OS threads (`PrewarmThreads`) so a fork bomb cannot starve cleanup, and drops capabilities via uid `10001`.
2. **Namespaces & cgroup v2 (`__sandbox-init`):** Every command enters fresh `pid`, `mount`, `net`, `ipc`, and `uts` namespaces inside a dedicated cgroup v2 leaf (`CLONE_INTO_CGROUP`, `pids.max=128`, `memory.max=2048 MB`, swap `0`). On timeout or flood, killing the namespace init and writing `cgroup.kill` wipes the entire tree.
3. **Masked filesystem:** Root is mounted read-only (`nosuid`, `nodev`). `/proc` mounts `hidepid=invisible` with `kcore`, `kallsyms`, and `keys` masked; `/.fly`, `/run`, `/sys/fs/cgroup`, and `/sys/firmware` are covered with empty read-only tmpfs. Each command gets a fresh `256 MB` `/tmp` and `64 MB` `/dev/shm`, while `/work` (`1 GB` tmpfs) is cleaned between stages. Once compilation finishes, the build tree is handed back to `root` so stage 1 cannot tamper with stage 2's executable.
4. **Seccomp BPF & FD hygiene (`__sandbox-exec`):** `close_range(CLOSE_RANGE_CLOEXEC)` ensures learner code inherits only file descriptors `0–2`. The seccomp filter rejects `clone(CLONE_NEW*)`, `unshare`, `io_uring_*`, `bpf`, and any socket family except `AF_UNIX`—explicitly blocking `AF_VSOCK` with `EAFNOSUPPORT` because vsock is not namespaced and reaches Firecracker's host side. Two syscalls stay allowed by necessity: `ptrace` (LeakSanitizer pauses its own uid-`10001` threads with it) and `personality(ADDR_NO_RANDOMIZE)` (used by sanitizer runtimes when ASLR collides with shadow memory).
5. **Hard command bounds:** `60 s` build cap, `20 s` per stage binary, `64 MB` `RLIMIT_FSIZE`, and `16 MiB` output flood kill (`64 KiB` trace kept).

## Fail-fast grading & supply-chain hygiene

By default, `stage: N` grades stages `1..N` in order and stops at the first failure (`--only N` checks one stage without advancing `.cppatlas.json`). A stage counts as `passed` only when four conditions hold simultaneously: normal exit `0`, zero sanitizer reports in output, a complete valid doctest XML report, and every test case passing. The API independently recomputes overall `passed` from stage statuses rather than trusting a summary flag, and compiler diagnostics are scrubbed so `#include` probes outside the submission, challenge tree, and toolchain (such as `#include "/etc/passwd"`) never leak host contents.

Inside `grader/Dockerfile`, base images (`gcc:16.2`, `ubuntu:26.04`, `golang:1.27`) are pinned by multi-arch SHA-256 index digests, all 11 setuid/setgid binaries (`su`, `mount`, `passwd`, etc.) are stripped with build-time assertions, doctest objects and a read-only `ccache` are prebuilt into the image, `cmd/grader` compiles statically with `CGO_ENABLED=0` and the Go standard library only, and three separate checks (`scripts/build-grader.sh`, a Dockerfile guard, and `cppatlas-grader prebuild`) verify `solution/` never enters the image.

## Operational limits & zero-database privacy

| Control | Default | Purpose |
| --- | --- | --- |
| `MAX_CONCURRENT_RUNS` | `4` | Caps active Firecracker VMs and worst-case Fly spend |
| `QUEUE_SIZE` | `20` | Bounded queue (`15` web share, `10` GitHub share) |
| `RUN_TIMEOUT` | `120s` | Outer run wall clock; a janitor reaps VMs > 5 min |
| `memory.max` / `pids.max` | `2048 MB` / `128` | Kills OOM and fork bombs per command |
| `RESULT_TTL` | `15m` | In-memory retention cap (`500` runs / `64 MiB`) |

At 100% continuous saturation (4 `shared-cpu-4x` 4 GB machines at ~$0.0000103/s), worst-case compute spend is roughly **$0.15/hour (~$3.60/day)**—bounded hard by `MAX_CONCURRENT_RUNS` and `GLOBAL_RUNS_PER_10MIN`.

There is no Postgres, no Redis, and no S3 bucket. Submitted file contents are dropped from memory as soon as a run finishes, finished metadata expires in `15m`, and a restart simply clears active runs cleanly—making the privacy promise on [About C++ Atlas](/about) structural rather than policy.
