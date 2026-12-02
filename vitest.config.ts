import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // The scoped Desktop schema is exclusively leased by one suite at a time.
    fileParallelism: process.env.CONFIGURATION_TEST_DESKTOP !== '1',
    include: ['tests/**/*.test.ts'],
    exclude: ['node_modules/**'],
  },
})
