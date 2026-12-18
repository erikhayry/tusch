import { defineConfig } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';
import { SENTRY_APP_PORT, SENTRY_DSN, SENTRY_STUB_PORT } from './src/tests/e2e/sentryStub';

// Scenarios (docs/rules/testing.md, "Scenarios"): `bddgen` writes a test per scenario
// into .features-gen. Each place in the app has its folder under src/tests/e2e.
const SCENARIOS_DIR = defineBddConfig({
	features: 'src/tests/e2e/**/*.feature',
	steps: ['src/tests/e2e/bdd.ts', 'src/tests/e2e/**/steps/**/*.ts'],
	featuresRoot: 'src/tests/e2e',
	outputDir: '.features-gen/scenarios',
});

// CI calls these projects by name. The web-vitals audit and the exploring robot each run
// alone, after the other tests, so nothing else loads the CPU they measure or race
// (docs/rules/testing.md, "Exploring (Bombadil)" and "Performance").
const SENTRY = /@sentry/;
const AUDIT = /@REQ-039(?!\d)/;
const EXPLORE = /@REQ-383-1(?!\d)/;

export default defineConfig({
	fullyParallel: true,
	// `npm run`, not `pnpm run`: pnpm doesn't pass Playwright's stop signal on, so the
	// preview server outlived the run and teardown timed out.
	// Started in order: the first builds, the last previews that build with a DSN.
	webServer: [
		{
			command: 'PLAYWRIGHT_TEST=true npm run build && PLAYWRIGHT_TEST=true npm run preview',
			port: 4173,
			reuseExistingServer: true,
		},
		{
			command: `node scripts/sentry-stub.mjs ${SENTRY_STUB_PORT}`,
			url: `http://localhost:${SENTRY_STUB_PORT}/events`,
			reuseExistingServer: true,
		},
		{
			// Only the `sentry` project talks to this server, so turning Sentry on here can't
			// change the other tests or the screenshots. Its DSN reaches only the server: the
			// client's is fixed at build time. A second preview of the same project needs
			// --bypass-lock, or it refuses to start while the first runs.
			command: `PLAYWRIGHT_TEST=true PUBLIC_SENTRY_DSN=${SENTRY_DSN} npm run preview -- --port ${SENTRY_APP_PORT} --strictPort --bypass-lock`,
			port: SENTRY_APP_PORT,
			reuseExistingServer: true,
		},
	],
	timeout: 10000,
	// Baselines are Linux-only (CI container), so drop the platform suffix. They sit in
	// src, beside the scenarios, not in the generated (and ignored) .features-gen.
	snapshotPathTemplate: 'src/tests/e2e/__screenshots__/{arg}{ext}',
	// With several web servers Playwright no longer infers the base URL.
	use: { baseURL: 'http://localhost:4173', viewport: { width: 1280, height: 800 } },
	projects: [
		// No scenario matches: CI still names it, from v1's plain tests.
		{ name: 'default', testDir: SCENARIOS_DIR, grep: /(?!)/ },
		{ name: 'scenarios', testDir: SCENARIOS_DIR, grepInvert: [SENTRY, AUDIT, EXPLORE] },
		{
			// One at a time: the stub's event list is shared by these scenarios.
			name: 'sentry',
			testDir: SCENARIOS_DIR,
			grep: SENTRY,
			fullyParallel: false,
			use: { baseURL: `http://localhost:${SENTRY_APP_PORT}` },
		},
		{
			name: 'audit',
			testDir: SCENARIOS_DIR,
			grep: AUDIT,
			fullyParallel: false,
			dependencies: ['scenarios', 'sentry'],
		},
		// Last and alone: the robot's browser and the audit must not compete for the CPU.
		{
			name: 'explore',
			testDir: SCENARIOS_DIR,
			grep: EXPLORE,
			dependencies: ['scenarios', 'sentry', 'audit'],
		},
	],
});
