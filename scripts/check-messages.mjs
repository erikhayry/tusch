// Checks the locale files: every locale has the same message keys, and every key is
// used as `m.<key>` in the app. Run by `pnpm run lint:messages` (part of `pnpm run lint`).
// Optional arguments (tests use temporary copies): messages dir, then source dir.
// Only the repository and the OS temp dir are accepted, so an argument can't point the
// script at anything else on disk.
import { readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const allowedRoots = [root, tmpdir()].map((dir) => path.resolve(dir));

// Every filesystem read goes through checkedPath, so no path reaches fs unless it is
// under an allowed root (checked at the call, not once for the arguments).
function checkedPath(target) {
	const resolved = path.resolve(target);
	const inside = allowedRoots.some(
		(base) => resolved === base || resolved.startsWith(base + path.sep),
	);
	if (!inside) {
		console.error(`Refusing ${resolved}: only the repository and the temp dir are allowed`);
		process.exit(2);
	}
	return resolved;
}

const messagesDir = checkedPath(process.argv[2] ?? path.join(root, 'messages'));
const srcDir = checkedPath(process.argv[3] ?? path.join(root, 'src'));

// Paraglide generates its own output from the locale files; it is not a user of them.
const GENERATED_DIR = path.join(srcDir, 'lib', 'paraglide');
// `$schema` is the inlang editor's pointer, not a message.
const SCHEMA_KEY = '$schema';
const MESSAGE_USE = /\bm\.(\w+)/g;

async function loadLocales(dir) {
	const base = checkedPath(dir);
	const files = (await readdir(base)).filter((file) => file.endsWith('.json')).sort();
	const contents = await Promise.all(
		files.map((file) => readFile(checkedPath(path.join(base, file)), 'utf8')),
	);
	const locales = new Map();
	files.forEach((file, index) => {
		const messages = JSON.parse(contents[index]);
		delete messages[SCHEMA_KEY];
		locales.set(file, new Set(Object.keys(messages)));
	});
	return locales;
}

async function sourceFiles(dir) {
	const entries = await readdir(checkedPath(dir), { withFileTypes: true });
	const nested = await Promise.all(
		entries.map(async (entry) => {
			const full = path.join(dir, entry.name);
			if (entry.isDirectory()) {
				return full === GENERATED_DIR ? [] : sourceFiles(full);
			}
			return /\.(ts|svelte)$/.test(entry.name) ? [full] : [];
		}),
	);
	return nested.flat();
}

async function usedKeys(dir) {
	const used = new Set();
	const contents = await Promise.all(
		(await sourceFiles(dir)).map((file) => readFile(checkedPath(file), 'utf8')),
	);
	for (const content of contents) {
		for (const match of content.matchAll(MESSAGE_USE)) {
			used.add(match[1]);
		}
	}
	return used;
}

const locales = await loadLocales(messagesDir);
const allKeys = new Set([...locales.values()].flatMap((keys) => [...keys]));
const used = await usedKeys(srcDir);
const problems = [];

for (const [file, keys] of locales) {
	for (const key of allKeys) {
		if (!keys.has(key)) {
			problems.push(`${file}: missing key "${key}" (another locale has it)`);
		}
	}
	for (const key of keys) {
		if (!used.has(key)) {
			problems.push(`${file}: unused key "${key}" (no m.${key} in src)`);
		}
	}
}

if (problems.length > 0) {
	for (const problem of problems) {
		console.error(problem);
	}
	console.error(`Messages: ${problems.length} problem(s)`);
	process.exitCode = 1;
} else {
	console.log(`Messages: ${allKeys.size} keys in ${locales.size} locales, all used`);
}
