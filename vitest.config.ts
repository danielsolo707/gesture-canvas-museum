import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const fromSrc = (directory = '') => path.resolve(projectRoot, 'src', directory);

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'happy-dom',
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
  },
  resolve: {
    alias: {
      '@': fromSrc(),
      '@core': fromSrc('core'),
      '@tracking': fromSrc('tracking'),
      '@gestures': fromSrc('gestures'),
      '@drawing': fromSrc('drawing'),
      '@rendering': fromSrc('rendering'),
      '@features': fromSrc('features'),
      '@store': fromSrc('store'),
      '@hooks': fromSrc('hooks'),
      '@ui': fromSrc('ui'),
      '@utils': fromSrc('utils'),
      '@smoothing': fromSrc('smoothing'),
    },
  },
});
