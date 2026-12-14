#!/usr/bin/env python3
"""Fire N concurrent vector submissions at a runner API and report outcomes. Not run in CI.

Defaults to a local runner (http://localhost:8080). Point it at production only
deliberately: --api https://run.cppatlas.com. Every submission from one machine
shares one client key, so against production the per-client limits
(MAX_RUNS_PER_CLIENT, rate limits) cap what one machine can send; raise them
for the test or expect mostly `too_many_runs` / `rate_limited`.

  python3 scripts/loadtest.py -n 50 --solution     # 50 runs of the reference solution
  python3 scripts/loadtest.py -n 100 --stage 1     # 100 runs of the untouched template

Prints a histogram of HTTP status / error code at submit time, how many runs
finished, and p50/p95/max time from submit to finished.
"""

import argparse
import collections
import concurrent.futures
import json
import pathlib
import statistics
import time
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2] / "challenges" / "vector"


def request(method, url, body=None, timeout=60):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    if data is not None:
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            return res.status, json.loads(res.read() or b"{}")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b"{}")
        except ValueError:
            return e.code, {}


def one(api, payload, deadline):
    start = time.monotonic()
    status, body = request("POST", f"{api}/runs", payload)
    if status != 202:
        code = (body.get("error") or {}).get("code", "")
        return f"{status} {code}".strip(), None
    run_id = body["id"]
    while time.monotonic() - start < deadline:
        status, snap = request("GET", f"{api}/runs/{run_id}?wait=25", timeout=40)
        if status == 200 and snap.get("status") in ("completed", "error"):
            return f"202 -> {snap.get('status')}", time.monotonic() - start
    return "202 -> timed out", None


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--api", default="http://localhost:8080")
    ap.add_argument("-n", type=int, default=50, help="number of submissions")
    ap.add_argument("--stage", type=int, default=8)
    ap.add_argument("--solution", action="store_true", help="submit the reference solution")
    ap.add_argument("--deadline", type=float, default=600, help="seconds to wait per run")
    args = ap.parse_args()

    src_dir = ROOT / "solution" if args.solution else ROOT
    src = (src_dir / "include" / "my" / "vector.hpp").read_text()
    payload = {"challenge": "vector", "stage": args.stage,
               "files": {"include/my/vector.hpp": src}}

    t0 = time.monotonic()
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.n) as pool:
        results = list(pool.map(lambda _: one(args.api, payload, args.deadline), range(args.n)))

    outcomes = collections.Counter(r[0] for r in results)
    times = sorted(r[1] for r in results if r[1] is not None)
    print(f"{args.n} submissions to {args.api} in {time.monotonic() - t0:.0f}s")
    for outcome, count in outcomes.most_common():
        print(f"  {count:4d}  {outcome}")
    if times:
        p95 = times[min(len(times) - 1, int(len(times) * 0.95))]
        print(f"submit->finished: p50 {statistics.median(times):.1f}s  p95 {p95:.1f}s  max {times[-1]:.1f}s")


if __name__ == "__main__":
    main()
