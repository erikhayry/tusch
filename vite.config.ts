// vite.config.ts
import { paraglideVitePlugin } from '@inlang/paraglide-js';
import { sentrySvelteKit } from '@sentry/sveltekit/vite';
import adapter from '@sveltejs/adapter-vercel';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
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
				project: './project.inlang',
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
