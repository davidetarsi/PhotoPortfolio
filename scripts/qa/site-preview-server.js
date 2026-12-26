import path from 'node:path';
import { createServer as createNetServer } from 'node:net';
import { createServer } from 'vite';

// The Worker serves a project's address with the page of the board: Vite's server alone does not.
const PROJECT_RE = /^\/software\/[a-z0-9][a-z0-9-]*\/?$/;

/** Serves /software/<name> with the software page, as the Worker does (custom/worker.js). */
export function createProjectAddressPlugin() {
  return {
    name: 'site-preview-project-addresses',
    apply: 'serve',
    enforce: 'pre',
    configureServer(server) {
      server.middlewares.use((request, _response, next) => {
        const url = new URL(request.url ?? '/', 'http://127.0.0.1');
        if (PROJECT_RE.test(url.pathname)) request.url = `/custom/pages/software.html${url.search}`;
        next();
      });
    },
  };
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

/**
 * The site on a Vite server that only this computer can reach, for the QA and the local
 * previews; it does not listen yet.
 * @param {object} options
 * @param {string} options.root - The repository.
 * @param {number} [options.port] - 0 for any free port.
 * @param {Array} [options.extraPlugins] - Vite plugins, such as the synthetic APIs.
 * @param {Function} [options.createServerImpl]
 */
export async function createSitePreviewServer({
  root,
  port = 0,
  extraPlugins = [],
  createServerImpl = createServer,
} = {}) {
  if (typeof root !== 'string' || !root.trim()) throw new TypeError('root must be a non-empty path');
  if (!Number.isInteger(port) || port < 0 || port > 65535)
    throw new TypeError('port must be an integer from 0 to 65535');
  const projectRoot = path.resolve(root);
  return createServerImpl({
    root: projectRoot,
    configFile: path.join(projectRoot, 'vite.config.js'),
    plugins: [createProjectAddressPlugin(), ...extraPlugins],
    server: {
      host: '127.0.0.1',
      port: port === 0 ? await availableLoopbackPort() : port,
      strictPort: true,
      open: false,
      fs: { strict: true },
      headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
    },
  });
}
