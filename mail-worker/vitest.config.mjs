import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./test/offline.js'],
    include: ['test/**/*.spec.js'],
    pool: 'threads',
    minWorkers: 1,
    maxWorkers: 1,
  },
});
