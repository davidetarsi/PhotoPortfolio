# Pages — adding your own pages

`custom/pages.config.js` declares pages the template does not have. Two kinds:

| Kind | Declaration | Built file | Address |
|---|---|---|---|
| single | `{ path: '/archive', html: 'custom/pages/archive.html' }` | `dist/archive.html` | `/archive` |
| collection | `{ path: '/projects/:slug', html: 'custom/pages/project.html', entries }` | `dist/projects/<slug>.html`, one per entry | `/projects/<slug>` |

A single page can also set `image`, the picture shown when its link is shared: `{ path: '/archive', html: 'custom/pages/archive.html', image: '/og/archive.jpg' }`. Use a path on your site (a file under `public/`) or an `https://` URL. With `PUBLIC_SITE_ORIGIN` set, the build writes it as an absolute `og:image` in place of the one in the HTML; without it, a site path stays relative. Collections take no `image`: each entry has its own.

A page can set `renderBlocking: true`: the browser then shows it only once its script has run, instead of an empty page first (`blocking="render"` on the script; browsers that do not know it ignore it). Use it only for a page whose script draws at once, without waiting for the network. Write the option here: Vite drops the attribute from the HTML.

`entries` is an array, or a function (also async) returning one, of `{ slug, title, description?, image? }`. It runs at build time in Node: read your content from the repo, for example a JSON file under `custom/content/`.

## Paths

- One or two segments of lowercase letters, digits and dashes. A collection is exactly `/<prefix>/:slug`.
- Not `/`: the home page is the `landing` slot.
- Not a first segment the template uses: `about`, `admin`, `album`, `api`, `assets`, `index`.
- Every path and every HTML file only once. A two-segment single page cannot live under a collection prefix.
- The bare prefix of a collection (`/projects`) is not a page: without a single page declared there, it reaches the album page and answers "album not found". Declare `{ path: '/projects', html: … }` to give it an index.

A wrong declaration stops `npm run dev`, `npm test` and `npm run build` with a message that starts with `custom/pages.config.js:`.

## The HTML

Files live under `custom/pages/`. Like every page they get `{{SITE_NAME}}`, `{{SITE_BIO}}`, `{{SITE_LANG}}`, `{{SITE_IMAGE}}`. Collection entries also get:

| Placeholder | Value |
|---|---|
| `{{PAGE_TITLE}}` | entry `title` |
| `{{PAGE_DESCRIPTION}}` | entry `description`, or empty |
| `{{PAGE_IMAGE}}` | entry `image`, or empty |
| `{{PAGE_URL}}` | `/<prefix>/<slug>` |
| `{{PAGE_SLUG}}` | entry `slug` |

Values are HTML-escaped. A `<meta>` whose `content` ends up empty is removed. In `npm run dev` the placeholders stay visible: they are filled by the build.

No inline `<script>` or `<style>`: the Content Security Policy blocks them. Use `<script type="module" src="/custom/pages/….js">`.

The build adds the Google Fonts links from `theme/fonts.js` to your pages too: do not copy them into your HTML.

## The script

Import only from `/src/api/`: `/src/api/index.js` for data, slots and `slugFromPath`, and `/src/api/base.css` for the template's base styles. `custom.example/pages/` shows a single page and a collection, with a small helper that mounts nav and footer through `slot`. `slugFromPath('/projects/:slug', location.pathname)` returns the current entry's slug, or `null`.

If `custom/theme.css` exists, it is linked on your pages too.

## Where they are served

They are static files: Cloudflare serves them before the Worker runs, so the Worker needs no change. `/archive/` and `/archive.html` redirect to `/archive`.

## Name and bio from the dashboard

`{{SITE_NAME}}` and `{{SITE_BIO}}` are filled at build time from `config/site.config.js`. For a single page you can make the head follow the name and bio saved from the dashboard instead, so a shared link shows them as soon as they are published:

1. Write them in the head as usual: `<title>`, `<meta name="description">`, `og:title`, `og:description`. Each of these that uses `{{SITE_NAME}}` or `{{SITE_BIO}}`, and no other placeholder, is listed by the build in `dist/page-heads.json`.
2. In `wrangler.json`, let the Worker see the page before Cloudflare serves it:

   ```json
   "assets": { "directory": "./dist", "binding": "ASSETS", "run_worker_first": ["/archive"] }
   ```

The Worker then rewrites those texts on every visit, with the name and bio of `site.json`. Without a valid `site.json` the page is served as built. A page not listed in `run_worker_first` stays static and keeps the build's texts. The share image (`image`) and the body of the page do not change: the page's own script reads the live data as before.

Each listed page costs one Worker request and one R2 read per visit.

## Albums and pages

The dashboard refuses to create an album whose slug is the first segment of one of your pages. An album created by hand in `albums.json` with such a slug is shadowed: the page wins.
