// vite.config.ts
import { paraglideVitePlugin } from '@inlang/paraglide-js';
import { existsSync, readFileSync } from 'node:fs';
import type { Connect, Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { handler } from './src/lib/server/api/web-handler';
import { serveWithNode } from './src/lib/server/node-adapter';
import { THEME_SCRIPT } from './src/styles/theme-script';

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

/** Mounts the API handler on `/api` in `vite dev` and `vite preview`, as Vercel does. */
function api(): Plugin {
	const middleware: Connect.NextHandleFunction = (req, res, next) => {
		if (!req.url?.startsWith('/api/')) {
			next();
			return;
		}
		serveWithNode(handler, req, res).catch(next);
	};
	return {
		name: 'tusch-api',
		configureServer: (server) => {
			server.middlewares.use(middleware);
		},
		configurePreviewServer: (server) => {
			server.middlewares.use(middleware);
		},
	};
}

/** Inlines the theme script at the top of <head>, so it runs before first paint. */
function theme(): Plugin {
	return {
		name: 'tusch-theme',
		transformIndexHtml: () => [{ tag: 'script', children: THEME_SCRIPT, injectTo: 'head-prepend' }],
	};
}

export default defineConfig(() => {
	assertInlangPluginsExist();

	return {
		publicDir: 'static',
		// Node's own clients (the style-swatch script, #316) try `localhost` as IPv4 only and
		// don't fall back to ::1, which is where Vite binds `localhost` on some machines.
		// 127.0.0.1 is reachable from every client, so both servers listen there.
		server: { host: '127.0.0.1', watch: { ignored: ['**/repos/**'] } },
		// Only our own page: Effect's vendored examples under repos/ have index.html files too.
		optimizeDeps: { entries: ['index.html'] },
		preview: { host: '127.0.0.1' },
		plugins: [
			api(),
			theme(),
			paraglideVitePlugin({
				project: INLANG_PROJECT,
				outdir: './src/lib/paraglide',
				emitTsDeclarations: true,
				// v3 defaults the Vite plugin to virtual message modules. E2E tests import
				// `#lib/paraglide/messages` in plain Node (Playwright), which can't load
				// `virtual:` URLs, so keep real files on disk.
				outputStructure: 'message-modules',
				// v2's addresses carry no language: the choice is kept in this browser, and a first
				// visit follows the browser's language (docs/v2/ux-proposal.md, "Settings").
				strategy: ['localStorage', 'preferredLanguage', 'baseLocale'],
			}),
		],
		test: {
			include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
		},
	};
});
