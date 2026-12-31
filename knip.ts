import type { KnipConfig } from 'knip';

/** `@import 'x' layer(y);` → `import 'x';`, so knip counts packages a stylesheet imports. */
const CSS_IMPORT = /@import\s+(?:url\(\s*)?['"]([^'"]+)['"]/g;

const config: KnipConfig = {
	entry: [
		'scripts/*.mjs',
		// A script's types, which TypeScript reads beside its `.mjs` for the script's tests.
		'scripts/*.d.mts',
		'src/lib/server/vercel-function.ts',
		// Built by the `serviceWorker` plugin in vite.config.ts, which names it by path.
		'src/service-worker/sw.ts',
		'src/tests/e2e/bdd.ts',
		'src/tests/e2e/**/steps/**/*.ts',
		// Bombadil loads the exploring robot's properties itself (REQ-383-1).
		'src/tests/e2e/explore/spec.ts',
		// Named by path in scripts/stress-test.mjs.
		'src/tests/stress/*.ts',
	],
	ignore: ['repos/**'],
	ignoreExportsUsedInFile: true,
	ignoreDependencies: [
		'@lhci/cli',
		'@inlang/plugin-message-format',
		'@inlang/plugin-m-function-matcher',
	],
	compilers: {
		css: (text: string) =>
			[...text.matchAll(CSS_IMPORT)].map(([, specifier]) => `import '${specifier}';`).join('\n'),
	},
};

export default config;
