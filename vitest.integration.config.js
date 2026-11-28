import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'tests/integration/**/*.test.js',
      'scripts/qa/pipeline/worker-adapter.test.js',
      'scripts/qa/pipeline/suites.test.js',
      'scripts/qa/worker/run.test.js',
    ],
    maxWorkers: 1,
    fileParallelism: false,
  },
});
