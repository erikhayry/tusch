import { PresetStyleSchema } from '#lib/types/comic.ts';
import { expect } from '@playwright/test';
import { execFile } from 'node:child_process';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Given, Then, When } from '../../bdd';

const SCRIPT = 'scripts/style-swatches.mjs';
// The production build E2E runs against (playwright.config.ts).
const BASE_URL = 'http://localhost:4173';
const API_KEY = 'sk-test-style-swatches-key';
const PRESETS = PresetStyleSchema.literals;
// The script makes one image per style, one after another.
const RUN_TIMEOUT = 120_000;

type Run = { code: number; output: string };

/** Per scenario: the folder the script writes to, and how its run ended. */
const folders = new Map<string, string>();
const runs = new Map<string, Run>();

/** Runs the script the way the owner does: a child process with its own env and `--out`. */
function runScript(args: string[], key: string | undefined): Promise<Run> {
	return new Promise((resolve) => {
		execFile(
			'node',
			[SCRIPT, '--base-url', BASE_URL, ...args],
			{ env: { ...process.env, OPENAI_API_KEY: key } },
			(error, stdout, stderr) => {
				const code = error && typeof error.code === 'number' ? error.code : error ? 1 : 0;
				resolve({ code, output: `${stdout}${stderr}` });
			},
		);
	});
}

function folderOf(testId: string) {
	const folder = folders.get(testId);
	expect(folder, 'no swatch folder').toBeDefined();
	return folder ?? '';
}

const old = (id: string) => `old-${id}`;

Given(
	/^(?:an empty swatch folder|a swatch folder with an old swatch for (every style)|a swatch folder with an old "([^"]+)" swatch)$/,
	async ({ $testInfo }, every: string | null | undefined, style: string | null | undefined) => {
		// Playwright clears the test's output folder, so nothing is left behind.
		const folder = $testInfo.outputPath('swatches');
		await mkdir(folder, { recursive: true });
		folders.set($testInfo.testId, folder);
		const seeded = every ? PRESETS : style ? [style] : [];
		for (const id of seeded) {
			await writeFile(path.join(folder, `${id}.webp`), old(id));
		}
	},
);

const KEYS: Record<string, string | undefined> = {
	'my OPENAI_API_KEY': API_KEY,
	'an OPENAI_API_KEY the AI makes no image for': `${API_KEY}-mock-error:no-image`,
	'no OPENAI_API_KEY': undefined,
};

When(
	/^I run the swatch script with "([^"]*)" and (my OPENAI_API_KEY|an OPENAI_API_KEY the AI makes no image for|no OPENAI_API_KEY)$/,
	async ({ $testInfo }, args: string, key: string) => {
		$testInfo.setTimeout($testInfo.timeout + RUN_TIMEOUT);
		const argv = [...args.split(' ').filter(Boolean), '--out', folderOf($testInfo.testId)];
		runs.set($testInfo.testId, await runScript(argv, KEYS[key]));
	},
);

/** How the run ended; the key is never printed (REQ-316-1). */
function runOf(testId: string) {
	const run = runs.get(testId);
	expect(run, 'the script did not run').toBeDefined();
	expect(run?.output).not.toContain(API_KEY);
	return run ?? { code: 0, output: '' };
}

const files = async (testId: string) => (await readdir(folderOf(testId))).sort();
const swatch = (testId: string, id: string) => readFile(path.join(folderOf(testId), `${id}.webp`));

Then('it ends well, with one non-empty swatch per preset style', async ({ $testInfo }) => {
	const run = runOf($testInfo.testId);
	expect(run.code, run.output).toBe(0);
	expect(await files($testInfo.testId)).toEqual(PRESETS.map((id) => `${id}.webp`).sort());
	for (const id of PRESETS) {
		expect((await swatch($testInfo.testId, id)).length, id).toBeGreaterThan(0);
	}
});

Then(
	'it ends well, with new {string} and {string} swatches only',
	async ({ $testInfo }, first: string, second: string) => {
		const run = runOf($testInfo.testId);
		expect(run.code, run.output).toBe(0);
		for (const id of PRESETS) {
			const content = (await swatch($testInfo.testId, id)).toString();
			if (id === first || id === second) {
				expect(content, id).not.toBe(old(id));
			} else {
				expect(content, id).toBe(old(id));
			}
		}
	},
);

Then(
	/^it fails, saying "([^"]+)", and (?:writes nothing|keeps the old "([^"]+)" swatch)$/,
	async ({ $testInfo }, saying: string, kept: string | null | undefined) => {
		const run = runOf($testInfo.testId);
		expect(run.code).not.toBe(0);
		expect(run.output).toContain(saying);
		if (kept) {
			expect((await swatch($testInfo.testId, kept)).toString()).toBe(old(kept));
		} else {
			expect(await files($testInfo.testId)).toEqual([]);
		}
	},
);
