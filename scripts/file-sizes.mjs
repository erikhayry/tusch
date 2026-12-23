// The size limits of docs/rules/code-style.md, "File size", shared by eslint.config.js,
// stylelint.config.js and scripts/check-file-sizes.mjs. All count lines of code: blank
// lines and comments are free.
import { readFileSync } from 'node:fs';

export const MAX_LINES = { code: 300, tests: 400, css: 250 };

export const TEST_FILES = ['src/tests/**', '**/*.test.ts'];

/** Files from before the limits, each with a cap of its own: `[path, cap]`. */
const baseline = Object.entries(
	JSON.parse(readFileSync(new URL('../file-size-baseline.json', import.meta.url), 'utf8')),
);
export const cssBaseline = baseline.filter(([file]) => file.endsWith('.css'));
export const codeBaseline = baseline.filter(([file]) => !file.endsWith('.css'));

/** ESLint's `max-lines` setting for a limit. */
export const maxLines = (max) => ['error', { max, skipBlankLines: true, skipComments: true }];
