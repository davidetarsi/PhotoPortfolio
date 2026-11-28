# P2 — Controller and protected execution implementation plan

> **For agentic workers:** Use superpowers:subagent-driven-development / executing-plans. Davide's method overrides: same Luna 6 for P2 implementation and fixes, Codex reviews; no nested agents. Execute all local tasks; never install or exercise privileged/native services in this run.

**Goal:** Complete the local controller, serial execution, service packet and trusted job entrypoint needed before the separately gated VPS acceptance.

**Architecture:** A controller outside the checkout owns the global lock, initial manifest and publication. An execution adapter runs preparation and test as separate isolated services; tests inject deterministic adapters, while the native packet remains fail-closed until protected activation inputs and an installed runtime are verified. A job writes only its workspace; the controller independently validates and seals its output after positive quiet evidence.

**Tech Stack:** Existing Node ESM/Vitest, filesystem, fixed-argv systemd; no dependencies or global installations.

**Spec:** `docs/superpowers/specs/2026-10-11-vps-autonomous-qa-design.md`; `docs/qa/2026-10-11-autonomous-qa-contracts.md`; QA05 Task1–2 / QA08. Existing primitives: `prepareJob`, `buildProvisionPlan`, `recoverRun`, `validateRunManifest`, `runPipeline`, `writeReport`.

## Global Constraints

- Local implementation/test only. No SSH, sudo, systemctl/systemd-run execution, runtime/browser installs, network, services/timers/OS changes, push/deploy, backup or production access.
- Existing worktree/branch; Codex commits after review. Preserve SDD artifacts. Do not change suite membership, skip/baseline policy, recovery identity, core schema or normal CLI/output containment.
- Host paths, identity and argv come from the trusted controller, never JobRequest. Root-owned requests/policy/activation/readiness are native requirements; a boolean inside the checkout is never authorization.
- Native templates/entrypoints are candidates, not installed or remotely validated. QA04 restore/readiness and reviewed privileged packet remain required. P2 is not operationally closed by mock/local tests.
- Keep components focused. If native wiring needs an unplanned privilege, unsupported systemd behavior or unavailable browser/OS policy, stop that native path BLOCKED, document the exact gap and continue independent local P3 only after review. Never replace a missing native implementation with a fake-success adapter.

## Review Focus

1. Two different UUIDs must not overlap; duplicate/old output cannot be overwritten (Task1/2).
2. Job death, adapter exception and stale/mismatched identity cannot leave a fabricated PASS or release another lock (Task1/2).
3. Job symlinks/hardlinks, mutable artifact races and aggregate/identity inconsistencies cannot reach protected final output (Task2).
4. Argument/env/path injection and unowned activation/request files must cause zero native launches (Task3).
5. A plausible unit template must not be described as verified kernel isolation or disconnected operation (Task3/docs).

### Task 1: Protected global lock and lifecycle coordinator

**Files:** create `ops/qa/runner/{lock,controller}.js`, matching `.test.js`. Additional private helpers may be split only by these responsibilities; report before introducing a new subsystem.

**Interfaces:** `acquireRunLock({controlRoot,request}) -> Promise<{release(),token}>`; exclusive mkdir `controlRoot/runner.lock`, owner record0600, random ownership token. Existing lock returns a typed BUSY error, no TTL takeover. Release checks exact owned record, regular/nonlinked file and canonical paths, removes only its own record/empty lock directory. Changed owner/unexpected entries => preserve, fail closed.

`coordinateRun({request,policy,paths,versions,adapter,now?}) -> Promise<{status,manifest,reportPath,lockRetained}>`. Paths are controller-owned canonical roots `{sourceRoot,workspaceRoot,controlRoot,runsRoot}` supplied by trusted caller. Request exact schema, approved SHA/profile; use existing prepareJob. Prepare/runs/control parents same effective UID, no group/other writes, no symlinks/overlap. No public path-taking CLI.

Adapter contract (trusted code, never JSON request): `preflight({request}) -> {ready:boolean,reason:string|null}`; `execute({phase:'prepare'|'test',request,root,requestPath,onIdentity}) -> {exitCode:number|null,timedOut:boolean,unitState:UnitState|null}`. `onIdentity(identity)` persists trusted expected identity outside checkout before results can be accepted. `observe({request,identity}) -> UnitState|null`. Test adapters synthetic; native observer must provide boot/unit/cgroup/PID/start evidence, not trust job JSON. Never signal arbitrary PIDs.

- [ ] RED tests: simultaneous distinct UUIDs => one executor only; request injection rejected before allocation; old report untouched; missing/negative preflight => no execute; prepare failure => no test; thrown/timed-out execute; fake/stale/reused identity; changed lock owner; zero automatic restart/takeover. Tests assert causes, not merely nonempty gates.
- [ ] Implement initial RUNNING record exclusively under `controlRoot/<UUID>` (request/manifest/identity private). Allocate only after request and preflight checks and global lock. Prepare via existing helper; dependency installation only through adapter phase. Test output is fixed `<root>/.qa-results`, initially absent; preserve `runPipeline` in-root/exclusive mkdir. Do not run code inside the controller process.
- [ ] For the test phase only, match exit to valid terminal status (`PASS0/FAIL1/BLOCKED2/UNVERIFIED3/CANCELLED4`). Preflight rejection is BLOCKED without an admitted run/manifest. If preparation fails after admission, store raw phase exit/FAILED separately; use QA08 recovery on the initial RUNNING manifest: confirmed dead => CANCELLED with explicit preparation-failed/no-suites-executed gate, ambiguous => UNVERIFIED and lock retained. Never invent a prepare suite or test FAIL. A valid terminal test report still needs exact runId/SHA/profile, recomputed aggregation and independent quiet evidence. Missing/malformed output uses protected initial state with QA08 `recoverRun`; prior proven FAIL/BLOCKED preserved. Never infer dead from an exit code alone. Normal completed manifest only accepted after observed dead matches the saved identity. Active/unknown observation never publishes PASS or frees the lock.
- [ ] Focused test command `npx vitest run ops/qa/runner/lock.test.js ops/qa/runner/controller.test.js ops/qa/recover.test.js`; RED/GREEN in report, bounded fakes only. Controller calls Task2 sealing; until it exists, do not claim Task1 complete.

### Task 2: Seal results outside the job boundary

**Files:** create `ops/qa/runner/seal-results.js`, `.test.js`; integrate controller.

**Interface:** `sealResults({request,manifest,jobOutDir,runsRoot}) -> Promise<{manifestPath,reportPath,manifest}>`, where returned manifest is the revalidated/rebased final manifest (not the job original). Called by controller only after independent quiet proof; input proof remains controller responsibility, not a user-set `quiet:true` field. Input manifest must pass `validateRunManifest`, match request and aggregation. Root-generated recovery manifests may have no job artifacts.

- [ ] RED real-FS tests: valid complete fixture preserves outcomes; malformed aggregate/status/identity fails; final destination exists => untouched; traversal/backslash/absolute refs, symlink ancestor/file, hardlink and missing referenced file rejected; file metadata changes during copy rejected; artifact-copy failure cannot leave a final PASS. Bounded total:100MiB/10000 files. No recursive deletion on failure.
- [ ] Inspect sources with lstat/realpath and open O_NOFOLLOW; only regular nlink1 files, no symlinks/hardlinks/special files. Verify inode/size/mtime/ctime before/after read, copy bytes into exclusively created final `<runsRoot>/<UUID>/artifacts/...`,0600/private directories. Rebase suite artifact paths to `artifacts/`; reject sensitive `.wrangler` and key/cert files using existing collection policy. Do not follow unreferenced symlinks or copy the entire workspace. Preserve diagnostic JSON/log/PNG files under job output as regular bounded artifacts; no executable viewer/server.
- [ ] Controller re-renders authoritative escaped Markdown/manifest with writeReport only after all copies validate. Never promote the job's report.md or status string as authority. On failure retain protected RUNNING/error evidence; attempt a safe UNVERIFIED root-generated manifest without unsafe artifact refs, preserving actual FAIL/BLOCKED evidence if already validated. Failure to publish is not PASS.
- [ ] Focused sealing/controller tests once; record outputs. Do not change existing generic report writer/output guard to allow arbitrary external paths.

### Task 3: Trusted worker entrypoint and reviewed native service packet

**Files:** create `ops/qa/runner/{worker,service-plan,trusted-input}.js` and tests, `ops/qa/systemd/portfolio-qa-controller@.service`; create prepare/test templates only when their ExecStart is actually implemented. Update `scripts/qa/pipeline/run.js` only for trusted `--request` dispatch preserving current CLI; docs `qa-vps-runner.md`, contracts and roadmap.

**Interfaces:** `loadTrustedRequest({file,ownerUid=0})` validates bounded <=64KiB JSON regular/nlink1, canonical path/ancestors, correct owner and no group/other writes, exact JobRequest. UID override is an imported test helper option, not a CLI/env option. Production worker accepts only fixed `/request.json` readonly-mounted by controller and fixed cwd `/workspace`; it refuses UID0 and never accepts arbitrary out/path/policy/env. CLI `--request` cannot mix with local profile/out flags. Pipeline uses `<cwd>/.qa-results` and existing runPipeline. Its protected source request is authoritative only after controller admission, not the writable `.qa-control` copy.

`buildServicePlan({request})` returns deeply immutable fixed unit/argv/mount/resource descriptors; no execution and no path/user overrides. Dedicated `portfolio-qa`; protected controller/runtime/request readonly in per-job RootDirectory under `/var/lib/portfolio-qa/jails/<UUID>`; only own workspace and per-job cache writable. Required mounts `/usr,/bin,/lib,/lib64`, trusted `/opt/.../{controller,runtime}`, own workspace, private request; never home, host /etc wholesale, backup, Docker, other jobs or control/final parent. Test PrivateNetwork=yes with loopback; prepare isolated/network permitted only with explicit registry-egress enforcement in reviewed native packet. No claimed enforcement from npm registry flag alone. No native path starts without that enforcement. Type=exec, CPU200%, MemoryHigh2G/Max3G, Tasks256, RuntimeMax45min, stop10s, KillModecontrol-group, Restartno, UMask0077, NoNewPrivileges/ProtectSystemstrict/ProtectHome/PrivateTmp/PrivateDevices/ProtectProc. Never `--no-sandbox`.

- [ ] RED tests for trusted file ownership/mode/hardlink/symlink/size, CLI extra/mixed flags/arbitrary path/UID0; preserve normal CLI and existing output tests. Tests inspect descriptors for exact caps, paths, phases and forbidden mounts/flags. Fake adapter end-to-end proves controller->prepare->worker contract->protected report, not native kernel enforcement.
- [ ] Worker preparation invokes pinned npm CLI with fixed argv `ci --ignore-scripts`, fresh HOME/config/cache, no inherited credentials, no hooks. Worker test dispatches existing trusted runPipeline, never a coordinator imported from the writable checkout. All imports reside in readonly controller tree. No imports/child execution on module import.
- [ ] The native packet must have an actual executable outer-controller entrypoint before a controller .service is considered complete. If no native entrypoint can be safely wired under current gates, omit an unusable unit, explicitly report the missing binding as OPEN rather than fabricate it. A pure service-plan is still reviewable local progress, not full native P2 completion. Submit interface is UUID-only; native actuation requires root-owned policy/activation/readiness and fixed installed adapter, never a module path chosen by request or `approved:true` env. No package/system/service action is authorized in this session.
- [ ] Document the exact implemented/native-pending boundary, pressure preflight and independent finalizer requirements. Installation/verification packet must still prove resource headroom, registry-only egress, sandbox, unit identity/cgroups, restart recovery and ownership before live use. Source metadata lacks .git: keep source-SHA/QX integration for P3, do not manufacture a Git repository or reinterpret snapshot as clean checkout.
- [ ] Final tests: new runner test files plus existing pipeline `run.test.js`, manifest/report tests, prepare-job/provision-plan/recover tests. One covering set, not full suite/build/baseline. Save actual output/exit and hashes in SDD report. No commit by Luna. Codex reviews code, evidence, interfaces, updates status and commits; only then a fresh P3 Luna starts.

## Completion

Local code reviewed on 18 October: [126-test review and native gaps](../../qa/2026-10-18-qa-runner-p2-controller-review.md). Native binding/observer/registry-egress remain OPEN; no unit or real service was installed. The conditional native step is not marked delivered by mock tests.

Local P2 code can be reviewed independently of native acceptance. P2 remains operationally open until the native binding and remote gate tests are actually delivered/verified. No automatic QA04 waiver; no report saying mock cgroups prove disconnection. Start independent P3 local integration after review, keeping every unresolved native item explicit.
