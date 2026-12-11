import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.{js,jsx}'],
    coverage: { include: ['src/**/*.{js,jsx}'], reporter: ['text'] },
  },
});
