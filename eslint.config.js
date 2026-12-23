import prettier from 'eslint-config-prettier';
import path from 'node:path';
import js from '@eslint/js';
import { defineConfig, globalIgnores, includeIgnoreFile } from 'eslint/config';
import globals from 'globals';
import ts from 'typescript-eslint';
import { codeBaseline, MAX_LINES, maxLines, TEST_FILES } from './scripts/file-sizes.mjs';

const gitignorePath = path.resolve(import.meta.dirname, '.gitignore');

export default defineConfig(
	includeIgnoreFile(gitignorePath),
	// Effect's source, vendored for reading only (docs/rules/code-style.md, "Effect APIs").
	globalIgnores(['repos/**']),
	js.configs.recommended,
	ts.configs.recommended,
	prettier,
	{
		languageOptions: { globals: { ...globals.browser, ...globals.node } },
		rules: {
			// typescript-eslint strongly recommend that you do not use the no-undef lint rule on TypeScript projects.
			// see: https://typescript-eslint.io/troubleshooting/faqs/eslint/#i-get-errors-from-the-no-undef-rule-about-global-variables-not-being-defined-even-though-there-are-no-typescript-errors
			'no-undef': 'off',
			// Narrow with a guard instead; a `!` hides a render-time crash (docs/rules/code-style.md).
			'@typescript-eslint/no-non-null-assertion': 'error',
			// Placed after eslint-config-prettier, which switches `curly` off; `all` is compatible
			// with Prettier, and braces stop a later edit from adding a line outside the `if`.
			curly: ['error', 'all'],
			// Small files that do one job (docs/rules/code-style.md, "File size").
			'max-lines': maxLines(MAX_LINES.code),
			// repos/ holds Effect's source for reading only; the app imports `effect` itself.
			'no-restricted-imports': [
				'error',
				{ patterns: [{ group: ['**/repos/**'], message: 'Import from effect, never repos/.' }] },
			],
		},
	},
	{
		// A wrong `!` in a test fails the test, so it can't hide a runtime crash.
		files: ['src/tests/**'],
		rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
	},
	{ files: TEST_FILES, rules: { 'max-lines': maxLines(MAX_LINES.tests) } },
	// Last, so a file's own cap wins.
	...codeBaseline.map(([file, cap]) => ({
		files: [file],
		rules: { 'max-lines': maxLines(cap) },
	})),
);
