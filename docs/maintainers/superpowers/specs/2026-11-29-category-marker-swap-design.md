# Changing the marker of a category

Short design, approved by Davide on 29/11/2026 (choice A).

## Why

A category's marker was chosen once, when the category was created. A site owner who wants
a new category with the red marker, already used by "Sport", had no way to move "Sport" to
another marker first. With 8 categories there is no free marker at all.

## What

- The category sheet, when editing, shows all 8 markers. The current one is selected.
- **Choice A:** a marker used by another category can be picked too. The two categories swap
  markers when the sheet is saved, in one save. Before saving, the sheet says so in a line
  ("Sport takes marker 3, Viaggi takes marker 1"). It works even with 8 categories.
- Rejected, B: only free markers. Simpler, but with 8 categories nothing could change
  without deleting one first.
- The publish list says "New marker: Sport" for a marker change, and "Category renamed"
  only when the title changed. A rename plus a new marker gives both lines.
- Address (slug) unchanged; data format, checks and limits unchanged (markers stay unique).

## Plan

1. `lib/categories.js`: `editCategory(category, { title, marker }, categories)` →
   `{ ok, categories }` (the whole new list, swap applied) or `{ ok: false, error }`.
   Replaces `renameCategory`. Tests in `categories.test.js`.
2. `draft-diff.js`: `category-renamed` only when the title changed; new
   `{ type: 'category-marker-changed', slug, title }`. Text `changeCategoryMarker`
   (en + it), wired in `PublishBar.describeChange`. Tests in `draft-diff.test.js` and
   `PublishBar.test.jsx`.
3. `CategorySheet` + `CategoriesScreen`: the 8 markers when editing, the swap line
   (`markerSwap`, en + it), save of the whole list. Tests in `CategoriesScreen.test.jsx`:
   change to a free marker; swap with another category; the swap line; 8 categories.
4. Checks: tests with both presets, lint, Prettier, build; browser look at the sheet.
