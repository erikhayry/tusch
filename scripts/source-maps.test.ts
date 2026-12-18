// Source maps reach Sentry only where the token is set, and are never deployed (#733).
import { describe, expect, it } from '@effect/vitest';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { uploadSourceMaps } from './source-maps.mjs';

/** A built output with a script and its map, one level down. */
async function output() {
	const dir = await mkdtemp(path.join(tmpdir(), 'tusch-maps-'));
	await mkdir(path.join(dir, 'assets'));
	await writeFile(path.join(dir, 'assets', 'main.js'), 'console.log(1);');
	await writeFile(path.join(dir, 'assets', 'main.js.map'), '{}');
	return dir;
}

const files = async (dir: string) =>
	(await readdir(dir, { recursive: true })).map((name) => name.split(path.sep).join('/')).sort();

describe('uploadSourceMaps', () => {
	it('with no token, sends nothing and leaves the output alone', async () => {
		const dir = await output();
		const calls: string[][] = [];
		const result = await uploadSourceMaps([dir], {
			env: {},
			run: async (...args: string[]) => {
				calls.push(args);
			},
		});
		expect(result).toBe('skipped');
		expect(calls).toEqual([]);
		expect(await files(dir)).toEqual(['assets', 'assets/main.js', 'assets/main.js.map']);
		await rm(dir, { recursive: true });
	});

	it('with a token, injects and uploads each folder, then deletes every map', async () => {
		const client = await output();
		const server = await output();
		const calls: string[][] = [];
		const result = await uploadSourceMaps([client, server], {
			env: { SENTRY_AUTH_TOKEN: 'token' },
			run: async (...args: string[]) => {
				calls.push(args);
			},
		});
		expect(result).toBe('uploaded');
		expect(calls).toEqual([
			['sourcemaps', 'inject', client],
			['sourcemaps', 'upload', client, '--no-wait'],
			['sourcemaps', 'inject', server],
			['sourcemaps', 'upload', server, '--no-wait'],
		]);
		expect(await files(client)).toEqual(['assets', 'assets/main.js']);
		expect(await files(server)).toEqual(['assets', 'assets/main.js']);
		await rm(client, { recursive: true });
		await rm(server, { recursive: true });
	});

	it('a failed upload only warns, and the maps still go', async () => {
		const dir = await output();
		const result = await uploadSourceMaps([dir], {
			env: { SENTRY_AUTH_TOKEN: 'token' },
			run: async () => {
				throw new Error('Sentry is down');
			},
		});
		expect(result).toBe('failed');
		expect(await files(dir)).toEqual(['assets', 'assets/main.js']);
		await rm(dir, { recursive: true });
	});
});
