# R0 — Personal security baseline Implementation Plan

**Status (2026-10-01):** local implementation and Codex final review complete at
`4b0d360`; live rollout remains pending. Final independent verification: 93 test files,
761 passed / 1 skipped, build passed, npm audits zero, 5 Terraform mock tests passed.
See `docs/security/r0-baseline.md` for evidence and the unexecuted live release gates.

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:executing-plans as the single implementer; the controller uses subagent-driven-development. Follow the checklist in order. Davide explicitly requested one Luna 6 implementer and Codex final review; no further approval handoffs or additional agents.

**Goal:** make the personal site's code ready for a controlled security rollout, keeping contact messages private and rejecting unprotected writes.

**Architecture:** retain Vite, the Worker and existing public-photo binding. Recover the already implemented private-message changes selectively; add focused Worker helpers for bounded input, protection and response headers. No design refactor or framework migration.

**Tech Stack:** JavaScript ESM, Cloudflare Workers/R2/Turnstile/rate-limit bindings, Vitest, Terraform mock tests.

**Spec:** `docs/roadmaps/2026-10-01-sito-personale-design-system-qualita-release.md`, sections 1–2 and R0. The user has authorized writing this plan and executing it with one Luna 6, followed by controller review.

## Global Constraints

- Work only in `/private/tmp/photoportfolio-m3-YOnwQjJ7`, branch `codex/personal-r0-security-baseline`, from `4fd2c80`. Preserve the primary checkout and all previous roadmap work.
- No subagents, deploy, push, Terraform apply/import/destroy, secret reads/writes, remote bucket access, notification canaries or real message migration/deletion.
- Use `apply_patch` for code/docs edits. Dependency tools may update manifests/lockfiles mechanically. Request sandbox escalation if package network or Git writes require it; never circumvent a denial.
- Reuse upstream code, but do not edit the sibling template checkout or merge its whole feature branch. Record local-source provenance and downstream adaptations.
- Keep `BUCKET` for photographs; messages use only `MESSAGES_BUCKET`, never fall back to public storage.
- Staging resources exist only when `enable_staging=true`; messages have no public managed/custom domain.
- The personal contact endpoint requires Turnstile and a rate limiter. Missing protection returns a sanitized 503, not silent acceptance; this intentionally changes the generic template's optional mode. Unit fixtures use dummy secrets/bindings only.
- Preserve existing routes, About/contacts composition, notification best-effort after storage, and Markdown sanitization. No visual/token redesign, ntfy reimplementation or account system.
- Keep tracked `wrangler.json` unchanged: it represents real existing resources. Update examples/generator and provide a preflight that explains pending configuration. Do not invent actual buckets, namespace IDs or site keys.
- One implementation deliverable, small logical commits, one final controller review. Return a short report pointing to evidence, not a dump of the whole diff.

## Review Focus

1. Missing private storage or storage exception must never write/read messages from `BUCKET` or claim successful contact submission.
2. Forged Content-Length and multibyte chunked bodies must not bypass the 16 KiB byte limit or be buffered without a bound.
3. Missing/failed protective bindings and Turnstile mismatches must stop writes and notification calls; success in a mocked verifier must not bypass mandatory configuration guards.
4. Worker-generated HTML/JSON/error responses must have appropriate security headers without losing status/body/cache policy or allowing unsafe-inline; static assets may bypass Worker routing and still need `_headers`.
5. Configuration regeneration must preserve security bindings and staging isolation, not silently erase them or turn example identifiers into production authority.

## Files and responsibilities

Recover/adapt these existing private-message feature surfaces:
`infra/{r2.tf,outputs.tf,variables.tf,terraform.tfvars.example,tests/staging.tftest.hcl}`, `src/utils/{renderWrangler.js,renderWrangler.test.js}`, `src/worker/{contact-routes.js,contact-routes.test.js,admin-routes.js,admin-routes.test.js}`, `wrangler.example.json`, relevant upgrade/runbook guidance.

Additional focused surfaces: `src/worker/{turnstile.js,turnstile.test.js,http.js}`, `src/{worker.js,worker.test.js}`, `src/components/{ContactForm.js,ContactForm.test.js}`, `src/utils/{buildHeaders.js,buildHeaders.test.js}`, `package.json`, `package-lock.json`.

New files if needed: `src/worker/{bounded-body.js,bounded-body.test.js,contact-protection.js,contact-protection.test.js}`, `src/utils/{securityHeaders.js,securityHeaders.test.js}`, `scripts/{check-deploy-security.js,check-deploy-security.test.js}`, `docs/security/r0-baseline.md`. Use existing conventions and avoid splitting a trivial helper solely to satisfy the file list.

### Task 1: implement and verify the R0 local baseline

**Interfaces:** handlers retain `(request, env, deps={})`; `jsonResponse(data,status)` retains its contract. Extend `verifyTurnstile(token, secret, fetchImpl=fetch, options={})` with `required`, `expectedHostname`, `expectedAction`; the personal handler passes required=true, request URL hostname, action=`contact`. Rate limiter consumes `env.CONTACT_RATE_LIMITER.limit({key})` and accepts only `{success:true}`.

- [x] **Step 1 — recover the private-message feature, with regression tests first.**

The local source is `/Users/davide/Desktop/Personal/Progetti/PhotoPortfolioTemplate`, feature branch `codex/private-contact-buckets-template-2026-09-25`, tip `b03105c9682be916376f231bb8723fa84135b160`. Read only the relevant `git diff main...<branch> -- <files>` and `git show <branch>:<file>`; adapt using apply_patch, not wholesale copies of unrelated config/docs. The remote check on 2026-10-01 returned template/main=`e1e0fd42894dc4c16e97015d15eea87e22d39401`, with no matching public feature ref.

First pin private-only storage, missing binding/errors, admin pagination and photo independence. A contact regression assertion must verify both buckets, for example inside the existing success test:

```js
expect(env.MESSAGES_BUCKET.store.size).toBe(1);
expect(env.BUCKET.store.size).toBe(0);
```

Run focused tests and observe the expected failure before the implementation. Reuse upstream missing-binding/503 tests and private admin pagination coverage. Terraform retains photo resource names and adds `<project>-messages` plus conditional `<project>-messages-staging`; project length validation must account for the longest suffix. Generator requires `bucket_messages_prod` and the complete staging-output set; finds bindings by name rather than position. No public domain or public URL for messages. Update guidance without replacing personal documentation wholesale.

- [x] **Step 2 — bounded form input and sanitized failures, tests first.**

Reject non-POST with 405. Require `application/json` (allow charset parameters); unsupported media gets 415. Read the request body as Uint8Array chunks, rejecting byte totals above `16*1024` with existing `TOO_LARGE`/400 and cancelling the reader. Validate declared Content-Length before acquiring the reader; absent or lying header never disables actual-byte checking. Decode only bounded bytes, with invalid UTF-8/JSON returning 400. Reader errors return sanitized 400; no raw errors or payload logs. Add a reasonable total read timeout (5 s), cancel the reader on timeout, and clear timers on all exits.

Test forged small Content-Length, missing header, multibyte characters, exactly at/over byte boundary, a stream with later chunks after overflow, stream rejection and timeout using fake timers. Assert storage/verifier/notifier not called on these failures. Preserve honeypot 200 with no write for valid bounded JSON.

- [x] **Step 3 — protection guards and widget contract, tests first.**

For a legitimate contact payload require nonempty trimmed `TURNSTILE_SECRET` and `TURNSTILE_SITEKEY` plus callable `CONTACT_RATE_LIMITER.limit`. Missing configuration => 503 `{error:'PROTECTION_UNAVAILABLE'}`; no writes, notification or Siteverify call. The generic helper may preserve optional mode when `required` is omitted; the personal endpoint always passes required=true and has no production bypass flag.

Apply limiter before body parsing/Siteverify so rejected traffic does not consume unbounded work. Use only Cloudflare's `CF-Connecting-IP`, never X-Forwarded-For; missing identity uses one conservative shared key. Prefix with request origin and route to isolate environments. Default proposed example limit: **20 calls per 60 seconds per IP/location**; anonymous form has no stable user ID. Document shared-IP collateral and approximate/per-location enforcement, not a global quota. Do not log/store IPs in R2. Rate denial => 429 `{error:'RATE_LIMITED'}`, `Retry-After: 60`; binding throw/malformed result => protection-unavailable 503.

Validate token is a bounded nonempty string (≤2048 characters) before Siteverify; POST with 5 s timeout; reject non-2xx, invalid JSON, exception, timeout, success≠true, wrong/missing hostname or action. Match hostname to request URL hostname and action to `contact`; do not trust submitted action/hostname. Widget render options in `ContactForm.js` include `action:'contact'`. Preserve form feedback/reset behavior; add response handling tests if new statuses need different feedback, otherwise generic existing error text is acceptable in R0.

Tests must separately exercise actual verifier integration (mock fetch, not only injected true verifier), fixture config guards even with `deps.verify`, mismatched token context, limiter denial/exception/missing binding, no side effects, and notification failure after a real successful private write. Existing fake fixtures should provide dummy protection; do not broadly weaken production guards to keep tests green.

- [x] **Step 4 — response security and admin mutation guard, tests first.**

Extract one shared header builder returning the existing safe policy and headers; `buildHeaders` consumes it for static assets, Worker consumes it for generated responses. Allow local fonts with `font-src 'self'` while retaining currently needed Google origins. CSP still has self scripts, optional challenges.cloudflare.com only when site key configured, permitted photo origins, form-action self, frame-ancestors none, object-src none, base-uri self; no unsafe-inline/eval. Static build policy accounts for sitekey in either configured environment; runtime policy uses only the active env's origin/key. Validate origins sufficiently to prevent policy-token injection.

Decorate Worker HTML and errors with CSP and the common nosniff/referrer/frame/permissions headers; apply relevant headers to API JSON without changing Content-Type, no-store, status or streams. Protect JSON from sniffing even when handlers are directly tested. Do not promise that all asset requests run the Worker: `_headers` remains required. Handle unexpected Worker errors with sanitized 500/no-store rather than raw exception contents.

After JWT validation, reject unsafe admin methods with an explicitly cross-origin `Origin` or `Sec-Fetch-Site: cross-site` using 403, before storage. Same-origin requests and Origin-absent CLI requests continue according to JWT verification; no wildcard CORS or public mutation exceptions. Do not break raw image PUTs by imposing JSON on every admin route. Existing JWT signature/audience/issuer/expiry tests remain; add missing-config/mismatch cases only if absent.

Tests cover JSON200/400/403/429/503, Worker500, HTML200/404 with missing ASSETS headers, original static headers/cache retained, active-stage Turnstile CSP, and cross-origin authenticated admin PUT/DELETE rejected with unchanged storage. Use fake Assets/buckets and signed JWT test helpers, not external calls.

- [x] **Step 5 — example configuration and non-mutating deploy preflight.**

Add `MESSAGES_BUCKET` and `CONTACT_RATE_LIMITER` declarations to the example and generator; preserve named unrelated R2 bindings and per-environment rate limits. The example namespace IDs may use Cloudflare's documentation examples (`1001`/`1002`) but are explicitly examples, not asserted free IDs in Davide's account. Real namespace selection remains a rollout decision. Do not mutate tracked `wrangler.json`.

Provide `npm run security:check -- [config-path] [production|staging]`, defaulting to wrangler.json/production. Pure validator + CLI should exit nonzero if required photo/private bindings absent or same bucket, site key empty/placeholder, rate-limit declaration invalid/missing, or Access config empty/placeholder. Staging validates its own non-inherited R2/vars/limiter and requires isolation from prod message bucket/namespace. Print field names and actionable errors, not values, tokens or message contents. It cannot prove a bucket is private or a remote secret exists: always list these as remaining live checks.

Use synthetic valid/invalid configs in tests, assert no files modified; partial staging, reordered bindings, custom unrelated binding, absent real file and invalid CLI environment have deterministic outcomes. Document sample invocation and expected current fail-closed configuration without changing any real Cloudflare settings.

- [x] **Step 6 — dependency remediation and final evidence.**

Refresh npm audit in the package network-enabled environment (escalate if necessary). Update minimally within compatible declared major versions to address the eight package entries. Use targeted updates/overrides only if normal compatible resolution cannot remove vulnerable transitives; document rationale and compatibility evidence. No `--force`, broad framework migration or unrelated packages. Exercise `sharp` compress/migrate tests, Wrangler dry-run if safe, and Vitest after updates. Save sanitized audit totals/packages and exact resolved direct versions in the report, not raw advisories repeated in chat. If no compatible fix exists, record scope/exposure/version and leave the item open rather than declaring clean.

Verification commands, from the personal worktree:

```bash
npm test
npm run build
npm audit --json
npm audit --omit=dev --json
terraform -chdir=infra fmt -check
terraform -chdir=infra test
npm run security:check
git diff --check
```

The preflight on real existing wrangler.json is expected to fail until protected rollout configuration is applied; tests must demonstrate it passes on valid synthetic production/staging files. Terraform uses mock providers; no real plan/apply against the account. If provider initialization is needed, use `terraform init -backend=false` only in the test folder and no real tfvars/state; record unavailable validation honestly. A dry-run uses only synthetic configuration/temporary output and never uploads.

- [x] **Step 7 — document rollout boundaries and commit the deliverable.**

Create `docs/security/r0-baseline.md` with implemented controls, upstream provenance, test/audit evidence, and a release checklist. Link it plus this plan from README; update R0 status in the new roadmap, distinguishing **local code complete** from **live rollout pending**. Record downstream-only mandatory protection and the generic changes to propose back to template later.

Rollout checklist must retain: actual private bucket provisioning/verification; optional staging and namespace choice; secret/sitekey configuration; dry preflight; backup/copy/read verification of existing messages; only then authorized public-object removal; staging contact/header/auth negative tests; production gate/rollback. Informativa/retention decisions and custom photo domain remain explicitly open, with no fabricated privacy policy. No fallback rollback to public message writes: if storage rollout fails, disable contact writes until repaired.

Make small logical commits on this feature branch after covering tests pass. Do not merge into the cumulative branch or push. Write report to the controller-provided report path with commits, RED/GREEN evidence, full verification commands/results, dependency audit totals and open rollout items. Return only DONE/DONE_WITH_CONCERNS/BLOCKED, commits and short test summary.
