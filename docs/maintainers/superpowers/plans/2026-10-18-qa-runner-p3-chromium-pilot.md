# P3 — Real Chromium pilot without permanent activation

> **For agentic workers:** Use subagent-driven-development / executing-plans. One Luna 6 for P3 operations and fixes, Codex reviews. Start after P2 native candidate review/commit. No nested agents. Do not ask courtesy continuation between packet review and execution.

**Goal:** Advance actual P3 Linux evidence through the temporary Chromium pilot procedure while permanent P2 waits for QA04, without calling the pilot a permanent runner or a complete core. Previous single-run AppArmor approval is exhausted; the procedure is reusable, the authorization is not.

**Final checkpoint 19 October:** Explicit human consent for the11file transfer received; SCP and reviewed bootstrap/prepare completed. One native pilot ran: canary/security PASS, site FAIL (exit1), overall UNVERIFIED (exit2), rollback/postflight PASS. Codex reviewed22exported artifacts and their hashes, without rerunning tests or SSH. Task2 complete as a partial negative site report, not full P3/permanent acceptance. Single-run authorization consumed; no retry or background test. See [final report](../../qa/2026-10-19-qa-runner-p3-chromium-pilot.md) and [preflight history](../../qa/2026-10-18-qa-runner-p3-preflight.md).

**Architecture:** Reuse QA05 Task0B and delivered `pilot/{sandbox,chromium,observe-canary,apparmor-policy}.js`. Fresh approved SHA/archive/UUID/stage; separate preparation, kernel-observed sandbox canary and Chromium site test. No new execution framework or native permanent context bypass.

**Tech Stack:** Existing dedicated Node24, Playwright1.63.0 Chromium1243, systemd transient DynamicUser, SSH/Tailscale. No new runtime/OS/browser downloads or package changes in this plan.

**Spec:** QA05 Task0B and VPS spec's 12/13 October pilot exceptions; shared QA contracts; P3 module admission plan. Constraints of permanent QA04/native installation remain unchanged.

## Global Constraints

- Same isolated worktree/branch. Codex plans/reviews; Luna alone operates tests/SSH. No Git push/merge, live site/Cloudflare/R2 access, secrets, forms, permanent account/unit/timer or existing checkout changes. No reboot/sysctl/firewall/OS package changes; AppArmor only the explicit single-run exception below.
- Reuse installed root-owned Chromium path/version/digest. Runtime missing, writable or mismatched => BLOCKED; no reinstallation, sandbox bypass or `--no-sandbox` fallback. The sole temporary profile may be added only under the approved exception, never replacing an existing file/profile.
- Temporary pilot only; QA04 waiver is not permanent activation. New exact candidate SHA/hash/target packet must be reviewed before any native mutation. SSH only alias vps as davide; root only inside exact reviewed remote administrative command, never root SSH or Mac sudo.
- Source transfer `git archive` of reviewed committed SHA, hash verified, new private stage under `/var/tmp/portfolio-qa-pilot.<8 alnum>` and fresh UUID. Never overwrite/clean old stages/evidence. Keep stage/state private and source/runtime/browser readonly for canary/site.
- Preparation reuses existing `prepare-chromium-reuse` contract, isolated npm install from lock with ignore-scripts and no credentials, without downloading browsers. Network permitted only in existing temporary preparation scope; canary/site PrivateNetwork=yes, no host homes/secrets/Docker. Use existing resource caps/quiet/headroom guards; no concurrent QA/Flutter/Gradle job.
- Results distinguish preparation, sandbox canary, Chromium site and complete core. WebKit/footer/readiness/Worker/visual/QX not executed by this pilot remain NOT_RUN/BLOCKED/UNVERIFIED as applicable; no invented global PASS, no baseline approval or P4 disconnect claim.

### Single-run exception — explicitly authorized by Davide

Davide answered yes to one temporary application of the exact profile produced by reviewed `renderUsernsProfile()`, followed by one canary and, only after complete kernel/CDP acceptance, one site invocation of the same run/source. This grants user namespaces for the pinned executable, not full AppArmor confinement. Before applying: independent recovery SSH, privileged read-only baseline, parser dry-run and exact file/name collision checks. Use only single-profile `--add --skip-cache`, never replace/global reload/sysctl, new packages or sandbox bypass. A finally-style rollback must stop only owned run units, prove quiet, remove only the hash-matched profile and preserve its file as evidence; second SSH verifies baseline and unchanged services. No retries, additional browsers or permanent activation. Approval does not replace exact script/argv/hash review or fresh preflight. After review, continue the authorized phases without another courtesy confirmation.

## Review Focus

1. Candidate archive/hash/source and installed Chromium/profile must match before any launch.
2. Child output or synthetic canary alone cannot attest kernel identity/sandbox; preserve trusted observer evidence.
3. Failed canary prevents site run; no retries for policy/library/security errors or weakened browser flags.
4. SSH timeout/lost response is UNKNOWN, not failure or permission to relaunch; inspect exact unit before any next phase.
5. Collect private bounded regular single-link evidence after observed quiet; preserve raw exits/failures and keep other services unchanged.

### Task 1: Fresh preflight and exact execution packet

- [x] Read QA05 Task0B and current CLI/builder/observer interfaces. Record final reviewed P2 candidate HEAD, and confirm source worktree clean. No code change unless a concrete existing pilot bug prevents the task; report before changing runtime behavior.
- [x] One bounded read-only SSH preflight: uptime/headroom/free disk/cgroup controllers, other QA units, Docker/Tailscale/backup status, installed Node/npm metadata, Chromium pinned executable/profile metadata (no credentials or full journal/process env). Don't repeat the earlier general audit. Missing dependency is a named blocker, not an install request disguised as preflight.
- [x] Build a local candidate archive+SHA256 and deterministic packet for fresh UUID and exact bounded administrative setup, `prepare-chromium-reuse`, `canary-chromium-userns`, `run-chromium-userns`, trusted observer and postflight/collection. Inspect actual source before selecting fixed flags; never eval arrays from untrusted repo/output. New stage path obtained at controlled apply, not guessed. Separate read-only checks from mutations. Document all paths/owners/modes and anticipated files. Do not populate any permanent native directories/cache/users or use the P2 activation files.
- [x] Write `.superpowers/sdd/2026-10-18-qa-runner-p3-chromium-pilot/task-1-report.md` and exact candidate packet there. Return compact blockers, digest and report path for Codex review. No native launch until that review; source staging that mutates VPS belongs to Task2.

### Task 2: Execute approved temporary stages and collect real report

- [x] After Codex packet review, Luna performs only the exact hashed setup/commands. Fresh state/source; verify archive bytes remotely before extraction and source seal before execute. Existing browser never modified; only the approved temporary profile may be created and removed as specified above. No retry of a launched unit under another UUID to hide failure.
- [x] Prepare once; inspect real exit/marker ID/SHA plus positive quiet before canary. Launch kernel observer using reviewed packet once; require existing canary's full identity/sandbox acceptance (not merely Chromium starts) before site tests. If observer/canary UNKNOWN/BLOCKED, preserve diagnostics and stop this native path without OS changes. Successful canary authorizes exactly one site-stage invocation from the same candidate/run.
- [x] Site test uses existing `runChromiumUserns` and public-pages script with synthetic data/loopback only. Retain actual failed assertions, screenshot/log evidence and raw exit. Do not fix the website or weaken tests as part of this operational pilot. P3 findings can become separate implementation tasks after report.
- [x] Postflight exact units/cgroup/PIDs, caps/peak resources where available, no overlap, Docker/Tailscale/backup unchanged. No global kill/cleanup. Never infer quiet solely from SSH/systemd-run return. SSH interruption => read-only state reconciliation, no blind relaunch.
- [x] Collect only allowlisted regular/nlink1 bounded files with no-follow/metadata/hash verification into a fresh private evidence directory. Preserve any incomplete/zero-byte attempt and record limits. Versioned summary contains no credentials/private raw data; results remain on VPS as private Markdown/JSON/attachments. Do not auto-delete remote stages/state/units.
- [x] Codex reviews actual output/hash/exit/artifact interpretation (no duplicated remote test). Update roadmap explicit completed/blocked/running and next action: native P2 QA04/install/acceptance, missing P3 engines/modules, P4 only after real prerequisites. If a security/OS permission or private credential is required, stop with the exact gate and one human action; otherwise continue the remaining authorized task automatically.

## Completion

Reporting delivery gate closed20October: after explicit consent for this single
additional Markdown, Luna copied it exclusively into the private VPS evidence
directory and verified its readback SHA256/size/ownership/mode. Raw22artifacts
and their manifest unchanged. See [delivery receipt](../../qa/2026-10-20-qa-runner-p3-report-delivery.md).

Completion is a trustworthy P3 partial report, including BLOCKED if runtime/policy prevents execution; it is not certification of a permanent runner or all modules. A partial result cannot close P2/P4 or human portfolio gates. No push/deploy/AI automation triggered by this plan.
