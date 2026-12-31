// Lets many robots loose in the mocked app for as long as you like, and keeps what they broke
// (docs/rules/testing.md, "Stress testing"). Never calls the real AI.
//
//   pnpm stress                       10 minutes
//   pnpm stress --for 8h              overnight; also s and m
//   pnpm stress --robots 4            how many at once (3)
//   pnpm stress --port 4300           the preview server's port (4273)
//
// It builds the app, makes comics through the UI, and starts each robot in one of them: at
// another place, screen size and setting each round. stress-results/ then holds a trace of each
// kind of violation, and summary.json what was run and found.
import { spawn, spawnSync } from 'node:child_process';
import {
	copyFileSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { roundOf } from './stress-rounds.mjs';
import { readRun } from './stress-trace.mjs';

const RESULTS = 'stress-results';
const TRACES = `${RESULTS}/traces`;
const SPEC = 'src/tests/stress/spec.ts';
const BOMBADIL = 'node_modules/.bin/bombadil';
/** One robot's life, and how long robots share a start before the next. */
const RUN = 45;
const ROUND = Number(process.env.STRESS_ROUND ?? 180);
/** Traces kept of each kind of violation: enough to replay, without filling the disk. */
const KEEP = 4;

const { values: options } = parseArgs({
	// `pnpm stress -- --for 1h` passes the `--` on.
	args: process.argv.slice(2).filter((arg) => arg !== '--'),
	options: {
		for: { type: 'string', default: '10m' },
		robots: { type: 'string', default: '3' },
		port: { type: 'string', default: '4273' },
	},
});

function seconds(text) {
	const match = /^(\d+)([smh])$/.exec(text);
	if (!match) {
		throw new Error(`--for ${text}: write a number and s, m or h, such as 8h`);
	}
	return Number(match[1]) * { s: 1, m: 60, h: 3600 }[match[2]];
}

function run(command, args, env = {}) {
	const { status } = spawnSync(command, args, {
		stdio: 'inherit',
		env: { ...process.env, ...env },
	});
	if (status !== 0) {
		throw new Error(`${command} ${args.join(' ')} failed`);
	}
}

async function answering(url) {
	for (let tries = 0; tries < 60; tries += 1) {
		try {
			return (await fetch(url)).ok;
		} catch {
			await new Promise((done) => setTimeout(done, 500));
		}
	}
	throw new Error(`Nothing answers at ${url}`);
}

/** The files a robot can import: a comic and a backup, whole and cut short, and another. */
function writeImports(seed) {
	const { comics } = JSON.parse(seed.local.comics_db);
	const file = readFileSync('src/tests/fixtures/comic-file-v1.json', 'utf8');
	const line = JSON.stringify(JSON.parse(file));
	const backup = `{"format":"tusch-library","version":1,"count":2,"comics":[\n${line},\n${line}\n]}`;
	const files = {
		'comic.json': file,
		'comic-cut.json': file.slice(0, file.length / 2),
		'backup.json': backup,
		'backup-cut.json': backup.slice(0, backup.length - 200),
		'other.json': JSON.stringify({ comics: comics.length }),
	};
	mkdirSync(`${RESULTS}/files`, { recursive: true });
	for (const [name, text] of Object.entries(files)) {
		writeFileSync(`${RESULTS}/files/${name}`, text);
	}
	return [
		...Object.keys(files).map((name) => `${RESULTS}/files/${name}`),
		'static/icon-512.png',
		'static/icon.svg',
	].map((file) => resolve(file));
}

const url = `http://localhost:${options.port}`;
const length = seconds(options.for);
rmSync(RESULTS, { recursive: true, force: true });
mkdirSync(TRACES, { recursive: true });

const mocked = { PLAYWRIGHT_TEST: 'true', VITE_CONFIG_NATIVE_IGNORE_WARNING: 'true' };
run('npm', ['run', 'build'], mocked);
const server = spawn(
	'node_modules/.bin/vite',
	['preview', '--port', options.port, '--strictPort', '--bypass-lock'],
	{ stdio: 'ignore', env: { ...process.env, ...mocked } },
);
server.on('exit', (code) => {
	if (code !== null) {
		console.error(`The preview server stopped (${code}): is port ${options.port} taken?`);
		process.exit(1);
	}
});
process.on('exit', () => server.kill());
for (const signal of ['SIGINT', 'SIGTERM']) {
	process.on(signal, () => process.exit(130));
}
await answering(url);

const seedFile = resolve(RESULTS, 'seed.json');
run('node_modules/.bin/playwright', ['test', '-c', 'src/tests/stress/playwright.config.ts'], {
	STRESS_URL: url,
	STRESS_SEED: seedFile,
});
const seed = JSON.parse(readFileSync(seedFile, 'utf8'));
seed.local.stress_files = JSON.stringify(writeImports(seed));
writeFileSync('dist/stress-seed.json', JSON.stringify(seed));
copyFileSync('src/tests/stress/start.html', 'dist/stress-start.html');

// Playwright's headless shell: in full Chromium every robot after a worker's first times out
// taking its screenshot.
const { chromium } = await import('@playwright/test');
const shell = chromium.executablePath().replace(/chromium-(\d+).*/, 'chromium_headless_shell-$1');
const shellDir = readdirSync(shell).find((name) => name.startsWith('chrome-headless-shell'));
const CHROME = `${shell}/${shellDir}/chrome-headless-shell`;

const git = spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
const summary = {
	commit: git,
	started: new Date().toISOString(),
	ended: null,
	asked: options.for,
	robots: Number(options.robots),
	rounds: [],
	runs: 0,
	errored: 0,
	errors: {},
	actions: 0,
	seconds: 0,
	actionKinds: {},
	views: {},
	findings: {},
};
const save = () => writeFileSync(`${RESULTS}/summary.json`, JSON.stringify(summary, null, '\t'));
const add = (into, counts) => {
	for (const [name, count] of Object.entries(counts)) {
		into[name] = (into[name] ?? 0) + count;
	}
};

function keepFinding(violation, trace, round) {
	const known = summary.findings[violation.key];
	const finding = (summary.findings[violation.key] ??= {
		property: violation.property,
		detail: violation.detail,
		runs: 0,
		first: new Date().toISOString(),
		traces: [],
	});
	finding.runs += 1;
	if (!known) {
		console.log(`NEW ${violation.key}`);
	}
	if (finding.traces.length < KEEP) {
		finding.traces.push({ trace, state: violation.state, url: violation.url, round });
		return true;
	}
	return false;
}

async function play(number) {
	const round = roundOf(number, seed);
	const base = `round-${number}`;
	const args = [
		...['browser', 'fuzz', '--swarm', '--headless', '--chrome-variant', 'headless-shell'],
		...['--parallelism', options.robots],
		...['--time-limit-fuzz', `${ROUND}s`, '--time-limit-run', `${RUN}s`],
		...['--width', String(round.width), '--height', String(round.height)],
		...seed.cookies.flatMap((cookie) => ['--cookie', cookie]),
		...['--output-path', `${RESULTS}/${base}.bin`],
		`${url}/stress-start.html?${round.query}`,
		SPEC,
	];
	await new Promise((done) => {
		const robots = spawn(BOMBADIL, args, { stdio: 'ignore', env: { ...process.env, CHROME } });
		robots.on('close', done);
	});
	const names = readdirSync(RESULTS).filter((name) => name.startsWith(`${base}-`));
	for (const name of names) {
		const read = await readRun(BOMBADIL, `${RESULTS}/${name}`);
		summary.runs += 1;
		if (read.error) {
			summary.errored += 1;
			add(summary.errors, { [read.error]: 1 });
		}
		summary.actions += read.actions;
		summary.seconds += read.seconds;
		add(summary.actionKinds, read.actionKinds);
		add(summary.views, read.views);
		const wanted = read.violations.map((each) => keepFinding(each, name, round.name));
		if (wanted.some(Boolean)) {
			renameSync(`${RESULTS}/${name}`, `${TRACES}/${name}`);
		} else {
			rmSync(`${RESULTS}/${name}`);
		}
	}
	summary.rounds.push({ ...round, number, runs: names.length });
	save();
	console.log(
		`round ${number} (${round.name}): ${names.length} runs, ${summary.errored} errored so far, ${summary.actions} actions, ${Object.keys(summary.findings).length} kinds of violation`,
	);
}

const end = Date.now() + length * 1000;
for (let number = 0; Date.now() < end; number += 1) {
	await play(number);
}
summary.ended = new Date().toISOString();
save();
console.log(`DONE ${summary.runs} runs, ${summary.actions} actions`);
process.exit(0);
