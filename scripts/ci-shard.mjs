// Deals the tests into CI's E2E shards by how long each took last time
// (docs/rules/workflow.md, "CI").
//
//   node scripts/ci-shard.mjs <current>/<total> <list.json> [durations.json] > shard.txt
//   node scripts/ci-shard.mjs durations <report.json> > durations.json
//
// <list.json> is `playwright test --list --reporter json`. The output is a test list
// for `playwright test --test-list`. Playwright's own --shard gives each shard one
// contiguous slice of the sorted tests, so the slow comic and panel files, which sort
// together, all landed in one shard. Dealt one at a time by count, one shard still ran
// 100 seconds longer than the others, and the slowest shard is how long CI takes.
//
// So the slowest test goes first, each to the shard with the least time so far.
// [durations.json] maps a test to its milliseconds, written by the second form from the
// JSON report of a run on main. A test it doesn't know counts as the median, and with no
// file every test counts the same, which deals them one at a time as before. Every shard
// must be given the same two files: each works out the whole deal and prints its share.
import { readFileSync } from 'node:fs';

/** The same key in a list and in a report, wherever each was written. */
const fileKey = (file) => file.replace(/^.*?(?=\.features-gen\/)/, '');

/** Every test of a list or a report: its line for --test-list, and its time if it ran. */
function testsOf(file) {
	const tests = [];
	const ambiguous = [];
	function walk(suite, titles) {
		for (const spec of suite.specs ?? []) {
			const path = [fileKey(suite.file), ...titles, spec.title];
			if (path.some((part) => part.includes('›'))) {
				ambiguous.push(path.join(' / '));
			}
			for (const { projectName, results } of spec.tests) {
				tests.push({
					line: [`[${projectName}]`, ...path].join(' › '),
					ms: (results ?? []).reduce((sum, { duration }) => sum + (duration ?? 0), 0),
				});
			}
		}
		for (const child of suite.suites ?? []) {
			walk(child, [...titles, child.title]);
		}
	}
	for (const suite of JSON.parse(readFileSync(file, 'utf8')).suites) {
		walk(suite, []);
	}
	return { tests, ambiguous };
}

function readDurations(file) {
	if (!file) {
		return {};
	}
	try {
		return JSON.parse(readFileSync(file, 'utf8'));
	} catch {
		// No run on main has saved one yet, or it is unreadable: every test counts the same.
		return {};
	}
}

function median(numbers) {
	const sorted = [...numbers].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)] ?? 1;
}

/** The shard (0-based) of each line: slowest first, each to the lightest shard so far. */
function deal(lines, durations, total) {
	const known = lines.map((line) => durations[line]).filter((ms) => ms > 0);
	const fallback = median(known);
	const weighted = lines
		.map((line) => ({ line, ms: durations[line] > 0 ? durations[line] : fallback }))
		.sort((a, b) => b.ms - a.ms || (a.line < b.line ? -1 : 1));
	const load = new Array(total).fill(0);
	const shardOf = new Map();
	for (const { line, ms } of weighted) {
		const lightest = load.indexOf(Math.min(...load));
		load[lightest] += ms;
		shardOf.set(line, lightest);
	}
	return { shardOf, load };
}

const [first, inputFile, durationsFile] = process.argv.slice(2);

if (first === 'durations' && inputFile) {
	const entries = testsOf(inputFile)
		.tests.filter(({ ms }) => ms > 0)
		.map(({ line, ms }) => [line, Math.round(ms)]);
	console.log(JSON.stringify(Object.fromEntries(entries)));
} else {
	const [current, total] = (first ?? '').split('/').map(Number);
	if (!inputFile || !(current >= 1 && current <= total)) {
		console.error(
			'usage: node scripts/ci-shard.mjs <current>/<total> <list.json> [durations.json]\n' +
				'       node scripts/ci-shard.mjs durations <report.json>',
		);
		process.exit(2);
	}
	const { tests, ambiguous } = testsOf(inputFile);
	// Playwright splits each line of the list on ›: a title holding one matches no test.
	if (ambiguous.length > 0) {
		console.error(`Test titles must not contain ›:\n${ambiguous.join('\n')}`);
		process.exit(1);
	}
	const lines = tests.map(({ line }) => line);
	const { shardOf, load } = deal(lines, readDurations(durationsFile), total);
	console.error(`Seconds per shard: ${load.map((ms) => Math.round(ms / 1000)).join(', ')}`);
	// In the list's own order, so a shard's run reads like any other.
	console.log(lines.filter((line) => shardOf.get(line) === current - 1).join('\n'));
}
