import type { KnipConfig } from 'knip';

/** `@import 'x' layer(y);` → `import 'x';`, so knip counts packages a stylesheet imports. */
const CSS_IMPORT = /@import\s+(?:url\()?\s*['"]([^'"]+)['"]/g;

const config: KnipConfig = {
	entry: [
		'scripts/*.mjs',
		'scripts/ci-compat/*.mjs',
		'api/*.ts',
		'src/tests/e2e/bdd.ts',
		'src/tests/e2e/**/steps/**/*.ts',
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
