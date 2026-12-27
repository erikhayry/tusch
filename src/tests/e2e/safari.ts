// The app in Safari's engine, for the faults Chromium doesn't show (#1065). It is opened with what
// the scenario's own browser has stored, since WebKit refuses the `Secure` key cookie on
// http://localhost, so it can't set up the AI itself there.
import { type Page, webkit } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { focusedDirectly } from './keyboard';

type Screen = { readonly width: number; readonly height: number };

/** The `localStorage` entries and OPFS files of the app's page, the files as base64. */
function readStorage(page: Page) {
	return page.evaluate(async () => {
		const root = await navigator.storage.getDirectory();
		const files: [string, string][] = [];
		for await (const name of (root as unknown as { keys(): AsyncIterable<string> }).keys()) {
			const blob = await (await root.getFileHandle(name)).getFile();
			let binary = '';
			for (const byte of new Uint8Array(await blob.arrayBuffer())) {
				binary += String.fromCharCode(byte);
			}
			files.push([name, btoa(binary)]);
		}
		return { entries: Object.entries(localStorage) as [string, string][], files };
	});
}

function writeStorage(page: Page, storage: Awaited<ReturnType<typeof readStorage>>) {
	return page.evaluate(async ({ entries, files }) => {
		for (const [key, value] of entries) {
			localStorage.setItem(key, value);
		}
		const root = await navigator.storage.getDirectory();
		for (const [name, base64] of files) {
			const writable = await (await root.getFileHandle(name, { create: true })).createWritable();
			await writable.write(Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)));
			await writable.close();
		}
	}, storage);
}

/**
 * Safari's engine holding what `from` has stored, at a screen's size, before the app is loaded in
 * it. The context is persistent, as WebKit has no OPFS in a private one.
 */
export async function openSafari(from: Page, baseURL: string, screen: Screen) {
	const profile = await mkdtemp(path.join(tmpdir(), 'tusch-safari-'));
	const context = await webkit.launchPersistentContext(profile, { baseURL, viewport: screen });
	const close = async () => {
		await context.close();
		await rm(profile, { recursive: true, force: true });
	};
	const cookies = await from.context().cookies();
	await context.addCookies(cookies.map((cookie) => ({ ...cookie, secure: false })));
	const page = context.pages()[0] ?? (await context.newPage());
	focusedDirectly.add(page);
	// A file of the app's address with none of its code, so nothing runs while storage is filled.
	await page.goto('/robots.txt');
	await writeStorage(page, await readStorage(from));
	return { page, close };
}
