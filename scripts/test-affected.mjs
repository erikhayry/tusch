// Runs only the E2E tests a change can affect: a quick local check while working
// (docs/rules/testing.md, "Running"). CI and the push before a PR still run everything.
//
//   pnpm test:affected                 changes since origin/main, committed or not
//   pnpm test:affected --base <ref>    changes since <ref>
//   pnpm test:affected --dry-run       print what would run and why, run nothing
//   pnpm test:affected -- <args>       extra arguments for `playwright test`
//
// A changed source file maps to tests through its importers (dependency-cruiser,
// the same graph `lint:deps` checks): a test that imports it runs, and a route that
// imports it runs the tests in its nearest `test/` folder. A change to markup or
// styles also runs the app-wide view checks. Files every page depends on run the
// whole suite. It is a heuristic for speed, not proof: when in doubt, run test:e2e.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

/** Every page depends on these, or every test does: any change runs the whole suite. */
const EVERYTHING = [
	/^messages\//,
	/^project\.inlang\//,
	/^src\/app\.html$/,
	/^src\/app\.d\.ts$/,
	/^src\/hooks\./,
	/^src\/service-worker/,
	/^src\/instrumentation/,
	/^src\/tests\/mock\//,
	/^src\/tests\/e2e\/bdd\.ts$/,
	/^static\//,
	/^(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml)$/,
	/^(playwright|svelte|vite)\.config\./,
	/^tsconfig\.json$/,
];

/** Changes no test can see. */
const NOTHING = [/^docs\//, /^changelog\//, /^\.github\//, /^\.claude\//, /^[^/]+\.md$/];

/** Checks that visit every view: they run when markup or styles change. */
const VIEW_CHECKS = [
	'src/tests/e2e/a11y.e2e.ts',
	'src/tests/e2e/colorScheme.e2e.ts',
	'src/tests/e2e/header.e2e.ts',
	'src/tests/e2e/keyboard.e2e.ts',
	// Scenarios now (REQ-93-1..4); the generated spec runs like the plain check it replaced.
	'.features-gen/scenarios/tests/e2e/pwa.feature.spec.js',
	'src/tests/e2e/reflow.e2e.ts',
	'src/tests/e2e/screenshots.e2e.ts',
	// Scenarios that check every comic view, run from their generated spec.
	'.features-gen/scenarios/tests/e2e/breadcrumb.feature.spec.js',
	'.features-gen/scenarios/tests/e2e/wideContainer.feature.spec.js',
	'.features-gen/scenarios/tests/e2e/header.feature.spec.js',
];

const SCENARIOS_OUT = '.features-gen/scenarios';
const isTest = (file) => file.endsWith('.e2e.ts');
const isFeature = (file) => file.endsWith('.feature');
const isStep = (file) => file.includes('/steps/');
const isRouteFile = (file) => file.startsWith('src/routes/') && basename(file).startsWith('+');
const isMarkup = (file) => /\.(svelte|css)$/.test(file);

// Commands run by absolute path, never looked up on PATH: git from its fixed system
// location (macOS and Linux), the tools from this project's node_modules/.bin.
const GIT = '/usr/bin/git';
const bin = (name) => resolve('node_modules/.bin', name);

function git(...args) {
	return execFileSync(GIT, args, { encoding: 'utf8' }).split('\n').filter(Boolean);
}

function parseArgs(argv) {
	const dash = argv.indexOf('--');
	const own = dash === -1 ? argv : argv.slice(0, dash);
	const extra = dash === -1 ? [] : argv.slice(dash + 1);
	const baseAt = own.indexOf('--base');
	return {
		base: baseAt === -1 ? 'origin/main' : own[baseAt + 1],
		dryRun: own.includes('--dry-run'),
		extra,
	};
}

/** Files changed since `base`, plus uncommitted and untracked ones, that still exist. */
function changedFiles(base) {
	const files = new Set([
		...git('diff', '--name-only', `${base}...HEAD`),
		...git('diff', '--name-only', 'HEAD'),
		...git('ls-files', '--others', '--exclude-standard'),
	]);
	return [...files].filter((file) => existsSync(file));
}

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

/** Every module under src that imports one of `files`, directly or not (and the files). */
function importers(files) {
	if (files.length === 0) {
		return [];
	}
	const pattern = `^(${files.map(escapeRegex).join('|')})$`;
	const out = execFileSync(bin('depcruise'), ['src', '--reaches', pattern, '-T', 'json'], {
		encoding: 'utf8',
		maxBuffer: 64 * 1024 * 1024,
	});
	return JSON.parse(out).modules.map(({ source }) => source);
}

/** The route file's nearest `test/` folder, itself or an ancestor's. */
function nearestTestDir(file) {
	for (let dir = dirname(file); dir.startsWith('src/routes'); dir = dirname(dir)) {
		if (existsSync(join(dir, 'test'))) {
			return join(dir, 'test');
		}
	}
	return undefined;
}

/** A source folder's tests and the scenarios bddgen writes for its feature files. */
const testsIn = (dir) => [`${dir}/`, `${SCENARIOS_OUT}/${dir.replace(/^src\//, '')}/`];

function plan(changed) {
	const reasons = new Map();
	const add = (target, why) => reasons.set(target, reasons.get(target) ?? why);

	const everything = changed.filter((file) => EVERYTHING.some((re) => re.test(file)));
	if (everything.length > 0) {
		return { everything };
	}
	const relevant = changed.filter((file) => !NOTHING.some((re) => re.test(file)));
	if (relevant.some((file) => file === 'src/app.css' || isMarkup(file))) {
		const why = relevant.find((file) => isMarkup(file) || file === 'src/app.css');
		VIEW_CHECKS.forEach((check) => add(check, `${why} changes markup or styles`));
	}
	for (const file of relevant.filter(isFeature)) {
		add(`${SCENARIOS_OUT}/${file.replace(/^src\//, '')}.spec.js`, 'changed');
	}
	const sources = relevant.filter((file) => file.startsWith('src/') && !isFeature(file));
	for (const module of importers(sources)) {
		const why = sources.includes(module) ? 'changed' : 'imports a changed file';
		if (isTest(module)) {
			add(module, why);
		} else if (isStep(module)) {
			// A step can serve any feature file; scenarios are few and quick.
			add(`${SCENARIOS_OUT}/`, `${module} ${why}`);
		} else if (isRouteFile(module)) {
			const dir = nearestTestDir(module);
			if (dir) {
				testsIn(dir).forEach((target) => add(target, `${module} ${why}`));
			}
		}
	}
	return { targets: reasons };
}

const { base, dryRun, extra } = parseArgs(process.argv.slice(2));
const changed = changedFiles(base);
const result = plan(changed);

let filters = [];
if (result.everything) {
	console.log(`Whole suite: ${result.everything.join(', ')} affects every page or test.`);
} else if (result.targets.size === 0) {
	console.log(`No E2E test is affected by the ${changed.length} changed file(s) since ${base}.`);
	process.exit(0);
} else {
	console.log(`Affected since ${base}:`);
	for (const [target, why] of result.targets) {
		console.log(`  ${target}  (${why})`);
	}
	// Playwright reads each filter as a regex; route folders hold ( ) [ ].
	filters = [...result.targets.keys()].map(escapeRegex);
}
if (dryRun) {
	process.exit(0);
}

const run = (tool, args) => {
	const { status } = spawnSync(bin(tool), args, { stdio: 'inherit' });
	if (status !== 0) {
		process.exit(status ?? 1);
	}
};
run('svelte-kit', ['sync']);
run('bddgen', []);
// --no-deps: a subset must not pull in the explore project, which depends on all the others.
run('playwright', ['test', ...(result.everything ? [] : ['--no-deps']), ...filters, ...extra]);
