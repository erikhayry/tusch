import { execFile } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const SCRIPT = 'scripts/check-messages.mjs';

type Run = { code: number; output: string };

/** Runs the script like `pnpm run lint:messages`; the dirs are optional arguments. */
function runScript(args: string[] = []): Promise<Run> {
	return new Promise((resolve) => {
		execFile('node', [SCRIPT, ...args], (error, stdout, stderr) => {
			const code = error && typeof error.code === 'number' ? error.code : error ? 1 : 0;
			resolve({ code, output: `${stdout}${stderr}` });
		});
	});
}

let dir: string;
let messagesDir: string;
let srcDir: string;

test.beforeEach(async () => {
	dir = await mkdtemp(path.join(tmpdir(), 'messages-'));
	messagesDir = path.join(dir, 'messages');
	srcDir = path.join(dir, 'src');
	await cp('messages', messagesDir, { recursive: true });
	await cp('src', srcDir, {
		recursive: true,
		filter: (source) => !source.includes('node_modules') && !source.includes('__screenshots__'),
	});
});

test.afterEach(async () => {
	await rm(dir, { recursive: true, force: true });
});

test(
	'the real locale files have the same keys and no unused key',
	{ tag: '@REQ-342-2' },
	async () => {
		const run = await runScript();
		expect(run.code, run.output).toBe(0);
	},
);

test(
	'a key missing from one locale file fails the script and names the key and file',
	{ tag: '@REQ-342-2' },
	async () => {
		const file = path.join(messagesDir, 'sv-se.json');
		const messages = JSON.parse(await readFile(file, 'utf8'));
		delete messages.tusch;
		await writeFile(file, JSON.stringify(messages));

		const run = await runScript([messagesDir, srcDir]);

		expect(run.code).not.toBe(0);
		expect(run.output).toContain('tusch');
		expect(run.output).toContain('sv-se.json');
	},
);

test(
	'a key no code uses fails the script and names the key and file',
	{ tag: '@REQ-342-2' },
	async () => {
		for (const name of ['en.json', 'sv-se.json']) {
			const file = path.join(messagesDir, name);
			const messages = JSON.parse(await readFile(file, 'utf8'));
			messages.unusedProbeKey = 'x';
			await writeFile(file, JSON.stringify(messages));
		}

		const run = await runScript([messagesDir, srcDir]);

		expect(run.code).not.toBe(0);
		expect(run.output).toContain('unusedProbeKey');
		expect(run.output).toContain('en.json');
	},
);
