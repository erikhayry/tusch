// Checks the locale files: every locale has the same message keys, and every key is
// used as `m.<key>` in the app. Run by `pnpm run lint:messages` (part of `pnpm run lint`).
// Optional arguments (tests use temporary copies): messages dir, then source dir.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const messagesDir = path.resolve(process.argv[2] ?? path.join(root, 'messages'));
const srcDir = path.resolve(process.argv[3] ?? path.join(root, 'src'));

// Paraglide generates its own output from the locale files; it is not a user of them.
const GENERATED_DIR = path.join(srcDir, 'lib', 'paraglide');
// `$schema` is the inlang editor's pointer, not a message.
const SCHEMA_KEY = '$schema';
const MESSAGE_USE = /\bm\.([A-Za-z_][A-Za-z0-9_]*)\b/g;

async function loadLocales(dir) {
	const files = (await readdir(dir)).filter((file) => file.endsWith('.json')).sort();
	const locales = new Map();
	for (const file of files) {
		const messages = JSON.parse(await readFile(path.join(dir, file), 'utf8'));
		delete messages[SCHEMA_KEY];
		locales.set(file, new Set(Object.keys(messages)));
	}
	return locales;
}

async function sourceFiles(dir) {
	const files = [];
	for (const entry of await readdir(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			if (full !== GENERATED_DIR) {
				files.push(...(await sourceFiles(full)));
			}
		} else if (/\.(ts|svelte)$/.test(entry.name)) {
			files.push(full);
		}
	}
	return files;
}

async function usedKeys(dir) {
	const used = new Set();
	for (const file of await sourceFiles(dir)) {
		for (const match of (await readFile(file, 'utf8')).matchAll(MESSAGE_USE)) {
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
