import { execFile } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect } from '@playwright/test';
import { Given, Then, When } from '../../bdd';

const SCRIPT = path.resolve('scripts/check-messages.mjs');

/** The copy a scenario changes, and what the script said about it. */
const copies = new Map<string, { dir: string; code?: number; output?: string }>();

async function editMessages(file: string, edit: (messages: Record<string, string>) => void) {
	const messages = JSON.parse(await readFile(file, 'utf8'));
	edit(messages);
	await writeFile(file, JSON.stringify(messages));
}

Given(
	/^a copy of the app's messages and code(?:, without the key "([^"]*)" in "([^"]*)"|, with a key "([^"]*)" no code uses in both files)?$/,
	async ({ $testInfo }, missing?: string, file?: string, unused?: string) => {
		const dir = await mkdtemp(path.join(tmpdir(), 'messages-'));
		copies.set($testInfo.testId, { dir });
		await cp('messages', path.join(dir, 'messages'), { recursive: true });
		await cp('src', path.join(dir, 'src'), {
			recursive: true,
			filter: (source) => !source.includes('node_modules') && !source.includes('__screenshots__'),
		});
		if (missing && file) {
			await editMessages(path.join(dir, 'messages', file), (messages) => {
				delete messages[missing];
			});
		}
		if (unused) {
			for (const name of ['en.json', 'sv-se.json']) {
				await editMessages(path.join(dir, 'messages', name), (messages) => {
					messages[unused] = 'x';
				});
			}
		}
	},
);

When('I run the messages check on it', async ({ $testInfo }) => {
	const copy = copies.get($testInfo.testId);
	expect(copy).toBeDefined();
	// Run like `pnpm run lint:messages`, which reads `messages/` and `src/` under its directory.
	const run = await new Promise<{ code: number; output: string }>((resolve) => {
		execFile('node', [SCRIPT], { cwd: copy?.dir }, (error, stdout, stderr) => {
			const code = error && typeof error.code === 'number' ? error.code : error ? 1 : 0;
			resolve({ code, output: `${stdout}${stderr}` });
		});
	});
	await rm(copy?.dir ?? '', { recursive: true, force: true });
	copies.set($testInfo.testId, { dir: '', ...run });
});

Then(
	/^it (?:(passes)|fails, naming "([^"]*)" and "([^"]*)")$/,
	async ({ $testInfo }, passes?: string, name?: string, file?: string) => {
		const { code, output } = copies.get($testInfo.testId) ?? {};
		if (passes) {
			expect(code, output).toBe(0);
			return;
		}
		expect(code).not.toBe(0);
		expect(output).toContain(name);
		expect(output).toContain(file);
	},
);
