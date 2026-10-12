import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['ops/qa/**/*.test.js'],
    environment: 'node',
    maxWorkers: 1,
  },
});
