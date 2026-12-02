import { chromium, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { Given, Then, When } from '../bdd';

// docs/rules/testing.md, "Exploring": Bombadil, a property-based tester, clicks and
// types through the app and checks explore/spec.ts in every state.
const BOMBADIL = 'node_modules/.bin/bombadil';
// The package's launcher, run with this Node by absolute path: nothing is looked up
// on PATH (SonarCloud S4036).
const LAUNCHER = resolve('node_modules/@antithesishq/bombadil/bin/bombadil.js');
const SPEC = 'src/tests/e2e/explore/spec.ts';
// The narrowest supported width, where sideways scrolling shows first (REQ-040).
const WIDTH = '320';
const HEIGHT = '640';
// Where the robot starts. Settings is rendered on the server, so its links are there
// at once. The (local) pages render in the browser only: under load Bombadil saw an
// empty first page, found nothing to do and stopped ("no actions available").
const START = '/settings';
// Bombadil's exit codes: 0 done, 1 error, 2 a property was violated.
const VIOLATION = 2;
// The last lines of Bombadil's output name the violated property.
const OUTPUT_LINES = 40;

Given('the app runs with the mocked AI', ({ $test }) => {
	$test.skip(
		!process.env.CI && process.env.PLAYWRIGHT_BOMBADIL !== '1',
		'Exploring runs in CI; set PLAYWRIGHT_BOMBADIL=1 to run it locally',
	);
});

When(
	'a robot clicks and types its way through it for {int} minutes',
	async ({ ctx, baseURL, $testInfo }, minutes: number) => {
		$testInfo.setTimeout((minutes + 1) * 60_000);
		const trace = $testInfo.outputPath('bombadil-trace');
		mkdirSync(dirname(trace), { recursive: true });
		const args = [
			'browser',
			'test',
			'--headless',
			'--exit-on-violation',
			`--time-limit=${minutes}m`,
			`--width=${WIDTH}`,
			`--height=${HEIGHT}`,
			`--output-path=${trace}`,
			'--output-path-overwrite',
			// Chromium refuses to run as root with its sandbox on (the CI container).
			...(process.getuid?.() === 0 ? ['--no-sandbox'] : []),
			new URL(START, baseURL ?? 'http://localhost:4173').href,
			SPEC,
		];
		ctx.exploration = await new Promise((resolve, reject) => {
			// Playwright's own Chromium, so CI needs no second browser.
			const env: NodeJS.ProcessEnv = { ...process.env, CHROME: chromium.executablePath() };
			const child = spawn(process.execPath, [LAUNCHER, ...args], {
				env,
				stdio: ['ignore', 'pipe', 'pipe'],
			});
			let output = '';
			child.stdout.on('data', (chunk) => (output += chunk));
			child.stderr.on('data', (chunk) => (output += chunk));
			child.on('error', reject);
			child.on('close', (code) => resolve({ code, output, trace }));
		});
	},
);

Then(
	'it finds no console errors, failed requests, uncaught exceptions or pages that scroll sideways',
	async ({ ctx, $testInfo }) => {
		const exploration = ctx.exploration;
		if (!exploration) {
			throw new Error('No exploration yet: run "When a robot clicks and types …" first');
		}
		const tail = exploration.output.trim().split('\n').slice(-OUTPUT_LINES).join('\n');
		if (exploration.code !== 0) {
			await $testInfo.attach('bombadil-trace', { path: exploration.trace });
			await $testInfo.attach('bombadil-output', {
				body: exploration.output,
				contentType: 'text/plain',
			});
		}
		expect(
			exploration.code,
			exploration.code === VIOLATION
				? `Bombadil found a violation (trace attached; replay it with: ${BOMBADIL} browser test --reproduce <trace>):\n${tail}`
				: `Bombadil did not finish:\n${tail}`,
		).toBe(0);
	},
);
