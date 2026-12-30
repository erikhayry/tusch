// vite.config.ts
import { paraglideVitePlugin } from '@inlang/paraglide-js';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Connect, Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { handler } from './src/lib/server/api/web-handler';
import { serveWithNode } from './src/lib/server/node-adapter';
import { LAUNCH_DIR } from './src/startup/launch-images';
import { withStartup } from './src/startup/startup-screen';

const INLANG_PROJECT = './project.inlang';
const PUBLIC_DIR = 'static';
const SERVICE_WORKER = 'src/service-worker/sw.ts';
const SERVICE_WORKER_NAME = 'sw';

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

/** Every file under `dir`, as the path the server serves it at. */
function publicFiles(dir: string, prefix = ''): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
		entry.isDirectory()
			? publicFiles(path.join(dir, entry.name), `${prefix}/${entry.name}`)
			: [`${prefix}/${entry.name}`],
	);
}

/**
 * Builds the service worker (src/service-worker/sw.ts) as `/sw.js` and writes over its
 * `__TUSCH_PRECACHE__` the build's files, lazy chunks included, and a version that changes
 * with any of them, so a deploy installs a new worker that drops the old cache (REQ-93-4).
 */
function serviceWorker(): Plugin {
	return {
		name: 'tusch-service-worker',
		apply: 'build',
		config: () => ({
			build: {
				rollupOptions: {
					input: { main: 'index.html', [SERVICE_WORKER_NAME]: SERVICE_WORKER },
					output: {
						entryFileNames: (chunk) =>
							chunk.name === SERVICE_WORKER_NAME ? 'sw.js' : 'assets/[name]-[hash].js',
					},
				},
			},
		}),
		generateBundle(_options, bundle) {
			const worker = Object.values(bundle).find(
				(file) => file.type === 'chunk' && file.name === SERVICE_WORKER_NAME,
			);
			if (worker?.type !== 'chunk') {
				this.error('the service worker chunk is missing');
				return;
			}
			const built = Object.keys(bundle)
				.filter(
					(file) => file !== worker.fileName && file !== 'index.html' && !file.endsWith('.map'),
				)
				.map((file) => `/${file}`);
			// Only iOS reads the launch pictures, and only as the app is added to the home screen.
			const statics = publicFiles(PUBLIC_DIR).filter((file) => !file.startsWith(`${LAUNCH_DIR}/`));
			const hash = createHash('sha256');
			// Built files carry their content hash in their name; static ones don't.
			for (const file of built) {
				hash.update(file);
			}
			for (const file of statics) {
				hash.update(file).update(readFileSync(path.join(PUBLIC_DIR, file)));
			}
			hash.update(withStartup(readFileSync('index.html', 'utf8')));
			const precache = {
				version: hash.digest('hex').slice(0, 16),
				files: ['/', ...built, ...statics].sort((a, b) => a.localeCompare(b)),
			};
			if (!worker.code.includes('__TUSCH_PRECACHE__')) {
				this.error('the service worker no longer reads __TUSCH_PRECACHE__');
			}
			worker.code = worker.code.replaceAll('__TUSCH_PRECACHE__', JSON.stringify(precache));
		},
	};
}

/** Writes the theme script and the installed app's first frame into the page (#834). */
function startup(): Plugin {
	return {
		name: 'tusch-startup',
		// Last, so the stylesheet Vite adds is there to move.
		transformIndexHtml: { order: 'post', handler: withStartup },
	};
}

export default defineConfig(() => {
	assertInlangPluginsExist();

	return {
		publicDir: PUBLIC_DIR,
		// The Sentry DSN reaches the client as `import.meta.env.PUBLIC_SENTRY_DSN`; it is set
		// only in Vercel production, and is public by design.
		envPrefix: ['VITE_', 'PUBLIC_SENTRY_'],
		// Node's own clients (the style-swatch script, #316) try `localhost` as IPv4 only and
		// don't fall back to ::1, which is where Vite binds `localhost` on some machines.
		// 127.0.0.1 is reachable from every client, so both servers listen there.
		server: { host: '127.0.0.1', watch: { ignored: ['**/repos/**'] } },
		// Only our own page: Effect's vendored examples under repos/ have index.html files too.
		optimizeDeps: { entries: ['index.html'] },
		preview: { host: '127.0.0.1' },
		// Hidden maps, with no `sourceMappingURL`, only where Vercel has the Sentry token:
		// scripts/vercel-output.mjs uploads them and deletes them from the output (#733).
		build: { sourcemap: process.env.SENTRY_AUTH_TOKEN ? ('hidden' as const) : false },
		plugins: [
			api(),
			startup(),
			serviceWorker(),
			paraglideVitePlugin({
				project: INLANG_PROJECT,
				outdir: './src/lib/paraglide',
				emitTsDeclarations: true,
				// v3 defaults the Vite plugin to virtual message modules. E2E tests import
				// `#lib/paraglide/messages` in plain Node (Playwright), which can't load
				// `virtual:` URLs, so keep real files on disk.
				outputStructure: 'message-modules',
				// v2's addresses carry no language: the choice is kept in this browser, and a first
				// visit follows the browser's language (docs/v2/ux-proposal.md, "Settings"). Paraglide's
				// own `preferredLanguage` can't match `sv` to `sv-se`, so `custom-browser` does it
				// (src/lib/client/browser-language.ts).
				strategy: ['localStorage', 'custom-browser', 'baseLocale'],
			}),
		],
		test: {
			include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
		},
	};
});
