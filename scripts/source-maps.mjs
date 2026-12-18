/**
 * Source maps for Sentry (#733). Where Vercel has `SENTRY_AUTH_TOKEN`, the client and the
 * function are built with hidden maps (no `sourceMappingURL`); this injects a debug id into
 * each script, uploads the maps, and deletes them from the output, so they are never served.
 * With no token nothing is built or sent: local and CI builds stay as they were.
 */
import { readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import createSentrySDK from '@sentry/cli';

/** Where the reports go (docs/rules/workflow.md, "Error monitoring (Sentry)"). */
const ORG = 'erik-portin-vz';
const PROJECT = 'tusch';

/** Whether this build makes and uploads maps: only where the token is set. */
export const uploadsSourceMaps = (env = process.env) => Boolean(env.SENTRY_AUTH_TOKEN);

/** Every `.map` file under `dir`. */
async function mapsIn(dir) {
	const entries = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
	return entries
		.filter((entry) => entry.isFile() && entry.name.endsWith('.map'))
		.map((entry) => path.join(entry.parentPath, entry.name));
}

/** Runs one sentry-cli command with the token from the build's environment. */
const sentryRunner = (env) => {
	const sdk = createSentrySDK({
		token: env.SENTRY_AUTH_TOKEN,
		org: env.SENTRY_ORG ?? ORG,
		project: env.SENTRY_PROJECT ?? PROJECT,
		// A build has no stored login to keep, and writes nothing beside the output.
		persist: false,
		text: true,
	});
	return (...args) => sdk.run(...args);
};

/**
 * Uploads the maps in `dirs` and deletes them. A failed upload only warns: the deploy
 * goes on, with readable traces missing for that build. The maps go either way.
 */
export async function uploadSourceMaps(dirs, { env = process.env, run } = {}) {
	if (!uploadsSourceMaps(env)) {
		return 'skipped';
	}
	const sentry = run ?? sentryRunner(env);
	let result = 'uploaded';
	for (const dir of dirs) {
		try {
			await sentry('sourcemaps', 'inject', dir);
			// The deploy doesn't wait for Sentry to process them.
			await sentry('sourcemaps', 'upload', dir, '--no-wait');
		} catch (error) {
			result = 'failed';
			console.warn(`Source maps in ${dir} weren't uploaded to Sentry:`, String(error));
		}
	}
	for (const dir of dirs) {
		for (const map of await mapsIn(dir)) {
			await rm(map);
		}
	}
	return result;
}
