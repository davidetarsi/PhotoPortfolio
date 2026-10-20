# Seal inventory test stability — Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development / executing-plans. One Luna6 implements and executes checks; Codex reviews. No nested/reviewer agents.

**Goal:** Make the real10001-entry sealing-boundary test reliable in the default full suite without relaxing production safeguards or hiding failure.

**Architecture:** Diagnose fixture creation, production inventory scan and teardown separately. Prefer a small test-only fixture change: bounded batches of real file writes, all outstanding writes settled before cleanup. Keep `sealResults()` and default Vitest execution policy unchanged. Do not build a new testing framework.

**Tech Stack:** Existing Node, Vitest4, real temporary filesystem, existing npm scripts. No dependency changes.

**Spec:** [Prior review and failure](../../qa/2026-10-20-qa-preview-remediation-review.md), section final validation. Default full run failed at `seal-results.test.js:74` after5000ms plus cleanupENOTEMPTY; isolated15tests passed. Root has verified current production `MAX_FILES=10000`,100MiB budget and input/path/link checks. These are binding, not candidates for relaxation.

## Global Constraints

- Existing linked worktree `/Users/davide/.codex/worktrees/personal-autonomous-prep/PhotoPortfolio`, branch `codex/personal-autonomous-prep-2026-10-05`; starting commit40b3415 plus this plan commit. Preserve unrelated edits and old reports.
- Local unit testing only. No SSH/VPS/AppArmor, production data, credentials, networking/browser runs, installations, push/merge/deploy, or broad cleanup.
- Do not change production entry/byte limits, guards, errors, `sealResults` API, runtime policies or test runner config. No timeout increase, retry-to-pass, skipped/removed assertion, reduced fixture count, fake filesystem or mocks replacing the actual boundary. Do not move setup to a hook just to escape the5s test bound.
- Allowed code file: `ops/qa/runner/seal-results.test.js`. A test-only helper may live in that file. If actual production behavior needs changing, return evidence to Codex before doing so.
- Every attempt has distinct log/artifact paths in this plan's ignored SDD workspace. Capture stdout/stderr/actual exit directly, no overwritten reports or reconstructed output labelled raw. Never rerun a passing full suite just for root review.
- All operational work belongs to Luna, root writes plan/docs and reviews source/diff/artifacts. No additional reviewer/model seats; retain private evidence after completion.

## Review Focus

1. The input really contains10001distinct regular files: cap test must exercise actual inventory and reject before final publication.
2. Default threshold stays10000, bytes100MiB, path/link protections intact; no testconfig or timeout relaxation.
3. Fixture writes have bounded concurrency (at most32), no unbounded10001-promise fan-out; all started writes must settle even on setup failure before temporary directories are removed.
4. Fixture creation, scan and cleanup are distinguished from import/environment overhead; isolated success does not erase the historic full-suite failure.
5. Full validation uses the default npm command/concurrency/environment; targeted/serialized success alone does not establish stability under normal suite load.

## Task 1: Diagnose and stabilize the boundary fixture

**Files:** Modify `ops/qa/runner/seal-results.test.js`; read `ops/qa/runner/seal-results.js` without modifying it. Keep diagnostic probe scripts/logs and `task-1-report.md` in this plan's SDD workspace. Root later writes the versioned review and updates roadmap.

**Interfaces:** Preserve existing `setup()`, real filesystem and `sealResults({...ctx, manifest:manifest(ctx.request)})` rejection/absence-of-final-run assertions. If the fixture is the bottleneck, use a local test helper `createInventoryFixture(directory, count)` with real unique `d${index}.log` files containing `x`, batched at most32concurrent writes. Await settlement of all started operations before throwing a setup error. It must reject errors rather than swallowing a partial fixture.

- [x] Record branch/cleanliness/runtime versions and unchanged default Vitest config. Read prior failure excerpt as historical evidence, not a fresh raw run.
- [x] Establish a fresh baseline with `npm test -- ops/qa/runner/seal-results.test.js` and one default `npm test`, logging both completely in unique files. Do not require a flaky timeout to recur every time to acknowledge the historical failure; if fresh baseline passes, report that explicitly.
- [x] Measure fixture creation, inventory rejection and cleanup on real temporary roots with the same input/manifest. Preserve an ignored diagnostic script and raw timing output; compare sequential setup against bounded-batch setup without changing production code. State the causal evidence/remaining uncertainty before implementation; if the scan rather than setup dominates, ask Codex with measured stages instead of guessing.
- [x] Retain the real over-cap regression and strengthen it to verify10001distinct directory entries before sealing plus final run absence afterward. Demonstrate that reducing below the boundary would break the test; never change the10001fixture requirement to obtain speed.
- [x] Apply the minimum test-only setup correction justified by measurements: bounded settled writes, at most32at a time, same contents/count, no sleeps/retries/timeouts/hooks/global worker changes. Avoid utility extraction/dependency injection unless a concrete failure proves it necessary.
- [x] Run the focused15test file after the change; inspect the cap test's result and duration. If setup fails, ensure all writers settle before cleanup; never ignoreENOTEMPTY to make green.
- [x] Run default `npm test` twice sequentially into distinct logs, with actual exit codes and counts, to check normal-load stability. Two passes are evidence, not a proof against every future scheduling delay. If any full run fails, report it by name and diagnose within scope; do not promote a later pass over an earlier failure.
- [x] No browser or build rerun is needed for a test-fixture-only change. Self-review, `git diff --check`, commit only intended test file after covering checks are green. Save timings, baseline/final full counts, command/environment, raw log paths and residual risks in `task-1-report.md`; return concise DONE/concerns with commit.
- [x] Codex reviews both security-boundary coverage and fixture lifecycle, reads full summaries/raw failure sections without rerunning tests, and records final status in a versioned QA report/roadmap. Historic Linux scroll, P1 old exitUNKNOWN, QA04/P2/P3/P4 and human portfolio gates remain separate.

## Completion

**Checkpoint20October:** implemented by Luna6 at28d1f1 and reviewed by Codex. Two default full runs PASS (1859passed/4skipped each), focused15/15; negative count control FAIL as intended and fixture restored. Production/config/timeout unchanged. Verified profile shows setup1054.4→468.8ms and scan151.4→149.4ms. Fresh baseline FAIL and baseline rerunPASS retained; no absolute scheduling/cleanup guarantee claimed. See [review](../../qa/2026-10-20-qa-seal-inventory-stability-review.md).

The full suite must be green with the boundary genuinely enforced and no leftover fixture writers. A missing reproduction or two clean full runs must be described accurately; do not claim the entire QA platform ready. The user explicitly requested this plan→Luna6→Codex flow to proceed without a courtesy approval pause.
