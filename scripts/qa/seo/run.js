import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { lstat, mkdir, open, readFile, realpath } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleSitemapRequest } from '../../../src/worker/sitemap.js';
import { albumMeta, rewriteHead } from '../../../src/worker/page-meta.js';
import { validatePublicSiteOrigin } from '../../../src/shared/public-site-origin.js';
import { inspectSeoDocument, inspectSitemap } from './checks.js';
import { importQualityEnvelope } from '../quality/import-envelope.js';
import { buildQualityReport } from '../quality/model.js';
import { writeQualityReport } from '../quality/report.js';
import { runChild } from '../pipeline/process.js';

const moduleRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const ROUTES = [
  { route: '/', file: 'index.html' },
  { route: '/software', file: 'software.html' },
  { route: '/about', file: 'about.html' },
  { route: '/fotografia', file: 'fotografia.html' },
];
const FIXTURE_ORIGIN = 'https://portfolio.example';
const FIXTURE_PROJECTS = [
  {
    title: 'Fixture project',
    slug: 'fixture-project',
    summary: 'Local synthetic route contract',
    status: 'completed',
    featured: false,
    order: 1,
    cover: '/projects/fixture-project/cover.webp',
    technologies: ['Test'],
  },
];
const FIXTURE_ALBUMS = {
  albums: [{ slug: 'sport', title: 'Sport', description: 'Galleria di prova', coverName: null }],
};
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const hash = value => createHash('sha256').update(value).digest('hex');

function gitState(root, outDir) {
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  const status = execFileSync('git', ['status', '--porcelain', '-z', '--untracked-files=all'], {
    cwd: root,
    encoding: 'utf8',
  });
  const relativeOutput = path.relative(root, outDir).split(path.sep).join('/');
  const dirty = status
    .split('\0')
    .filter(Boolean)
    .map(entry => entry.slice(3))
    .filter(file => file !== relativeOutput && !file.startsWith(`${relativeOutput}/`));
  return { sha, clean: dirty.length === 0 };
}

async function writePrivateFile(outDir, relativePath, contents) {
  const target = path.join(outDir, relativePath);
  await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
  const handle = await open(target, 'wx', 0o600);
  try {
    await handle.writeFile(contents);
    await handle.chmod(0o600);
  } finally {
    await handle.close();
  }
}

async function assertOutput(root, outDir) {
  const relative = path.relative(root, outDir);
  if (!relative || relative.startsWith(`..${path.sep}`) || relative === '..' || path.isAbsolute(relative))
    throw new TypeError('QX5 output must be a new directory inside the repository');
  let current = root;
  for (const part of relative.split(path.sep)) {
    current = path.join(current, part);
    try {
      const info = await lstat(current);
      if (info.isSymbolicLink()) throw new Error('QX5 output path contains a symlink');
      if (current === outDir) throw new Error('QX5 output directory must be new');
      if (!info.isDirectory()) throw new Error('QX5 output ancestor is not a directory');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  await mkdir(outDir, { recursive: true, mode: 0o700 });
  const info = await lstat(outDir);
  if (!info.isDirectory() || (info.mode & 0o077) !== 0 || (await realpath(outDir)) !== outDir)
    throw new Error('QX5 output must be a canonical private directory');
}

function obs(checkId, status, reason = null, evidencePaths = [], metrics = null) {
  return { checkId, engine: 'node-vitest', status, reason, evidencePaths, metrics };
}

async function expectedEnvironment(root, seoCatalog, fixtureDigest) {
  const readVersion = async name => {
    try {
      return JSON.parse(await readFile(path.join(root, 'node_modules', name, 'package.json'), 'utf8'))
        .version;
    } catch {
      return null;
    }
  };
  return {
    os: os.platform(),
    arch: os.arch(),
    node: process.version,
    engineVersions: { node: process.version },
    viewportPolicy: 'Not applicable to static document inspection',
    fontPolicy: 'Not inspected; no rendered layout claim',
    fixtureDigest,
    buildMode: 'fresh-vite-production-build',
    cachePolicy: 'new private output directory; no dist reuse',
    toolVersions: { vite: await readVersion('vite'), jsdom: await readVersion('jsdom') },
    catalogDigest: hash(JSON.stringify(seoCatalog)),
  };
}

async function readBuiltHtml(buildDir, file) {
  const target = path.join(buildDir, file);
  try {
    const info = await lstat(target);
    if (!info.isFile() || info.isSymbolicLink() || (await realpath(target)) !== target) return null;
    return await readFile(target, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function workerSitemapContract(origin) {
  const request = new Request(`${FIXTURE_ORIGIN}/sitemap.xml`);
  const assets = {
    async fetch(url) {
      if (new URL(url).pathname !== '/sitemap-paths.json') return new Response('', { status: 404 });
      // What the build writes for this site (src/build/sitemapPaths.js), with the fixture projects.
      const paths = [
        '/',
        '/about',
        '/fotografia',
        '/software',
        ...FIXTURE_PROJECTS.map(({ slug }) => `/software/${slug}`),
      ];
      return new Response(JSON.stringify({ paths, reserved: ['fotografia', 'software'] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  };
  const bucket = {
    async get(key) {
      return key === '_data/albums.json' ? { json: async () => FIXTURE_ALBUMS } : null;
    },
  };
  const response = await handleSitemapRequest(request, {
    PUBLIC_SITE_ORIGIN: origin,
    ASSETS: assets,
    BUCKET: bucket,
  });
  return {
    status: response.status,
    cacheControl: response.headers.get('Cache-Control'),
    xml: await response.text(),
  };
}

function albumHeadContract(html) {
  const sourceHead = html.match(/<head\b[\s\S]*?<\/head>/i)?.[0];
  if (!sourceHead)
    return {
      observation: obs(
        'seo.album-head.contract',
        'UNVERIFIED',
        'Fresh production album template has no head element',
      ),
      html: null,
    };
  const meta = albumMeta({
    site: { name: 'Fixture', bio: 'Fixture bio', hero: null },
    album: { slug: 'sport', title: 'Sport', description: 'Galleria di prova', coverName: null },
    r2PublicUrl: '',
    url: new URL('https://request.invalid/sport'),
    origin: FIXTURE_ORIGIN,
  });
  const rewritten = rewriteHead(`<html>${sourceHead}<body></body></html>`, meta);
  const checks = inspectSeoDocument({
    html: rewritten,
    route: '/sport',
    origin: FIXTURE_ORIGIN,
    expectedRoutes: ['/sport'],
  });
  const required = ['seo.sport.title', 'seo.sport.description', 'seo.sport.canonical', 'seo.sport.og-url'];
  const states = checks.filter(item => required.includes(item.checkId));
  if (states.length !== required.length || states.some(item => item.status !== 'PASS'))
    return {
      observation: obs(
        'seo.album-head.contract',
        'FAIL',
        'Synthetic album head failed title, description, canonical, or Open Graph checks',
      ),
      html: rewritten,
    };
  return {
    observation: obs('seo.album-head.contract', 'PASS', null, ['worker-contracts/album-head.html'], {
      origin: 'synthetic fixture only',
      htmlScope: 'Worker rewriteHead output',
    }),
    html: rewritten,
  };
}

async function writeReview(
  outDir,
  { envelope, quality, originConfigured, buildOutcome, routes, projectsEmpty, duplicateTitleRoutes },
) {
  const blocked = envelope.observations.filter(item => item.status === 'BLOCKED').length;
  const unverified = envelope.observations.filter(item => item.status === 'UNVERIFIED').length;
  const text = [
    '# QX5 — Revisione SEO tecnica',
    '',
    `- SHA: \`${envelope.sha}\``,
    `- Copertura: **${quality.coverageStatus}**`,
    `- Origine canonica: ${originConfigured ? 'configurata e validata' : 'assente; solo i controlli dipendenti sono BLOCKED'}`,
    `- Build: ${buildOutcome}`,
    `- Controlli BLOCKED: ${blocked}; UNVERIFIED: ${unverified}`,
    '- Envelope importabile: `envelope.json` (SHA e ambiente verificati prima dell’importazione delle osservazioni).',
    '- Evidenze sintetiche Worker: `worker-contracts/sitemap.xml`, `worker-contracts/album-head.html`, `worker-contracts/contracts.json`.',
    '',
    '## Ambito e limiti',
    '',
    'Le verifiche HTML usano l’HTML iniziale della build Vite. JSDOM mantiene l’esecuzione JavaScript disattivata: questo report non certifica metadata aggiunti dopo l’hydration React né il DOM renderizzato.',
    'La sitemap e la riscrittura head degli album sono state esercitate sul Worker reale con dati e origine sintetici; il PASS del contratto non attesta le risorse o gli album effettivi in R2. L’assenza di sitemap.xml in dist non è considerata prova di endpoint assente.',
    `Rotte HTML richieste: ${routes.map(item => `\`${item.route}\``).join(', ')}. ${projectsEmpty ? 'content/projects è vuota: /software/packlog non viene emessa né verificata; la copertura è limitata.' : ''}`,
    duplicateTitleRoutes.length
      ? `Titoli uguali tra pagine (${duplicateTitleRoutes.join(', ')}): raccomandazione editoriale per revisione umana; non è un errore automatico.`
      : 'Non sono stati rilevati titoli identici tra le pagine statiche presenti; questa comparazione non certifica qualità editoriale.',
    'Link esterni sono solo registrati, mai richiesti. Senza un manifesto completo, destinazioni interne potenzialmente dinamiche restano UNVERIFIED. Description, alt e testi vanno anche valutati da una persona per pertinenza; JSON-LD valido sintatticamente non certifica correttezza semantica.',
    'Il report è diagnostico: non misura indicizzazione, ranking, impression o traffico e non modifica metadata o contenuti.',
    '',
  ].join('\n');
  const handle = await open(path.join(outDir, 'seo-review.md'), 'wx', 0o600);
  try {
    await handle.writeFile(text);
    await handle.chmod(0o600);
  } finally {
    await handle.close();
  }
}

export async function runSeo({
  root = moduleRoot,
  outDir,
  sha,
  origin = null,
  catalog = null,
  gitReader = gitState,
  runChildImpl = runChild,
  timeoutMs = 600_000,
} = {}) {
  if (typeof outDir !== 'string' || !outDir.trim()) throw new TypeError('A new output directory is required');
  const inputRoot = path.resolve(root);
  const inputOutDir = path.resolve(outDir);
  const relativeOutput = path.relative(inputRoot, inputOutDir);
  root = await realpath(inputRoot);
  outDir = path.join(root, relativeOutput);
  if (typeof sha !== 'string' || !/^[a-f0-9]{40,64}$/i.test(sha))
    throw new TypeError('A verified Git SHA is required');
  const before = await gitReader(root, outDir);
  if (!before || before.sha !== sha || before.clean !== true)
    throw new Error('QX5 requires the requested HEAD SHA and a clean source tree before build');
  await assertOutput(root, outDir);
  const catalogInput =
    catalog ?? JSON.parse(await readFile(path.join(root, 'docs/qa/quality-catalog.json'), 'utf8'));
  if (!object(catalogInput) || !Array.isArray(catalogInput.checks))
    throw new TypeError('QX5 coverage catalog is malformed');
  const seoCatalog = { schemaVersion: 1, checks: catalogInput.checks.filter(check => check.area === 'seo') };
  if (!seoCatalog.checks.length) throw new TypeError('QX5 requires SEO checks in the coverage catalog');
  const outputBuild = path.join(outDir, 'production-build');
  const childEnv = { ...process.env };
  if (origin === null || origin === '') delete childEnv.PUBLIC_SITE_ORIGIN;
  else childEnv.PUBLIC_SITE_ORIGIN = origin;
  const buildResult = await runChildImpl({
    argv: [
      'npm',
      'run',
      'build',
      '--',
      '--config',
      path.join(root, 'vite.config.js'),
      '--outDir',
      outputBuild,
      '--emptyOutDir',
    ],
    cwd: root,
    env: childEnv,
    timeoutMs,
    killGraceMs: 1000,
  });
  const after = await gitReader(root, outDir);
  const sourceStable = after?.sha === sha && after?.clean === true;
  const buildOk = buildResult?.exitCode === 0 && !buildResult?.timedOut && sourceStable;
  const fixtureDigest = hash(
    JSON.stringify({ albums: FIXTURE_ALBUMS, projects: FIXTURE_PROJECTS, origin: FIXTURE_ORIGIN }),
  );
  const environment = await expectedEnvironment(root, seoCatalog, fixtureDigest);
  const observations = [];
  const observedTitles = new Map();
  for (const item of ROUTES) {
    const html = buildOk ? await readBuiltHtml(outputBuild, item.file) : null;
    const routeKey = item.route === '/' ? 'home' : item.route.slice(1);
    if (!html) {
      for (const check of seoCatalog.checks.filter(check => check.route === item.route)) {
        if (check.engines.includes('node-vitest'))
          observations.push(
            obs(
              check.id,
              'UNVERIFIED',
              buildOk
                ? `Fresh build route is missing: ${item.file}`
                : 'Fresh build or clean SHA verification did not complete',
            ),
          );
      }
      continue;
    }
    const checked = inspectSeoDocument({
      html,
      route: item.route,
      origin,
      expectedRoutes: { routes: ROUTES.map(route => route.route), complete: false },
    });
    for (const result of checked) {
      if (result.checkId === `seo.${routeKey}.title` && result.status === 'PASS') {
        const routeList = observedTitles.get(result.metrics.title) ?? [];
        routeList.push(item.route);
        observedTitles.set(result.metrics.title, routeList);
      }
      result.evidencePaths = [`production-build/${item.file}`];
      observations.push(result);
    }
  }

  const sitemapOrigin = await workerSitemapContract(FIXTURE_ORIGIN);
  const sitemapCheck =
    sitemapOrigin.status === 200
      ? inspectSitemap({
          xml: sitemapOrigin.xml,
          origin: FIXTURE_ORIGIN,
          expectedRoutes: ['/', '/about', '/software', '/fotografia', '/software/fixture-project', '/sport'],
        })[0]
      : obs('sitemap-public-routes', 'FAIL', 'Synthetic Worker sitemap endpoint did not return HTTP 200');
  await writePrivateFile(outDir, 'worker-contracts/sitemap.xml', sitemapOrigin.xml);
  observations.push(
    obs('sitemap-public-routes', sitemapCheck.status, sitemapCheck.reason, ['worker-contracts/sitemap.xml'], {
      source: 'synthetic Worker fixture',
      urls: sitemapCheck.metrics?.routes?.length ?? null,
    }),
  );
  const blockedResponse = await workerSitemapContract(null);
  const missingOriginPass = blockedResponse.status === 503 && blockedResponse.cacheControl === 'no-store';
  observations.push(
    obs(
      'sitemap-origin-blocked',
      missingOriginPass ? 'PASS' : 'FAIL',
      missingOriginPass ? null : 'Missing origin must return HTTP 503 with Cache-Control: no-store',
      ['worker-contracts/contracts.json'],
      { status: blockedResponse.status, cacheControl: blockedResponse.cacheControl },
    ),
  );
  const emptyData = { ...FIXTURE_ALBUMS, albums: [] };
  const emptyWorker = await handleSitemapRequest(new Request(`${FIXTURE_ORIGIN}/sitemap.xml`), {
    PUBLIC_SITE_ORIGIN: FIXTURE_ORIGIN,
    // No published project: the build lists only the four static routes.
    ASSETS: {
      async fetch() {
        return new Response(
          JSON.stringify({
            paths: ['/', '/about', '/fotografia', '/software'],
            reserved: ['fotografia', 'software'],
          }),
          { headers: { 'Content-Type': 'application/json' } },
        );
      },
    },
    BUCKET: {
      async get() {
        return { json: async () => emptyData };
      },
    },
  });
  const emptyXml = await emptyWorker.text();
  const emptyRoutes = inspectSitemap({
    xml: emptyXml,
    origin: FIXTURE_ORIGIN,
    expectedRoutes: ['/', '/about', '/software', '/fotografia'],
  })[0];
  await writePrivateFile(outDir, 'worker-contracts/empty-index-sitemap.xml', emptyXml);
  observations.push(
    obs(
      'sitemap-empty-index',
      emptyWorker.status === 200 && emptyRoutes.status === 'PASS' ? 'PASS' : 'FAIL',
      emptyWorker.status === 200 && emptyRoutes.status === 'PASS'
        ? null
        : 'Empty synthetic Worker indexes did not return the four static routes',
      ['worker-contracts/empty-index-sitemap.xml'],
    ),
  );

  const albumHtml = buildOk ? await readBuiltHtml(outputBuild, 'album.html') : null;
  const albumResult = albumHtml
    ? albumHeadContract(albumHtml)
    : {
        observation: obs(
          'seo.album-head.contract',
          'UNVERIFIED',
          'Fresh production album template is missing',
        ),
        html: null,
      };
  if (albumResult.html) await writePrivateFile(outDir, 'worker-contracts/album-head.html', albumResult.html);
  observations.push(albumResult.observation);
  const effectiveOrigin = (() => {
    try {
      return validatePublicSiteOrigin(origin);
    } catch {
      return null;
    }
  })();
  const runtimeStatus = effectiveOrigin ? 'UNVERIFIED' : 'BLOCKED';
  observations.push(
    obs(
      'seo.sitemap.runtime',
      runtimeStatus,
      effectiveOrigin
        ? 'The configured origin is valid, but real Worker/R2 bindings were not contacted'
        : 'PUBLIC_SITE_ORIGIN is missing or invalid; sitemap runtime origin cannot be verified',
      ['worker-contracts/contracts.json'],
    ),
  );
  const contracts = {
    syntheticOrigin: FIXTURE_ORIGIN,
    sitemap: {
      status: sitemapOrigin.status,
      inspection: sitemapCheck.status,
      urls: sitemapCheck.metrics?.routes ?? [],
    },
    missingOrigin: { status: blockedResponse.status, cacheControl: blockedResponse.cacheControl },
    emptyIndexes: { status: emptyWorker.status, inspection: emptyRoutes.status },
    albumHead: { status: albumResult.observation.status, reason: albumResult.observation.reason },
    effectiveOrigin: effectiveOrigin
      ? 'valid origin supplied; actual bindings not contacted'
      : 'missing or invalid',
  };
  await writePrivateFile(
    outDir,
    'worker-contracts/contracts.json',
    `${JSON.stringify(contracts, null, 2)}\n`,
  );
  const envelope = { schemaVersion: 1, sha, environment, observations };
  const imported = importQualityEnvelope({ envelope, expectedSha: sha, expectedEnvironment: environment });
  const validatedEnvelope = { ...envelope, observations: imported };
  const manifest = { runId: randomUUID(), sha, status: buildOk ? 'PASS' : 'UNVERIFIED' };
  const quality = buildQualityReport({ manifest, catalog: seoCatalog, observations: imported, environment });
  await writePrivateFile(outDir, 'envelope.json', `${JSON.stringify(validatedEnvelope, null, 2)}\n`);
  await writeQualityReport({ quality, outDir });
  const projectDirectory = path.join(root, 'content/projects');
  let projectsEmpty = false;
  try {
    const { readdir } = await import('node:fs/promises');
    projectsEmpty = (await readdir(projectDirectory)).every(file => file === '.gitkeep');
  } catch {
    /* report only */
  }
  const duplicateTitleRoutes = [...observedTitles.values()].filter(routes => routes.length > 1).flat();
  let originConfigured = false;
  try {
    originConfigured = Boolean(validatePublicSiteOrigin(origin));
  } catch {
    /* invalid origin stays unconfigured */
  }
  await writeReview(outDir, {
    envelope,
    quality,
    originConfigured,
    buildOutcome: buildOk
      ? 'success with verified clean HEAD before and after'
      : buildResult?.timedOut
        ? 'timeout; no PASS inferred'
        : `UNVERIFIED (exit ${buildResult?.exitCode ?? 'unknown'} or source changed)`,
    routes: ROUTES,
    projectsEmpty,
    duplicateTitleRoutes,
  });
  return envelope;
}

export async function runSeoCli({
  args,
  root = moduleRoot,
  env = process.env,
  runSeoImpl = runSeo,
  gitReader = gitState,
  writeOutput = value => process.stdout.write(value),
} = {}) {
  args ??= process.argv.slice(2);
  if (!Array.isArray(args)) throw new TypeError('QX5 CLI arguments must be a string array');
  let outputValue = null;
  let originValue = null;
  for (let index = 0; index < args.length; index += 1) {
    const flag = args[index];
    if (flag !== '--out' && flag !== '--origin') throw new Error(`Unknown QX5 option: ${flag}`);
    const value = args[index + 1];
    if (typeof value !== 'string' || !value.trim() || value.startsWith('--'))
      throw new Error(`${flag} requires a value`);
    if (flag === '--out') {
      if (outputValue !== null) throw new Error('--out may be specified only once');
      outputValue = value;
    } else {
      if (originValue !== null) throw new Error('--origin may be specified only once');
      originValue = value;
    }
    index += 1;
  }
  if (outputValue === null)
    throw new Error('Usage: npm run qa:seo -- --out <new-private-directory> [--origin <public-origin>]');
  root = await realpath(path.resolve(root));
  const outDir = path.resolve(root, outputValue);
  const relativeOutput = path.relative(root, outDir);
  if (
    !relativeOutput ||
    relativeOutput.startsWith(`..${path.sep}`) ||
    relativeOutput === '..' ||
    path.isAbsolute(relativeOutput)
  )
    throw new TypeError('QX5 output must stay inside the repository');
  const state = await gitReader(root, outDir);
  if (!state || typeof state.sha !== 'string') throw new Error('Unable to verify Git SHA for QX5');
  const origin = originValue ?? env.PUBLIC_SITE_ORIGIN ?? null;
  const envelope = await runSeoImpl({ root, outDir, sha: state.sha, origin, gitReader });
  const counts = Object.fromEntries(
    ['PASS', 'FAIL', 'BLOCKED', 'UNVERIFIED', 'NOT_APPLICABLE'].map(status => [
      status,
      envelope.observations.filter(item => item.status === status).length,
    ]),
  );
  writeOutput(
    `${JSON.stringify({ sha: envelope.sha, counts, reports: ['envelope.json', 'quality.json', 'quality.md', 'seo-review.md'] }, null, 2)}\n`,
  );
  return envelope;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runSeoCli({ root: moduleRoot }).catch(error => {
    process.stderr.write(`QX5 failed: ${String(error?.message ?? error).slice(0, 240)}\n`);
    process.exitCode = 1;
  });
}
