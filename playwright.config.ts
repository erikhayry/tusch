import { defineConfig } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';
import { SENTRY_APP_PORT, SENTRY_DSN, SENTRY_STUB_PORT } from './src/tests/e2e/sentryStub';

// Scenarios (docs/rules/testing.md, "Scenarios"): `bddgen` writes a test per scenario
// into .features-gen, which the `scenarios`, `audit` and `explore` projects run.
// bdd.ts holds the `test` the generated tests import.
const STEPS = [
	'src/tests/e2e/bdd.ts',
	'src/tests/e2e/steps/**/*.ts',
	'src/routes/**/test/steps/**/*.ts',
];
const SCENARIOS_DIR = defineBddConfig({
	features: ['src/routes/**/*.feature', 'src/tests/e2e/*.feature'],
	steps: STEPS,
	featuresRoot: 'src',
	outputDir: '.features-gen/scenarios',
	tags: 'not @sentry',
});
// Scenarios that need the preview server with a Sentry DSN (the `sentry` project).
const SENTRY_DIR = defineBddConfig({
	features: ['src/routes/**/*.feature', 'src/tests/e2e/*.feature'],
	steps: STEPS,
	featuresRoot: 'src',
	outputDir: '.features-gen/sentry',
	tags: '@sentry',
});
// Bombadil's exploration (testing.md, "Exploring").
const EXPLORE_DIR = defineBddConfig({
	features: 'src/tests/e2e/explore/*.feature',
	steps: STEPS,
	featuresRoot: 'src',
	outputDir: '.features-gen/explore',
});
// The web-vitals audit (testing.md, "Performance").
const AUDIT_DIR = defineBddConfig({
	features: 'src/tests/e2e/webVitals/*.feature',
	steps: STEPS,
	featuresRoot: 'src',
	outputDir: '.features-gen/audit',
});

export default defineConfig({
	// Every test runs on its own, so a slow file's tests spread over the workers and CI
	// can deal single tests into its shards (docs/rules/testing.md, "Where and how").
	fullyParallel: true,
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
			// Only the Sentry project talks to this server, so enabling Sentry here can't
			// change the other tests, the screenshots or the web-vitals audit.
			// --bypass-lock: since Vite 8.4 a second preview of the same project refuses to
			// start while the first (port 4173) runs; this one neither checks nor takes the lock.
			command: `PLAYWRIGHT_TEST=true PUBLIC_SENTRY_DSN=${SENTRY_DSN} npm run preview -- --port ${SENTRY_APP_PORT} --strictPort --bypass-lock`,
			port: SENTRY_APP_PORT,
			reuseExistingServer: true,
		},
	],
	timeout: 10000,
	// Baselines are Linux-only (CI container), so drop the platform suffix.
	snapshotPathTemplate: '{testDir}/{testFileDir}/__screenshots__/{arg}{ext}',
	expect: {
		toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.001 },
	},
	// With several web servers Playwright no longer infers the base URL.
	use: { baseURL: 'http://localhost:4173', viewport: { width: 1280, height: 800 } },
	projects: [
		{
			name: 'default',
			testMatch: '**/*.e2e.{ts,js}',
		},
		{
			name: 'scenarios',
			testDir: SCENARIOS_DIR,
		},
		{
			// Lighthouse measures the app (testing.md, "Performance"): after the other tests,
			// so they don't load the CPU it measures. CI runs it in a job of its own.
			name: 'audit',
			testDir: AUDIT_DIR,
			dependencies: ['default', 'scenarios', 'sentry'],
		},
		{
			// Last and alone: the robot's browser and the web-vitals audit must not compete
			// for the CPU (in CI it found a blank page under load).
			name: 'explore',
			testDir: EXPLORE_DIR,
			dependencies: ['default', 'scenarios', 'sentry', 'audit'],
		},
		{
			// One file, one worker at a time: the stub's event list is shared by its tests.
			name: 'sentry',
			testDir: SENTRY_DIR,
			fullyParallel: false,
			use: { baseURL: `http://localhost:${SENTRY_APP_PORT}` },
		},
	],
});
