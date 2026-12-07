// Deals the tests round-robin into CI's E2E shards (docs/rules/workflow.md, "CI").
//
//   node scripts/ci-shard.mjs <current>/<total> <list.json> > shard.txt
//
// <list.json> is `playwright test --list --reporter json`. The output is a test list
// for `playwright test --test-list`. Playwright's own --shard gives each shard one
// contiguous slice of the sorted tests, so the slow comic and panel files, which sort
// together, all landed in one shard. Dealt one at a time, every shard gets its share.
import { readFileSync } from 'node:fs';

const [shard, listFile] = process.argv.slice(2);
const [current, total] = (shard ?? '').split('/').map(Number);
if (!listFile || !(current >= 1 && current <= total)) {
	console.error('usage: node scripts/ci-shard.mjs <current>/<total> <list.json>');
	process.exit(2);
}

const lines = [];
const ambiguous = [];
function walk(suite, titles) {
	for (const spec of suite.specs ?? []) {
		const path = [suite.file, ...titles, spec.title];
		if (path.some((part) => part.includes('›'))) {
			ambiguous.push(path.join(' / '));
		}
		for (const { projectName } of spec.tests) {
			lines.push([`[${projectName}]`, ...path].join(' › '));
		}
	}
	for (const child of suite.suites ?? []) {
		walk(child, [...titles, child.title]);
	}
}
for (const file of JSON.parse(readFileSync(listFile, 'utf8')).suites) {
	walk(file, []);
}
// Playwright splits each line of the list on ›: a title holding one matches no test.
if (ambiguous.length > 0) {
	console.error(`Test titles must not contain ›:\n${ambiguous.join('\n')}`);
	process.exit(1);
}
console.log(lines.filter((_, index) => index % total === current - 1).join('\n'));
