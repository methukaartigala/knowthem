// Runs rules-tests/ against the local Firestore emulator. Use: npm run test:rules
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { include: ['rules-tests/**/*.test.ts'], environment: 'node', globals: true, testTimeout: 30_000, fileParallelism: false },
})
