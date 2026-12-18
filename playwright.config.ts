import { defineConfig } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';

// Scenarios (docs/rules/testing.md, "Scenarios"): `bddgen` writes a test per scenario
// into .features-gen. Each place in the app has its folder under src/tests/e2e.
const SCENARIOS_DIR = defineBddConfig({
	features: 'src/tests/e2e/**/*.feature',
	steps: ['src/tests/e2e/bdd.ts', 'src/tests/e2e/**/steps/**/*.ts'],
	featuresRoot: 'src/tests/e2e',
	outputDir: '.features-gen/scenarios',
});

// CI calls these projects by name. Until the web-vitals audit and Bombadil come back
// (#662) and Sentry (#661), `audit` and `explore` run the empty-library scenario, since a
// project with no tests fails, and `sentry` and `default` have none.
const SMOKE = /@REQ-326-1(?!\d)/;

export default defineConfig({
	fullyParallel: true,
	// `npm run`, not `pnpm run`: pnpm doesn't pass Playwright's stop signal on, so the
	// preview server outlived the run and teardown timed out.
	webServer: {
		command: 'PLAYWRIGHT_TEST=true npm run build && PLAYWRIGHT_TEST=true npm run preview',
		port: 4173,
		reuseExistingServer: true,
	},
	timeout: 10000,
	// Baselines are Linux-only (CI container), so drop the platform suffix. They sit in
	// src, beside the scenarios, not in the generated (and ignored) .features-gen.
	snapshotPathTemplate: 'src/tests/e2e/__screenshots__/{arg}{ext}',
	use: { baseURL: 'http://localhost:4173', viewport: { width: 1280, height: 800 } },
	projects: [
		{ name: 'default', testDir: SCENARIOS_DIR, grep: /@sentry/ },
		{ name: 'scenarios', testDir: SCENARIOS_DIR, grepInvert: /@sentry/ },
		{ name: 'sentry', testDir: SCENARIOS_DIR, grep: /@sentry/ },
		{ name: 'audit', testDir: SCENARIOS_DIR, grep: SMOKE, dependencies: ['scenarios'] },
		{ name: 'explore', testDir: SCENARIOS_DIR, grep: SMOKE, dependencies: ['scenarios', 'audit'] },
	],
});
