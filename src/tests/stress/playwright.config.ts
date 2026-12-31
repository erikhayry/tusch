// Runs only seed.ts, for `pnpm stress` (scripts/stress-test.mjs): it is no E2E test, so it has
// a config of its own and the suite never picks it up.
import { defineConfig } from '@playwright/test';

export default defineConfig({
	testDir: '.',
	testMatch: 'seed.ts',
	outputDir: '../../../stress-results/seed',
	use: { baseURL: process.env.STRESS_URL, viewport: { width: 1280, height: 800 } },
});
