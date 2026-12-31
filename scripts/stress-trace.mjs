// Reads one robot's trace for the stress test (stress-test.mjs): what it did, and each kind of
// violation once, at the state it first showed in.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

const IDS = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

/** An address without the ids, so the same view counts once. */
const viewOf = (url) => {
	const { pathname, searchParams } = new URL(url);
	const mode = searchParams.get('mode');
	return pathname.replace(IDS, '…') + (mode ? `?mode=${mode}` : '');
};

/** Every value a violation's formula read, wherever the formula nests it. */
function snapshotsIn(value, found = []) {
	if (Array.isArray(value)) {
		value.forEach((each) => snapshotsIn(each, found));
	} else if (value !== null && typeof value === 'object') {
		if (Array.isArray(value.snapshots)) {
			found.push(...value.snapshots.map((snapshot) => snapshot.value));
		}
		Object.values(value).forEach((each) => snapshotsIn(each, found));
	}
	return found;
}

/** A CSS Modules class without its hash and line, so a rebuild keeps the kind. */
const plain = (className) =>
	(className.match(/_[A-Za-z]\w*?_\w{5}_\d+/g) ?? [])
		.map((name) => name.replace(/_\w{5}_\d+$/, ''))
		.filter((name) => name !== '_waiting')
		.join('');

/** What tells one violation of a property from another: the message, or what stuck out. */
function detailOf(property, violation, view) {
	const values = snapshotsIn(violation);
	const detail = JSON.stringify(values).replace(IDS, '…').slice(0, 1500);
	const sticking = values.flatMap((value) => value?.wide ?? []);
	const message = /Uncaught|Error|fail/i.test(detail)
		? detail.replace(/\d+/g, 'n').slice(0, 160)
		: '';
	const about =
		sticking.length > 0
			? sticking
					.slice(0, 3)
					.map(({ className, tag }) => plain(className) || tag)
					.join(' ')
			: message || view;
	return { key: [property, about].join(' | '), detail };
}

export async function readRun(bombadil, file) {
	const trace = spawn(bombadil, ['trace', file, '--json'], { stdio: ['ignore', 'pipe', 'ignore'] });
	const result = {
		actions: 0,
		seconds: 0,
		actionKinds: {},
		views: {},
		violations: [],
		error: null,
	};
	const seen = new Set();
	let first = null;
	const count = (counts, name) => {
		counts[name] = (counts[name] ?? 0) + 1;
	};
	for await (const line of createInterface({ input: trace.stdout })) {
		const { index, metadata, error } = JSON.parse(line);
		if (error) {
			result.error = error.message;
		}
		if (!metadata) {
			continue;
		}
		first ??= metadata.timestamp;
		result.seconds = (metadata.timestamp - first) / 1e6;
		const { action, state, violations } = metadata;
		if (action !== null) {
			result.actions += 1;
			count(result.actionKinds, typeof action === 'string' ? action : Object.keys(action)[0]);
		}
		const view = viewOf(state.url);
		count(result.views, view);
		for (const { name, violation } of violations ?? []) {
			const { key, detail } = detailOf(name, violation, view);
			if (!seen.has(key)) {
				seen.add(key);
				result.violations.push({ key, detail, property: name, state: index, url: state.url });
			}
		}
	}
	return result;
}
