# P3 — Local module admission and integration implementation plan

> **For agentic workers:** Use superpowers:subagent-driven-development / executing-plans. One fresh Luna 6 for P3, Codex reviews; no nested agents. Start only after P2 local code review. This starts P3; remote module acceptance remains gated.

**Goal:** Make missing prerequisites visible per module and exercise the delivered controller/pipeline/report boundary without pretending fixture runs certify the website or VPS.

**Delivery status — 18 October 2026:** Tasks 1–2 implemented locally by the P3 Luna 6 agent. Review/evidence: [P3 local review](../../qa/2026-10-18-qa-runner-p3-local-review.md). The checklists below preserve the original execution requirements; delivery does not close native P2, real module execution or P4.

**Architecture:** A pure module-admission matrix maps existing fixed core/extended descriptors and supplemental QX modules to explicit capabilities. Integration tests use real temporary Git/filesystem and the actual controller, pipeline, adapters and seal, with fake suite processes/identity observations labelled MOCK. No second scheduler and no weakening Git provenance, baseline or engine requirements.

**Tech Stack:** Existing Node/Vitest, pipeline/controller/quality modules; no dependencies.

**Spec:** VPS QA spec, shared autonomous-QA contracts, `docs/roadmaps/2026-10-16-qa-runner-integration.md`, QX coverage index. P2 interfaces in `2026-10-18-qa-runner-p2-controller.md` and delivered source are prerequisites; verify exact signatures before dispatch.

## Global Constraints

- Same isolated worktree/branch. Luna does code/tests, Codex reviews/commits. No SSH, native systemd, install/download, production network/data, push, deploy, app/UI changes or baseline update.
- Preserve core six / extended eight required suite IDs, status/exit aggregation, existing local CLI and every skip/baseline/sandbox rule. QX4/QX5 remain supplemental, not new required suites.
- READY is eligibility only, never PASS. MOCK integration is not a real site/core/engine/disconnection test. Missing or ambiguous capability blocks the affected module; do not mark it unsupported or N/A to clear the matrix.
- A SHA-labelled snapshot without .git is NOT a clean Git checkout. QX4/QX5 Git checks stay intact until a separate reviewed provenance solution exists. No fake gitReader returning clean=true in production.
- Goldens, device/Safari/VoiceOver/zoom200 and domain/privacy remain human gates. Native runner/registry-egress binding and QA04 remain independent remote prerequisites.

## Review Focus

1. Missing browser/runtime/baseline or wrong source SHA cannot appear eligible (Task1).
2. Optional/supplemental modules must not change core requiredSuites or exit semantics (Tasks1/2).
3. The integration harness must exercise delivered APIs, not a parallel reimplementation (Task2).
4. A child nonzero, timeout, absent report or invalid identity cannot publish fixture PASS (Task2).
5. Every report clearly distinguishes LOCAL_MOCK evidence from actual VPS/module execution (Task2/docs).

### Task 1: Explicit module admission matrix

**Files:** create `ops/qa/runner/module-plan.js`, `.test.js`; update contracts and runbook.

**Interface:** `buildModulePlan({request,capabilities}) -> {schemaVersion:1,runId,sha,profile,kind:'ADMISSION_ONLY',modules:[{id,required,eligibility:'READY'|'BLOCKED'|'NOT_REQUESTED',reasons:string[]}],humanChecks:'NOT_RUN'}`. Exact request keys/profiles; validates request SHA against `capabilities.source.sha`. Capabilities is a trusted-caller observation, not proof of remote enforcement and not read from JobRequest.

Capabilities exact schema `{schemaVersion:1,source:{sha,kind:'git-checkout'|'snapshot',clean:boolean|null},node:boolean,npm:boolean,chromium:{installed:boolean,sandbox:'VERIFIED'|'UNVERIFIED'},webkit:{installed:boolean,sandbox:'VERIFIED'|'UNVERIFIED'},workerRuntime:boolean,baselineApproved:boolean}`. These are explicit observations, not existence guesses or permission for installation. Wrong/malformed source/capabilities rejects, never coerces unknown to true.

- [ ] RED cases: absent/unknown inputs; SHA mismatch; snapshot despite clean=true rejects incoherence; every missing runtime blocks relevant modules; browser installed with UNVERIFIED sandbox still blocks; visual without approval blocks; core visual/worker NOT_REQUESTED, extended required; performance/seo require clean real checkout and stay supplemental. Record RED.
- [ ] Implement fixed module IDs unit/build/browser-chromium/browser-webkit/footer/readiness-contract/visual/worker/performance/seo. Every requested module requires node+npm as the base environment; browser additionally requires respective engine+verified sandbox; footer/readiness Chromium; worker additionally workerRuntime; visual both engines+sandbox+approved baseline. Performance additionally Chromium verified+git clean; seo additionally git clean. Same module matrix for both profiles, but only existing required suites marked required. Snapshot source remains explicit reason for QX4/QX5 blocked; manual checks NOT_RUN.
- [ ] GREEN with precise reason assertions and exact core/extended sets compared to existing CORE_SUITES, not a test that repeats the implementation. No probing/installation/spawn inside this pure function.

### Task 2: Controller-to-pipeline local conformance harness

**Files:** create `ops/qa/runner/integration.test.js` (fixture helpers may live `ops/qa/runner/testing/fixtures.js`, never production fallback). Update `docs/qa/2026-10-18-qa-runner-p3-local-review.md`, operational runbook, roadmap.

- [ ] Use actual `coordinateRun`, immutable prepareJob, `runPipeline`, fixed suiteDescriptors/adapters, and sealResults on fresh temporary source/control/workspace/runs roots. Construct a tiny real Git fixture with approved SHA, synthetic approved-skips/catalog if required. Test execution adapter is fake, with controller-authenticated synthetic identity observations and fake process returns; do not call systemd, npm install, browsers or external endpoints. Fake children must not expose host PIDs: omit pid and handle kill() locally, so timeout tests cannot send signals to real process groups. Inject fakes via supported adapter/spawn signatures, never patch production source.
- [ ] RED cases: fixture core six all reach final exact SHA/profile and private report; extended adds visual+worker but no perf/seo suite; controlled nonzero preserves FAIL; zero without required report => non-PASS; timeout => non-PASS; uncertain/active identity cannot seal PASS or release lock; mismatched SHA/profile rejected; second distinct UUID stays BUSY. Assert protected final report exists only in valid sealed cases and old evidence preserved. A test must not pass merely because a fixture setup threw.
- [ ] GREEN run new P3 tests plus P2 controller/seal/lock and existing pipeline run/manifest/adapters tests once. Save raw output/exit/hash in SDD report. All conformance evidence kind LOCAL_MOCK; fixture PASS is never a site result.
- [ ] Produce admission example for the actually delivered snapshot architecture using clearly synthetic capability data: QX4/QX5 blocked for no Git checkout, unverified engines/baseline blocked, no invented engine canary. Do not infer current VPS installed/browser/sandbox state from old pilot or local Mac.
- [ ] Update roadmap: P3 LOCAL_ADMISSION_AND_CONFORMANCE only, remote core/extended/QX execution still open; P4 unexecuted. Enumerate native binding, actual sandbox/runtime, snapshot provenance for QX4/QX5, golden, remote restore/readiness and disconnected test. No new user product questions, no claims of whole P3 completion.

## Completion

Codex verifies exact P2 interfaces before dispatch, reads diff and test evidence, checks final hashes and commits green local code. Next P3 work is real module execution after native/environment gates, not a silent replacement of real tests by this harness. No request to switch off Mac or access credentials in chat.
