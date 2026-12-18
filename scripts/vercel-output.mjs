#!/usr/bin/env node
/**
 * Writes the deployment in Vercel's Build Output API format (`.vercel/output`), which
 * Vercel deploys as it is: the client from `dist` as static files, and one bundled
 * Node function that serves every `/api` path. Run by `pnpm run build:vercel`, after
 * `pnpm run build`.
 *
 * Vercel's zero-config functions (files under `api/`) compile each file on its own, so
 * `#lib/…` and extensionless imports fail at run time, and a `[...path]` file there
 * matches only one path segment. Bundling `src/lib/server/vercel-function.ts` and
 * routing `/api/*` to it here avoids both; nothing may live under `api/`.
 */
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { build } from 'vite';
import { uploadSourceMaps, uploadsSourceMaps } from './source-maps.mjs';

const OUTPUT = '.vercel/output';
const FUNCTION = path.join(OUTPUT, 'functions/api.func');

await rm(OUTPUT, { recursive: true, force: true });
await mkdir(OUTPUT, { recursive: true });
await cp('dist', path.join(OUTPUT, 'static'), { recursive: true });

await build({
	configFile: false,
	logLevel: 'warn',
	build: {
		ssr: 'src/lib/server/vercel-function.ts',
		outDir: FUNCTION,
		emptyOutDir: true,
		target: 'node24',
		minify: false,
		// Hidden maps for Sentry, only where the token is set (#733).
		sourcemap: uploadsSourceMaps() ? 'hidden' : false,
		rollupOptions: { output: { format: 'es', entryFileNames: 'index.mjs' } },
	},
	// Everything goes into the bundle: the function ships no node_modules.
	ssr: { noExternal: true, target: 'node' },
});

await writeFile(
	path.join(FUNCTION, '.vc-config.json'),
	JSON.stringify({
		runtime: 'nodejs24.x',
		handler: 'index.mjs',
		launcherType: 'Nodejs',
		maxDuration: 300,
		supportsResponseStreaming: true,
	}),
);

// Static files first, then every `/api` path to the function, then the client's
// routes to index.html (every view is rendered in the browser).
await writeFile(
	path.join(OUTPUT, 'config.json'),
	JSON.stringify({
		version: 3,
		routes: [
			{ handle: 'filesystem' },
			{ src: '^/api(?:/.*)?$', dest: '/api' },
			{ src: '^/(.*)$', dest: '/index.html' },
		],
	}),
);
// After everything is written: the maps go to Sentry and never into the deployment.
const maps = await uploadSourceMaps([path.join(OUTPUT, 'static'), FUNCTION]);
console.log(`Wrote ${OUTPUT} (source maps: ${maps})`);
