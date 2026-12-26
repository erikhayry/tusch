// Checks the CSS Modules (docs/rules/styling.md, "Stylelint and CSS Modules"): every class
// a component uses exists in the module it imports, every class in a module is used, and
// every module is imported. Run by `pnpm run lint:css-modules` (part of `pnpm run lint`).
// It reads `src/` under the current directory, so the tests run it from a temporary copy
// instead of passing paths in (no path comes from the command line).
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import postcss from 'postcss';
import selectorParser from 'postcss-selector-parser';

const SRC = 'src';
// Paraglide's output is generated, and holds no styles.
const GENERATED_DIR = path.join(SRC, 'lib', 'paraglide');
const MODULE_IMPORT = /import\s+(\w+)\s+from\s+['"](\.{1,2}\/[^'"]+\.module\.css)['"]/g;

async function filesUnder(dir) {
	const entries = await readdir(dir, { withFileTypes: true });
	const nested = await Promise.all(
		entries.map(async (entry) => {
			const full = path.join(dir, entry.name);
			if (entry.isDirectory()) {
				return full === GENERATED_DIR ? [] : filesUnder(full);
			}
			return [full];
		}),
	);
	return nested.flat();
}

/** The class names a module defines, from every selector in it. */
function classesIn(css, file) {
	const classes = new Set();
	postcss.parse(css, { from: file }).walkRules((rule) => {
		// Keyframe stops (`from`, `50%`) are not selectors.
		if (rule.parent?.type === 'atrule' && /keyframes$/i.test(rule.parent.name)) {
			return;
		}
		selectorParser((selectors) => {
			selectors.walkClasses((node) => {
				classes.add(node.value);
			});
		}).processSync(rule.selector);
	});
	return classes;
}

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

/** How a file reads the classes of the module it imports as `name`. */
function usesIn(code, name) {
	const used = new Set();
	const dynamic = [];
	const access = new RegExp(String.raw`\b${escapeRegex(name)}(?:\.(\w+)|\[([^\]]*)\])`, 'g');
	for (const [whole, dotted, bracketed] of code.matchAll(access)) {
		if (dotted) {
			used.add(dotted);
			continue;
		}
		const literal = /^\s*(['"])([^'"]+)\1\s*$/.exec(bracketed);
		if (literal) {
			used.add(literal[2]);
		} else {
			dynamic.push(whole);
		}
	}
	return { used, dynamic };
}

const files = await filesUnder(SRC);
const modules = new Map();
for (const file of files.filter((file) => file.endsWith('.module.css'))) {
	modules.set(file, { classes: classesIn(await readFile(file, 'utf8'), file), used: new Set() });
}

const problems = [];
for (const file of files.filter((file) => file.endsWith('.ts'))) {
	const code = await readFile(file, 'utf8');
	for (const [, name, specifier] of code.matchAll(MODULE_IMPORT)) {
		const target = path.join(path.dirname(file), specifier);
		const module = modules.get(target);
		if (!module) {
			problems.push(`${file}: imports ${specifier}, which doesn't exist`);
			continue;
		}
		const { used, dynamic } = usesIn(code, name);
		for (const access of dynamic) {
			problems.push(`${file}: ${access} picks a class at run time; name each class instead`);
		}
		for (const className of used) {
			module.used.add(className);
			if (!module.classes.has(className)) {
				problems.push(`${file}: uses "${className}", which ${specifier} doesn't define`);
			}
		}
		module.imported = true;
	}
}
for (const [file, module] of modules) {
	if (!module.imported) {
		problems.push(`${file}: no component imports it`);
		continue;
	}
	for (const className of module.classes) {
		if (!module.used.has(className)) {
			problems.push(`${file}: "${className}" is never used`);
		}
	}
}

if (problems.length > 0) {
	for (const problem of problems) {
		console.error(problem);
	}
	console.error(`CSS Modules: ${problems.length} problem(s)`);
	process.exitCode = 1;
} else {
	console.log(`CSS Modules: ${modules.size} module(s), every class defined and used`);
}
