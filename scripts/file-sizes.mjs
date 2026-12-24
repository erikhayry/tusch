// The size limits of docs/rules/code-style.md, "File size", shared by eslint.config.js and
// stylelint.config.js. Both count lines of code: blank lines and comments are free.

export const MAX_LINES = { code: 300, tests: 400, css: 250 };

export const TEST_FILES = ['src/tests/**', '**/*.test.ts'];

/** ESLint's `max-lines` setting for a limit. */
export const maxLines = (max) => ['error', { max, skipBlankLines: true, skipComments: true }];
