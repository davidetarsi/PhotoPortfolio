# Dashboard Extensions Implementation Plan

**Goal:** let a fork add its own content, with photos, to the dashboard, the draft and "Publish",
from `custom/`, without editing template files.

**Architecture:** the Worker becomes `createWorker({ collections })`; a fork with collections points
`main` in `wrangler.json` at its own `custom/worker.js`. The dashboard reads an optional
`custom/dashboard.jsx` with its areas (sections, routes, a panel for the Site screen). Screens in
`custom/` import only `src/dashboard/extension.js`.

**Tech stack:** Cloudflare Workers, R2, React 19, React Router 7, TanStack Query 5, Vitest.

**Spec:** agreed in the fork that asked for it; the contract is in `docs/dashboard-extensions.md`.

## Global constraints

- Without `custom/worker.js` and `custom/dashboard.jsx` nothing changes: existing tests pass as they are.
- The template never names a fork's content: only "collections" and "areas".
- No operation on a collection deletes a photo of an album, or the other way round.
- Admin routes stay behind `verifyAccessJwt` and the cross-site check.
- Photos: WebP only, at most `MAX_PHOTO_BYTES`, never over a published name.

## Review focus

- A publication stopped half-way, then discarded: published collection photos stay.
- A document saved under older, looser rules: publishing says so and changes nothing.
- A broken stored document: the dashboard shows an error and cannot save over it.
- Two quick changes to one document: none is lost.
- An upload that ends after its screen is closed, or after its item is deleted.

## Task 1: collections in the Worker

**Files:** `src/worker/collections.js` (new), `draft-store.js`, `draft-diff.js`, `publish.js`,
`draft-routes.js`, `admin-routes.js`, `data-routes.js`, `create-worker.js` (new), `src/worker.js`,
with their tests.

**Produces:** `createWorker({ collections = [] })`; collection =
`{ name, empty, validate(doc), photos(doc) → [{slug, name}], diff(before, after) → [{type, slug?, title?}] }`;
routes `GET|PUT /api/admin/draft/collections/:name`,
`PUT|GET|DELETE /api/admin/staging/collections/:name/:slug/:photo`,
`GET /api/admin/preview/photo/collections/:name/:slug/:photo`, `GET /api/data/collections/:name`.

- [x] Failing tests: definitions checked at start; routes; publish in steps, resume, delete, invalid
      document; discard after an interruption; diff; public read
- [x] Implement; full suite green; commit

## Task 2: areas and collections in the dashboard

**Files:** `src/dashboard/lib/extensions.js`, `src/dashboard/api/collections.jsx`,
`src/dashboard/extension.js` (new); `App.jsx`, `app.css`, `api/drafts.jsx`, `Icon.jsx`,
`PublishBar.jsx`, `SiteScreen.jsx`, with their tests.

**Produces:** `useCollection(name) → { doc, setDoc(next, options), isPending, isError }`;
`useCollectionUpload(name) → { uploading, upload({ slug, files, onUploaded }) }`;
`collectionPhotoSrc(name, slug, photo)`; `removeStagedPhoto(name, slug, photo)`.

- [x] Failing tests: no switch without areas; the switch; shared sections keep the area; queue, overlay
      and quick changes; upload names, failures, unmounted screens; publish bar texts and preview
- [x] Implement; full suite green; commit

## Task 3: documentation and example

**Files:** `docs/dashboard-extensions.md` (new), `docs/slots.md`, `CUSTOMIZING.md`,
`custom.example/README.md`. The example lives in the guide, not in `custom.example/`: there it would
add an area to every fork that copies the folder.

- [x] Write; `lint`, `format:check`, `test`, `build` green; commit; PR to `main`
