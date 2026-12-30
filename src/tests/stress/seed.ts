// Makes comics through the UI, as a user does, and saves what the browser then holds. The
// stress test puts it in each robot's fresh browser, so a robot starts inside a comic with
// images instead of having to make one first (docs/rules/testing.md, "Stress testing").
import { test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { comicIds } from '../e2e/everyView';
import { allStoredFiles, storedFileBase64 } from '../e2e/storage';
import { addCharacter, writeComic } from '../e2e/writtenComic';

test('make the comics the robots start with', async ({ page }) => {
	const out = process.env.STRESS_SEED;
	if (!out) {
		throw new Error('STRESS_SEED names no file: start this through `pnpm stress`');
	}
	test.setTimeout(180_000);
	const ids = await comicIds(page);
	const written = await writeComic(page, { title: 'The Lost Map' });
	await addCharacter(page, 'Mira', 'Tall woman in her 40s, red coat, grey bob');
	const files: Record<string, string> = {};
	for (const name of await allStoredFiles(page)) {
		files[name] = await storedFileBase64(page, name);
	}
	const local = await page.evaluate(() => ({ ...localStorage }));
	const cookies = (await page.context().cookies()).map(
		({ name, value, path }) => `${name}=${value}; Path=${path}`,
	);
	const seed = { ids, written: new URL(written).pathname, files, local, cookies };
	writeFileSync(out, JSON.stringify(seed));
});
