# P2 — Local runner foundation implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Davide's override: one Luna 6 for all P2 work, Codex reviews; no nested agents. Local work only.

**Goal:** Deliver tested provisioning descriptors and immutable, allowlisted job preparation without installing or starting a permanent runner.

**Architecture:** Separate the trusted controller's pure plan from source materialization. Requests never supply commands, environment, paths or identities. Existing `runPipeline` output and QA08 recovery contracts remain unchanged; service lifecycle and protected result publication are a subsequent P2 slice, not simulated by these primitives.

**Tech Stack:** Node ESM, built-in filesystem/crypto/child_process, Vitest; no dependencies.

**Spec:** [VPS QA design](../specs/2026-10-11-vps-autonomous-qa-design.md), [contracts](../../qa/2026-10-11-autonomous-qa-contracts.md), [approved sequence](../../roadmaps/2026-10-16-qa-runner-integration.md). Implements the local prepare/provision portion of QA05 Task1, not all P2.

## Global Constraints

- No SSH, sudo, systemctl, network, package installation, services, timers, reboot, policy changes or production writes. Tests use disposable local fixtures only.
- Historical P1 exit1 remains UNKNOWN. Current unit/build PASS permits independent local preparation, not declaring P1 closed or authorizing VPS installation.
- QA04 backup/restore, fresh readiness, operator-owned inputs and reviewed privileged packet remain mandatory for permanent activation.
- UUID/SHA/profile validation reuses `validateRequest`; only `{schemaVersion,runId,sha,profile}` is accepted. Policy is supplied by a trusted caller, never read from the request or an environment variable.
- Preserve local CLI, output containment, refusal of existing output, suite outcomes, skip allowlist, baseline and QA08 recovery behavior. No new public endpoint or AI integration.
- Codex writes/reviews documents and reviews evidence; Luna alone implements and runs tests. No commits by Luna: Codex commits exact reviewed, green changes.

## Review Focus

1. Extra request fields and alternate paths must fail before any destination is created (Task2).
2. Filesystem aliases, existing run directories and partial preparation must never overwrite prior evidence or another job (Task2).
3. A valid-looking readiness object is not root authorization; stale or unmatched evidence must not suggest installability (Task1).
4. Git symlinks, submodules, traversal and hostile filenames must not escape the run root or execute shell/config hooks (Task2).
5. Dirty working files and inherited secrets/config must not influence bytes attributed to an approved SHA (Task2).

## Files and boundaries

Create `ops/qa/provision-plan.js` and `.test.js` (pure descriptors only), `ops/qa/prepare-job.js` and `.test.js` (bounded materialization), `docs/operations/qa-vps-runner.md` (status/runbook). Update contracts and roadmap for these interfaces/status only. Do not create service templates or a remote CLI in this slice: they need the external coordinator and sealing design below.

### Task 1: Deterministic, non-actuating provisioning plan

**Files:** Create `ops/qa/provision-plan.js`, `ops/qa/provision-plan.test.js`.

**Interfaces:**

`buildProvisionPlan({approval, readiness, runtimeManifest, now = new Date()}) -> {schemaVersion:1, operations, planDigest, blockers, executable:false}`.

`runtimeManifest` exact shape `{schemaVersion:1,node:{version,sha256}}`, Node `version` is a full numeric semver, `sha256` 64 lowercase hex. No fabricated browser pins. Approval uses existing `validOperationalApproval`; readiness uses the exact `evaluateReadiness` output schema. Inputs are evidence from a caller, not authorization credentials. Do not import backup-native/S3 controllers.

- [x] Write failing tests for deterministic digest independent of object-key order; no mutation or child/filesystem operations; malformed runtime rejected; unknown runtime keys rejected; absent/invalid approval blocked; readiness non-PASS/malformed/future/older than five minutes blocked; approval digest mismatch blocked; fresh matching evidence still `executable:false` and always names unverified native ownership/remote gate.
- [x] Run `npx vitest run ops/qa/provision-plan.test.js`; record expected RED.
- [x] Implement descriptors in fixed order: root-owned controller/runtime `/opt/portfolio-qa/{controller,runtime}`; protected requests/control under `/var/lib/portfolio-qa/{requests,control}`; serial lock `/var/lib/portfolio-qa/control/runner.lock`; per-run workspaces `/srv/portfolio-qa/workspaces`; final results `/var/lib/portfolio-qa/runs`; cache `/var/cache/portfolio-qa`; dedicated `portfolio-qa` identity with no login/sudo/Docker. Include explicit per-job root-filesystem isolation, trusted read-only runtime/controller, separate network-enabled `npm ci --ignore-scripts` preparation, network-disabled test phase, outer-controller recovery/sealing requirements. Resource descriptors: CPU200%, MemoryHigh2G/Max3G, Tasks256, RuntimeMax45min, stop10s, KillMode control-group, Restart no, UMask0077. Descriptors are data, not shell fragments or a runnable install command.
- [x] Digest SHA256 of a stable canonical serialization of schemaVersion, operations and runtimeManifest only. Approval/readiness/time must not affect the candidate digest. Missing approval can therefore return a reviewable digest, never permission to apply. Do not echo arbitrary input payloads or secrets in errors/blockers.
- [x] Run focused tests; record GREEN, counts and exact command. Self-review.

### Task 2: Materialize only immutable, authorized Git objects

**Files:** Create `ops/qa/prepare-job.js`, `ops/qa/prepare-job.test.js`.

**Interfaces:**

`prepareJob({request, sourceRoot, workspaceRoot, policy}) -> Promise<{root,sha,requestPath}>`.

Policy exact shape `{sourceRoot,workspaceRoot,approvedShas,profiles}`. Paths must equal the passed absolute canonical roots; production policy storage/ownership is a future controller responsibility. Reuse request validation. Source and destination roots must already exist, be non-symlink directories, canonical, owned by effective UID, and not group/other writable. This helper is not a privileged entrypoint or sandbox.

- [x] Write fixture-repo tests: approved commit materialized byte-exact including executable mode; dirty tracked/untracked working files excluded; no inherited environment token/config reaches Git; invalid UUID/SHA/profile/extra request key/path override rejects before mkdir; existing run root/report left untouched; concurrent same UUID has one winner; source/destination root alias or containment overlap rejected; symlink roots/components rejected; symlink/submodule/unsafe tree entry rejected; failed partial preparation remains quarantined and cannot be reused.
- [x] Run `npx vitest run ops/qa/prepare-job.test.js`; record RED. Fixture Git commands in tests may create commits locally, never network connections.
- [x] Read immutable Git objects with fixed `/usr/bin/git` executable and argument arrays, no shell. Never `checkout`, `git archive | tar`, hooks or copying the working tree. Run fixed `rev-parse --verify <sha>^{commit}`, `ls-tree -rz --full-tree <sha>`, `cat-file -s <object-id>` size preflight and `cat-file blob <object-id>` operations with bounded buffers and timeout. Git environment built from an allowlist, no inherited GIT_*/token/HOME config; disable system/global Git config, replacement objects, fsmonitor, pager and hooks. Never execute npm/test/project code here.
- [x] Parse NUL-delimited tree entries; only `100644`/`100755` regular blobs and valid SHA1 object IDs. Reject absolute/backslash paths, empty/dot/dotdot segments, `.git` segments, controls/newlines, symlinks/gitlinks. Limits: 10000 files, 8MiB/file, 100MiB total; fail closed without truncation. All entries validated before destination creation; blob/resource failures may leave a partial owned directory.
- [x] Allocate `<workspaceRoot>/<runId>` exclusively (0700), never reuse/delete on failure. Create parents inside that new root; write files exclusively and preserve only executable/nonexecutable mode (0700/0600). Metadata goes in new `.qa-control/request.json` (0600), rejecting a source tree collision with `.qa-control`. The metadata is a copy, not authoritative operator policy. Return exact root/SHA/requestPath. No `.git`, credentials, dependency install or final result directory is created; later QX Git prerequisites must be integrated explicitly, not silently declared satisfied.
- [x] Run focused tests and adjacent manifest/provision tests once. Record GREEN/counts. No full baseline or suite run needed for isolated primitives.

### Task 3: Document boundaries, contracts and next integration gate

**Files:** Create `docs/operations/qa-vps-runner.md`; update `docs/qa/2026-10-11-autonomous-qa-contracts.md`, `docs/roadmaps/2026-10-16-qa-runner-integration.md`.

- [x] Document actual APIs and trust preconditions. Local fixtures do not establish root ownership/readiness on VPS. Candidate digest is review-only, not execution authorization. Request must not select policy or any native option.
- [x] Mark local foundation delivered only after tests/review; P2 remains open. Link runbook from roadmap (README already links roadmap). No claim of an installed stable runner, full-core/browser tests, disconnection or recovery acceptance.
- [x] Specify next P2 integration decisions: independent root-owned controller holds a global lock; root-owned authoritative request and RUNNING state; per-job root filesystem; job-writable pipeline output is a fresh nested path **inside its workspace**, preserving `runPipeline` containment/exclusive mkdir; an external controller validates and seals regular artifacts into root-owned final `/var/lib/portfolio-qa/runs/<UUID>` after job quiet. It finalizes even on kill/reboot using QA08 identity evidence. Job cannot write final controller manifests/locks or read other jobs/backups/secrets. Service lifecycle, output sealing, trusted `--request` CLI and source-SHA/QX integration are NOT implemented in this slice.
- [x] Run the two new files plus `scripts/qa/pipeline/manifest.test.js`, `scripts/qa/pipeline/run.test.js`, `ops/qa/recover.test.js` once at final verification; capture exact totals, command, Git diff check and status. Leave implementation uncommitted for Codex review. Preserve SDD evidence.

## Completion and reporting

Completed and reviewed locally on 18 October 2026: [review and limits](../../qa/2026-10-18-qa-runner-p2-local-review.md). Final focused verification: 5 files, 66 tests passed. P2 overall and remote gates remain open.

One Luna works all three tasks serially with TDD for code, updates its private report with RED/GREEN outputs and final file list, then stops for Codex review. Any architecture conflict is reported, not guessed. Root reviews diff, source/test evidence and contract consistency. Remote activation and P2 completion are explicitly out of scope; no further human decision is needed for these local primitives.
