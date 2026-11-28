import path from 'node:path';
export const CORE_SUITES = Object.freeze([
  'unit',
  'build',
  'browser-chromium',
  'browser-webkit',
  'footer',
  'readiness-contract',
]);
export function suiteDescriptors({ root, outDir }) {
  const out = path.resolve(outDir);
  return [
    {
      id: 'unit',
      argv: [
        process.execPath,
        'node_modules/vitest/vitest.mjs',
        'run',
        '--reporter=json',
        '--reporter=default',
        `--outputFile=${path.join(out, 'unit.json')}`,
        '--maxWorkers=1',
      ],
      env: {},
      timeoutMs: 600000,
      reportPath: path.join(out, 'unit.json'),
    },
    { id: 'build', argv: ['npm', 'run', 'build'], env: {}, timeoutMs: 300000, reportPath: null },
    ...['chromium', 'webkit'].map(engine => ({
      id: `browser-${engine}`,
      argv: [
        process.execPath,
        'scripts/qa/public-pages-browser.js',
        '--out',
        path.join(out, `browser-${engine}`),
        '--engine',
        engine,
      ],
      env: { QA_BROWSER_ENGINE: engine, ...(engine === 'webkit' ? { QA_BROWSER_CHANNEL: '' } : {}) },
      timeoutMs: 600000,
      reportPath: path.join(out, `browser-${engine}`, 'report.json'),
      engine,
    })),
    {
      id: 'footer',
      argv: [process.execPath, 'scripts/qa/home-footer-smoke.js', '--out', path.join(out, 'footer')],
      env: {},
      timeoutMs: 180000,
      reportPath: path.join(out, 'footer', 'report.json'),
    },
    {
      id: 'readiness-contract',
      argv: [process.execPath, 'scripts/qa/page-readiness-smoke.js', '--out', path.join(out, 'readiness')],
      env: {},
      timeoutMs: 120000,
      reportPath: path.join(out, 'readiness', 'contract.json'),
    },
    {
      id: 'visual',
      argv: [
        process.execPath,
        'scripts/qa/visual/run.js',
        '--mode',
        'compare',
        '--out',
        path.join(out, 'visual'),
      ],
      env: {},
      timeoutMs: 900000,
      reportPath: path.join(out, 'visual', 'report.json'),
    },
    {
      id: 'worker',
      argv: [process.execPath, 'scripts/qa/worker/run.js', '--out', path.join(out, 'worker')],
      env: {},
      timeoutMs: 900000,
      reportPath: path.join(out, 'worker', 'report.json'),
    },
  ];
}
