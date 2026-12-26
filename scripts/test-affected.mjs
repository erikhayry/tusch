// Runs only the E2E scenarios a change can affect: a quick local check while working
// (docs/rules/testing.md, "Running"). CI and the push before a PR still run everything.
//
//   pnpm test:affected                 changes since origin/main, committed or not
//   pnpm test:affected --base <ref>    changes since <ref>
//   pnpm test:affected --dry-run       print what would run and why, run nothing
//   pnpm test:affected --fast          never the whole suite (below)
//   pnpm test:affected -- <args>       extra arguments for `playwright test`
//
// Scenarios live by place, in src/tests/e2e/<area>/. A changed feature file runs its
// scenarios, and a changed step or page object runs its area's. A changed app module
// maps to areas through its importers (dependency-cruiser, the same graph `lint:deps`
// checks): each component it reaches under src/lib/components/<name>/ runs the area of
// that name. A change to markup or styles also runs the checks over every view, in the
// `app` area. When no area matches, or a file every page or scenario depends on changed,
// it runs the whole suite. It is a heuristic for speed, not proof.
//
// --fast is for an agent's loop on GitHub, where the whole suite takes most of the hour its
// token lasts (docs/rules/workflow.md, "An agent's GitHub token lasts 60 minutes"). A file
// every page depends on then runs only the checks over every view, and a file that maps to
// no area runs nothing more, as does one that reaches more than two areas. CI runs
// everything on the PR.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const E2E = 'src/tests/e2e';
const SCENARIOS_OUT = '.features-gen/scenarios';

/** Every page depends on these, or every scenario does: any change runs the whole suite. */
const EVERYTHING = [
	/^messages\//,
	/^project\.inlang\//,
	/^index\.html$/,
	/^src\/main\.ts$/,
	/^src\/styles\//,
	/^src\/lib\/components\/app\//,
	// The harness: bdd.ts, gotoHydrated, the keyboard and storage helpers, shared steps.
	new RegExp(String.raw`^${E2E}/[^/]+\.ts$`),
	new RegExp(`^${E2E}/steps/`),
	/^static\//,
	/^(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml)$/,
	/^(playwright|vite)\.config\./,
	/^tsconfig\.json$/,
];

/** Changes no scenario can see. */
const NOTHING = [
	/^docs\//,
	/^changelog\//,
	/^repos\//,
	/^\.github\//,
	/^\.claude\//,
	/^[^/]+\.md$/,
	/\.test\.ts$/,
];

/** With --fast, a file that reaches more areas than this runs the checks over every view instead. */
const MAX_FAST_AREAS = 2;

/** The area that holds the checks over every view (testing.md, "Accessibility"). */
const VIEW_CHECKS = `${SCENARIOS_OUT}/app/`;

const areaOf = (file) => file.slice(E2E.length + 1).split('/')[0];
const isMarkup = (file) => file.endsWith('.css') || file.startsWith('src/lib/components/');
const componentOf = (file) => /^src\/lib\/components\/([^/]+)\//.exec(file)?.[1];
const hasArea = (area) => existsSync(`${E2E}/${area}`);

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
		fast: own.includes('--fast'),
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

/** What a changed E2E file runs, and why: its own scenarios, or its area's. */
const e2eTarget = (file) =>
	file.endsWith('.feature')
		? [`${SCENARIOS_OUT}/${file.slice(E2E.length + 1)}.spec.js`, 'changed']
		: [`${SCENARIOS_OUT}/${areaOf(file)}/`, `${file} changed`];

/** What a changed source file runs, each with why, and whether any area imports it. */
function reachedBy(file, fast) {
	const areas = importers([file])
		.map(componentOf)
		.filter((name) => name && name !== 'app' && hasArea(name));
	const reached = new Set(areas);
	const mapped = areas.length > 0;
	if (fast && reached.size > MAX_FAST_AREAS && hasArea('app')) {
		return { mapped, targets: [[VIEW_CHECKS, `${file} reaches ${reached.size} areas`]] };
	}
	const targets = [...reached].map((area) => [
		`${SCENARIOS_OUT}/${area}/`,
		`${file} reaches the ${area} components`,
	]);
	return { mapped, targets };
}

function plan(changed, fast) {
	const reasons = new Map();
	const add = (target, why) => reasons.set(target, reasons.get(target) ?? why);

	const affectsEverything = (file) => EVERYTHING.some((re) => re.test(file));
	const everything = changed.filter(affectsEverything);
	if (everything.length > 0 && !fast) {
		return { everything };
	}
	if (everything.length > 0 && hasArea('app')) {
		add(VIEW_CHECKS, `${everything[0]} affects every page`);
	}
	const relevant = changed.filter(
		(file) => !affectsEverything(file) && !NOTHING.some((re) => re.test(file)),
	);
	const markup = relevant.find(isMarkup);
	// The checks over every view arrive in #628; until then there is no `app` area.
	if (markup && hasArea('app')) {
		add(VIEW_CHECKS, `${markup} changes markup or styles`);
	}
	for (const file of relevant.filter((file) => file.startsWith(`${E2E}/`))) {
		add(...e2eTarget(file));
	}
	const sources = relevant.filter((file) => file.startsWith('src/') && !file.startsWith(`${E2E}/`));
	const unmapped = [];
	for (const file of sources) {
		const { mapped, targets } = reachedBy(file, fast);
		if (!mapped) {
			unmapped.push(file);
		}
		for (const target of targets) {
			add(...target);
		}
	}
	if (unmapped.length > 0 && !fast) {
		return { everything: unmapped.map((file) => `${file} (no area)`) };
	}
	return { targets: reasons };
}

const { base, dryRun, fast, extra } = parseArgs(process.argv.slice(2));
const changed = changedFiles(base);
const result = plan(changed, fast);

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
	// Playwright reads each filter as a regex.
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
run('bddgen', []);
// --no-deps: a subset must not pull in the explore project, which depends on all the others.
run('playwright', ['test', ...(result.everything ? [] : ['--no-deps']), ...filters, ...extra]);
