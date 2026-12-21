// A quick typecheck for the loop while working: `tsc`, then the Effect language service's
// diagnostics on the changed files only (docs/rules/workflow.md, "Before pushing").
//
//   pnpm run check:changed                 changes since origin/main, committed or not
//   pnpm run check:changed --base <ref>    changes since <ref>
//
// `pnpm run check` runs the diagnostics over the whole project, which is most of its
// time (about a minute of 70 seconds); `tsc` alone takes seconds. A changed file can
// break an Effect rule in a file that imports it, which only the whole run sees, so
// `pnpm run check` still runs before a push and in CI. This is for speed, not proof.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Past this many files, one run over the project is quicker than a run per file.
const MAX_FILES = 25;

// Commands run by absolute path, never looked up on PATH (as scripts/test-affected.mjs).
const GIT = '/usr/bin/git';
const bin = (name) => resolve('node_modules/.bin', name);

const baseAt = process.argv.indexOf('--base');
const base = baseAt === -1 ? 'origin/main' : process.argv[baseAt + 1];

function git(...args) {
	return execFileSync(GIT, args, { encoding: 'utf8' }).split('\n').filter(Boolean);
}

function run(tool, args) {
	const { status } = spawnSync(bin(tool), args, { stdio: 'inherit' });
	if (status !== 0) {
		process.exit(status ?? 1);
	}
}

// The files tsconfig.json includes: src, without the service worker's own program.
const isChecked = (file) =>
	/^src\/.*\.ts$/.test(file) && !file.startsWith('src/service-worker/') && existsSync(file);

const changed = [
	...new Set([
		...git('diff', '--name-only', `${base}...HEAD`),
		...git('diff', '--name-only', 'HEAD'),
		...git('ls-files', '--others', '--exclude-standard'),
	]),
].filter(isChecked);

run('paraglide-js', [
	...['compile', '--project', './project.inlang', '--outdir', './src/lib/paraglide'],
	...['--strategy', 'localStorage', 'preferredLanguage', 'baseLocale'],
]);
run('tsc', ['--noEmit']);
run('tsc', ['--noEmit', '-p', 'src/service-worker']);

if (changed.length > MAX_FILES) {
	console.log(`${changed.length} changed files: Effect diagnostics over the whole project.`);
	run('effect-language-service', ['diagnostics', '--project', 'tsconfig.json']);
} else {
	console.log(`Effect diagnostics on ${changed.length} changed file(s) since ${base}.`);
	for (const file of changed) {
		run('effect-language-service', ['diagnostics', '--file', file]);
	}
}
