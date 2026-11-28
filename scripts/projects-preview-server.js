import path from 'node:path';
import { createServer as createNetServer } from 'node:net';
import { createServer } from 'vite';
import { loadDraftPreview } from '../custom/software/project-draft-preview.js';
import { injectPageMeta } from '../src/build/injectPageMeta.js';

const SOFTWARE_PATH_RE = /^\/software(?:\/([a-z0-9]+(?:-[a-z0-9]+)*))?\/?$/;
const PREVIEW_NAMESPACES = [
  '/generated/software/',
  '/projects/packlog/',
  '/projects/photo-portfolio-template/',
];

const PREVIEW_BANNER =
  '<div role="status" aria-label="Stato della preview" style="position:relative;z-index:0;margin-top:var(--nav-height,4rem);padding:12px 20px;background:#f6e7b5;color:#182f3f;text-align:center;font:600 14px/1.4 sans-serif">Bozza locale — contenuti e cover da approvare. Questa preview non pubblica i progetti.</div>';

function setHeader(response, name, value) {
  response.setHeader(name, value);
}

function sendJson(response, statusCode, payload) {
  const body = Buffer.from(JSON.stringify(payload));
  response.statusCode = statusCode;
  setHeader(response, 'Content-Type', 'application/json; charset=utf-8');
  setHeader(response, 'Content-Length', String(body.length));
  response.end(body);
}

function rawPathFromUrl(requestUrl) {
  if (typeof requestUrl !== 'string') return null;
  const queryIndex = requestUrl.indexOf('?');
  const raw = queryIndex === -1 ? requestUrl : requestUrl.slice(0, queryIndex);
  return raw.startsWith('/') ? raw : null;
}

function isPreviewNamespace(urlPath) {
  return PREVIEW_NAMESPACES.some(prefix => urlPath.startsWith(prefix));
}

function htmlPath(originalUrl, fallbackPath) {
  const rawUrl = originalUrl ?? fallbackPath;
  try {
    return new URL(rawUrl, 'http://127.0.0.1').pathname;
  } catch {
    return '';
  }
}

/** Reserve and release an ephemeral loopback port for Vite, which normalizes port 0 to 5173. */
function availableLoopbackPort() {
  return new Promise((resolve, reject) => {
    const reservation = createNetServer();
    reservation.once('error', reject);
    reservation.listen(0, '127.0.0.1', () => {
      const address = reservation.address();
      const port = typeof address === 'object' && address ? address.port : null;
      reservation.close(error => {
        if (error) reject(error);
        else if (!Number.isInteger(port) || port < 1)
          reject(new Error('Could not reserve an ephemeral loopback port'));
        else resolve(port);
      });
    });
  });
}

function transformSoftwareShell(html, context, projectsBySlug) {
  const pathname = htmlPath(context?.originalUrl, context?.path);
  const match = SOFTWARE_PATH_RE.exec(pathname);
  if (!match) return html;

  let output = html;
  if (match[1]) {
    const project = projectsBySlug.get(match[1]);
    output = injectPageMeta(
      html,
      project
        ? {
            PAGE_TITLE: project.title,
            PAGE_DESCRIPTION: project.summary,
            PAGE_IMAGE: project.cover,
            PAGE_URL: '',
            PAGE_SLUG: project.slug,
          }
        : {
            PAGE_TITLE: 'Preview progetto',
            PAGE_DESCRIPTION: '',
            PAGE_IMAGE: '',
            PAGE_URL: '',
            PAGE_SLUG: '',
          },
    );
    output = output.replace(/\s*<link\b(?=[^>]*\brel=["']canonical["'])[^>]*\/?\s*>/i, '');
  }

  if (!/<meta\s+name=["']robots["']/i.test(output)) {
    output = output.replace(/<head([^>]*)>/i, '$&<meta name="robots" content="noindex, nofollow" />');
  }
  if (!output.includes('aria-label="Stato della preview"')) {
    output = output.replace(/<body([^>]*)>/i, `$&${PREVIEW_BANNER}`);
  }
  return output;
}

/** A Vite plugin that serves only the in-memory draft catalog in this process. */
export function createDraftPreviewPlugin(catalog) {
  const resources = catalog?.resources;
  const projectsBySlug = new Map((catalog?.projects ?? []).map(project => [project.slug, project]));
  if (!(resources instanceof Map)) throw new TypeError('draft preview catalog must contain a resources Map');

  return {
    name: 'projects-draft-preview',
    apply: 'serve',
    enforce: 'pre',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        setHeader(response, 'X-Robots-Tag', 'noindex, nofollow');
        setHeader(response, 'Cache-Control', 'no-store');

        const rawPath = rawPathFromUrl(request.url);
        if (!rawPath) {
          next();
          return;
        }

        const resource = resources.get(rawPath);
        if (resource) {
          const method = (request.method ?? 'GET').toUpperCase();
          if (method !== 'GET' && method !== 'HEAD') {
            setHeader(response, 'Allow', 'GET, HEAD');
            sendJson(response, 405, { error: 'Method not allowed' });
            return;
          }
          response.statusCode = 200;
          setHeader(response, 'Content-Type', resource.contentType);
          const body = Buffer.isBuffer(resource.body) ? resource.body : Buffer.from(String(resource.body));
          setHeader(response, 'Content-Length', String(body.length));
          response.end(method === 'HEAD' ? undefined : body);
          return;
        }

        if (isPreviewNamespace(rawPath)) {
          sendJson(response, 404, { error: 'Preview resource not found' });
          return;
        }
        next();
      });
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, context) {
        return transformSoftwareShell(html, context, projectsBySlug);
      },
    },
  };
}

/** Construct a Vite dev server with the isolated draft overlay; does not listen. */
export async function createProjectsPreviewServer({
  root,
  port = 4175,
  createServerImpl = createServer,
  extraPlugins = [],
} = {}) {
  if (typeof root !== 'string' || !root.trim()) throw new TypeError('root must be a non-empty path');
  if (!Number.isInteger(port) || port < 0 || port > 65535)
    throw new TypeError('port must be an integer from 0 to 65535');
  const serverPort = port === 0 ? await availableLoopbackPort() : port;
  const projectRoot = path.resolve(root);
  const catalog = await loadDraftPreview({
    draftDir: path.join(projectRoot, 'docs/drafts/software-projects'),
  });
  return createServerImpl({
    root: projectRoot,
    configFile: path.join(projectRoot, 'vite.config.js'),
    plugins: [createDraftPreviewPlugin(catalog), ...extraPlugins],
    server: {
      host: '127.0.0.1',
      port: serverPort,
      strictPort: true,
      open: false,
      fs: { strict: true },
      // Vite's HTML/static sender can replace middleware headers; apply these
      // globally to this preview-only server as well as in the overlay middleware.
      headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
    },
  });
}

/** Start a constructed Vite server and install single-shot shutdown handlers. */
export async function runProjectsPreview({
  createServer: createServerImpl,
  log = console.log,
  registerSignal = (signal, handler) => process.once(signal, handler),
} = {}) {
  if (typeof createServerImpl !== 'function') throw new TypeError('createServer must be a function');
  const server = await createServerImpl();
  let closePromise;
  const close = () => {
    closePromise ??= Promise.resolve().then(() => server.close());
    return closePromise;
  };

  try {
    await server.listen();
  } catch (error) {
    await close().catch(() => {});
    throw error;
  }

  registerSignal('SIGINT', close);
  registerSignal('SIGTERM', close);
  log('Preview bozze disponibile solo in locale:');
  log('http://127.0.0.1:4175/software');
  log('http://127.0.0.1:4175/software/packlog');
  log('http://127.0.0.1:4175/software/photo-portfolio-template');
  return { server, close };
}
