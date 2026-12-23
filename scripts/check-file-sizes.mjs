// Keeps file-size-baseline.json shrinking (docs/rules/code-style.md, "File size"): a file
// listed there must still exist and still be over the normal limit, or its entry goes. The
// limits themselves are lint rules: `max-lines` in ESLint, `tusch/max-lines` in stylelint.
// Run by `pnpm run lint:file-sizes` (part of `pnpm run lint`).
import { ESLint } from 'eslint';
import { existsSync } from 'node:fs';
import path from 'node:path';
import stylelint from 'stylelint';
import { codeBaseline, cssBaseline, MAX_LINES, maxLines, TEST_FILES } from './file-sizes.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const present = (baseline) =>
	baseline.map(([file]) => file).filter((file) => existsSync(path.join(ROOT, file)));

/** The listed files that still break the normal limits, counted by the lint rules. */
async function filesOverLimit() {
	const eslint = new ESLint({
		cwd: ROOT,
		overrideConfig: [
			{ rules: { 'max-lines': maxLines(MAX_LINES.code) } },
			{ files: TEST_FILES, rules: { 'max-lines': maxLines(MAX_LINES.tests) } },
		],
	});
	const code = present(codeBaseline);
	const css = present(cssBaseline);
	const codeResults = code.length > 0 ? await eslint.lintFiles(code) : [];
	const cssResults =
		css.length > 0
			? (
					await stylelint.lint({
						cwd: ROOT,
						files: css,
						config: {
							plugins: [path.join(ROOT, 'stylelint-plugins/max-lines.mjs')],
							rules: { 'tusch/max-lines': MAX_LINES.css },
						},
					})
				).results
			: [];
	return new Set(
		[
			...codeResults
				.filter(({ messages }) => messages.some(({ ruleId }) => ruleId === 'max-lines'))
				.map(({ filePath }) => filePath),
			...cssResults
				.filter(({ warnings }) => warnings.some(({ rule }) => rule === 'tusch/max-lines'))
				.map(({ source }) => source),
		].map((file) => path.relative(ROOT, file)),
	);
}

const over = await filesOverLimit();
const stale = [...codeBaseline, ...cssBaseline].map(([file]) => file).filter((f) => !over.has(f));

if (stale.length > 0) {
	console.error('Remove from file-size-baseline.json (gone, or within the normal limit now):');
	for (const file of stale) {
		console.error(`  ${file}`);
	}
	process.exit(1);
}
