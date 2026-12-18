// Opens a GitHub issue for each new unresolved Sentry issue (.github/workflows/sentry-issues.yml).
// Sentry's own GitHub issue creation needs a paid plan; this does the same with the
// Sentry API and `gh`, on the free one.
//
//   SENTRY_AUTH_TOKEN=… node scripts/sentry-issues.mjs [--dry-run]
//
// A GitHub issue keeps its Sentry issue's short id on a line of its own, and every
// issue it opens has the `sentry` label, so a run reads those back and never opens
// a second issue for the same Sentry issue, closed ones included. Reading the
// labelled issues, not GitHub search, means an issue opened a minute ago counts too.
//
// The repository is public: the body holds only what Sentry shows as the issue's
// title and where it happened, its counts and a link. Never add event data, tags or
// breadcrumbs; the app's Sentry options keep AI input and keys out, but an issue
// body is published to everyone.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const token = process.env.SENTRY_AUTH_TOKEN;
const base = (process.env.SENTRY_URL || 'https://sentry.io').replace(/\/$/, '');
const org = process.env.SENTRY_ORG || 'erik-portin-vz';
const project = process.env.SENTRY_PROJECT || 'tusch';
// Sentry search syntax. Only errors seen in the last 14 days, so the first run doesn't
// open an issue for every old one.
const query = process.env.SENTRY_QUERY || 'is:unresolved level:[error,fatal] lastSeen:-14d';
// A burst of new errors opens at most this many issues per run; the rest wait.
const maxNew = Number(process.env.MAX_NEW_ISSUES || 10);
const dryRun = process.argv.includes('--dry-run');
const label = 'sentry';
const labels = [label, 'type:bug'];

if (!token) {
	console.error('SENTRY_AUTH_TOKEN is not set.');
	process.exit(2);
}

// `gh` from a fixed system folder, never the first one on PATH: a writable folder there
// could hold another `gh`, and this one runs with the GitHub token.
const GH_DIRS = ['/usr/bin', '/usr/local/bin', '/opt/homebrew/bin'];
const ghPath = GH_DIRS.map((dir) => `${dir}/gh`).find((file) => existsSync(file));

function gh(...args) {
	if (!ghPath) {
		throw new Error(`gh is not installed in ${GH_DIRS.join(', ')}.`);
	}
	return execFileSync(ghPath, args, { encoding: 'utf8' });
}

async function sentryIssues() {
	const params = new URLSearchParams({ query, limit: '100', sort: 'date' });
	const url = `${base}/api/0/projects/${org}/${project}/issues/?${params}`;
	const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
	if (!response.ok) {
		throw new Error(`Sentry answered ${response.status} for ${org}/${project}.`);
	}
	return response.json();
}

function knownShortIds() {
	const issues = JSON.parse(
		gh('issue', 'list', '--label', label, '--state', 'all', '--limit', '1000', '--json', 'body'),
	);
	const ids = new Set();
	for (const { body } of issues) {
		for (const [, id] of body.matchAll(/^Sentry issue: (\S+)$/gm)) {
			ids.add(id);
		}
	}
	return ids;
}

function oneLine(text, max) {
	const line = String(text ?? '')
		.replace(/\s+/g, ' ')
		.trim();
	return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}

function body(issue) {
	return [
		`Sentry reported a new ${issue.level ?? 'error'} in production.`,
		'',
		`- **Error:** \`${oneLine(issue.title, 200).replaceAll('`', "'")}\``,
		`- **Where:** \`${oneLine(issue.culprit, 200).replaceAll('`', "'") || 'unknown'}\``,
		`- **Events:** ${issue.count}, **users:** ${issue.userCount}`,
		`- **First seen:** ${issue.firstSeen}, **last seen:** ${issue.lastSeen}`,
		`- **Details:** ${issue.permalink}`,
		'',
		'Opened by `.github/workflows/sentry-issues.yml`. Add a `status:*` label to send it into the pipeline.',
		'',
		`Sentry issue: ${issue.shortId}`,
	].join('\n');
}

const known = knownShortIds();
const fresh = (await sentryIssues()).filter((issue) => !known.has(issue.shortId));
console.log(`${fresh.length} Sentry issue(s) without a GitHub issue.`);

if (!dryRun && fresh.length > 0) {
	gh(
		'label',
		'create',
		label,
		'--color',
		'362d59',
		'--description',
		'Reported by Sentry',
		'--force',
	);
}

for (const issue of fresh.slice(0, maxNew)) {
	const title = `Sentry: ${oneLine(issue.title, 120)}`;
	if (dryRun) {
		console.log(`Would open "${title}" (${issue.shortId}).`);
		continue;
	}
	const url = gh(
		'issue',
		'create',
		'--title',
		title,
		'--body',
		body(issue),
		...labels.flatMap((l) => ['--label', l]),
	);
	console.log(`Opened ${url.trim()} for ${issue.shortId}.`);
}

if (fresh.length > maxNew) {
	console.log(`${fresh.length - maxNew} more wait for the next run (MAX_NEW_ISSUES=${maxNew}).`);
}
