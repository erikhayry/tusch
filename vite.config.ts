// vite.config.ts
import { paraglideVitePlugin } from '@inlang/paraglide-js';
import { sentrySvelteKit } from '@sentry/sveltekit/vite';
import adapter from '@sveltejs/adapter-vercel';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { existsSync, readFileSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';

const INLANG_PROJECT = './project.inlang';

/**
 * The inlang plugins are local files from node_modules, not CDN URLs, so a network blip can't
 * break the build (#522). Paraglide only warns when a plugin can't be loaded and then compiles
 * `messages.js` without `m`, so a missing plugin fails here, loudly, instead.
 */
function assertInlangPluginsExist() {
	const { modules = [] } = JSON.parse(readFileSync(`${INLANG_PROJECT}/settings.json`, 'utf8')) as {
		modules?: string[];
	};
	const missing = modules.filter((module) => !existsSync(module));
	if (missing.length > 0) {
		throw new Error(
			`inlang plugins not found: ${missing.join(', ')}. Run pnpm install; they must be local files, not URLs.`,
		);
	}
}

export default defineConfig(({ mode }) => {
	assertInlangPluginsExist();
	// Source maps are uploaded only where SENTRY_AUTH_TOKEN is set (optional, Vercel).
	const { SENTRY_AUTH_TOKEN } = loadEnv(mode, process.cwd(), 'SENTRY_');

	return {
		// Node's own clients (the style-swatch script, #316) try `localhost` as IPv4 only and
		// don't fall back to ::1, which is where Vite binds `localhost` on some machines.
		// 127.0.0.1 is reachable from every client, so both servers listen there.
		server: { host: '127.0.0.1' },
		preview: { host: '127.0.0.1' },
		plugins: [
			tailwindcss(),
			sentrySvelteKit({
				adapter: 'vercel',
				autoUploadSourceMaps: Boolean(SENTRY_AUTH_TOKEN),
				org: 'erik-portin-vz',
				project: 'tusch',
				authToken: SENTRY_AUTH_TOKEN,
			}),
			sveltekit({
				compilerOptions: {
					runes: ({ filename }) =>
						filename.split(/[/\\]/).includes('node_modules') ? undefined : true,
				},
				adapter: adapter(),
				// The offline shell (the cached `/`) is served for every URL, so its asset
				// links must be root-relative: relative ones resolve against `/comic/<id>`.
				paths: { relative: false },
			}),

			paraglideVitePlugin({
				project: INLANG_PROJECT,
				outdir: './src/lib/paraglide',
				emitTsDeclarations: true,
				// v3 defaults the Vite plugin to virtual message modules. E2E tests import
				// `#lib/paraglide/messages` in plain Node (Playwright), which can't load
				// `virtual:` URLs, so keep real files on disk.
				outputStructure: 'message-modules',
				// The header's language links change the locale through the path (/sv-se/…,
				// REQ-294-3). Without `url` the server ignores the prefix and renders English.
				strategy: ['url', 'cookie', 'baseLocale'],
			}),
		],
	};
});
