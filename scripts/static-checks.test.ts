// Each static check fails on a small bad example and passes on a good one (#623), so a
// config change that silently switches a rule off fails here. The messages check has its
// own scenario (REQ-342-2).
import { describe, expect, it } from '@effect/vitest';
import { ESLint } from 'eslint';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import stylelint from 'stylelint';

const ROOT = path.resolve(import.meta.dirname, '..');
const bin = (name: string) => path.join(ROOT, 'node_modules', '.bin', name);

function run(command: string, args: string[], cwd: string) {
	return new Promise<{ code: number; output: string }>((resolve) => {
		execFile(command, args, { cwd }, (error, stdout, stderr) => {
			const code = error ? (typeof error.code === 'number' ? error.code : 1) : 0;
			resolve({ code, output: `${stdout}${stderr}` });
		});
	});
}

/**
 * Runs `check` in a throwaway project holding `files`, then deletes it. `near` puts it
 * under the repo's node_modules, so its imports of `effect` resolve; the others go to the
 * system's temporary folder.
 */
async function inProject<T>(
	files: Record<string, string>,
	check: (dir: string) => Promise<T>,
	near = false,
): Promise<T> {
	const parent = near ? path.join(ROOT, 'node_modules', '.cache') : tmpdir();
	await mkdir(parent, { recursive: true });
	const dir = await mkdtemp(path.join(parent, 'static-check-'));
	try {
		for (const [file, content] of Object.entries(files)) {
			await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
			await writeFile(path.join(dir, file), content);
		}
		return await check(dir);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
}

describe('stylelint', () => {
	const lint = async (code: string) => {
		const { results } = await stylelint.lint({
			code,
			codeFilename: path.join(ROOT, 'src/lib/components/probe/probe.module.css'),
			configFile: path.join(ROOT, 'stylelint.config.js'),
		});
		return results.flatMap((result) => result.warnings.map((warning) => warning.rule));
	};

	it.each([
		['a rule outside a cascade layer', '.a { color: var(--ink); }', 'tusch/in-cascade-layer'],
		[
			'!important',
			'@layer components { .a { color: var(--ink) !important; } }',
			'declaration-no-important',
		],
		['an ID selector', '@layer components { #a { color: var(--ink); } }', 'selector-max-id'],
		[
			'a raw length outside the tokens',
			'@layer components { .a { margin: 4px; } }',
			'unit-disallowed-list',
		],
		[
			'a raw viewport length outside the tokens',
			'@layer components { .a { min-block-size: 100dvb; } }',
			'unit-disallowed-list',
		],
		[
			'a raw colour outside the tokens',
			'@layer components { .a { color: oklch(50% 0.1 20); } }',
			'declaration-property-value-disallowed-list',
		],
		[
			'a max-width media query',
			'@layer components { @media (max-width: 48em) { .a { color: var(--ink); } } }',
			'media-feature-name-disallowed-list',
		],
		[
			'another min-width',
			'@layer components { @media (min-width: 30em) { .a { color: var(--ink); } } }',
			'media-feature-name-value-allowed-list',
		],
		[
			'an outline outside :focus-visible',
			'@layer components { .a { outline: var(--focus-ring); } }',
			'tusch/outline-focus-visible',
		],
		[
			'a file with too many lines of code',
			`@layer components {\n${'.a { color: var(--ink); }\n'.repeat(249)}}`,
			'tusch/max-lines',
		],
	])('rejects %s', async (_, code, rule) => {
		expect(await lint(code)).toContain(rule);
	});

	it('accepts layered rules that use tokens', async () => {
		const code = `@layer components {
	.a:focus-visible { outline: var(--focus-ring); }
	@media (min-width: 48em) { .a { color: var(--ink); } }
}`;
		expect(await lint(code)).toEqual([]);
	});

	it('does not count comments and blank lines towards the file size', async () => {
		const code = `@layer components {\n${'/* why\n\nit is so */\n\n'.repeat(100)}${'.a { color: var(--ink); }\n'.repeat(248)}}`;
		expect(await lint(code)).toEqual([]);
	});
});

describe('ESLint', () => {
	const eslint = new ESLint({ cwd: ROOT });
	const lint = async (code: string, file = 'src/lib/probe.ts') => {
		const [result] = await eslint.lintText(code, { filePath: path.join(ROOT, file) });
		return (result?.messages ?? []).map((message) => message.ruleId);
	};

	it.each([
		[
			'a block without braces',
			'export function f(a: boolean) {\n\tif (a) return 1;\n\treturn 2;\n}\n',
			'curly',
		],
		[
			'a non-null assertion',
			'export const f = (a?: { b: number }) => a!.b;\n',
			'@typescript-eslint/no-non-null-assertion',
		],
		[
			'an import from repos/',
			"import { x } from '../../repos/effect/x';\nexport const y = x;\n",
			'no-restricted-imports',
		],
	])('rejects %s', async (_, code, rule) => {
		expect(await lint(code)).toContain(rule);
	});

	it('allows a non-null assertion in E2E code', async () => {
		const code = 'export const f = (a?: { b: number }) => a!.b;\n';
		expect(await lint(code, 'src/tests/e2e/probe.ts')).toEqual([]);
	});

	const lines = (count: number) => 'void 0;\n'.repeat(count);

	it.each([
		['app code', 'src/lib/probe.ts', 300],
		['a unit test', 'src/lib/probe.test.ts', 400],
		['E2E code', 'src/tests/e2e/probe.ts', 400],
	])('limits the lines of code in %s', async (_, file, max) => {
		expect(await lint(`// why\n\n${lines(max)}`, file)).not.toContain('max-lines');
		expect(await lint(lines(max + 1), file)).toContain('max-lines');
	});
});

describe('the Effect language service', () => {
	const check = (code: string) =>
		inProject(
			{
				'tsconfig.json': JSON.stringify({
					extends: path.join(ROOT, 'tsconfig.json'),
					include: ['probe.ts'],
				}),
				'probe.ts': code,
			},
			(dir) =>
				run(
					bin('effect-language-service'),
					['diagnostics', '--project', path.join(dir, 'tsconfig.json')],
					dir,
				),
			true,
		);

	it.each([
		[
			'a floating effect',
			"import { Effect } from 'effect';\nexport const f = () => {\n\tEffect.log('x');\n};\n",
			'floatingEffect',
		],
		[
			'yield without a star',
			"import { Effect } from 'effect';\nexport const f = Effect.gen(function* () {\n\tyield Effect.log('x');\n});\n",
			'missingStarInYieldEffectGen',
		],
		[
			'Date.now() instead of Clock',
			"import { Effect } from 'effect';\nexport const f = Effect.sync(() => Date.now());\n",
			'globalDate',
		],
	])('rejects %s', { timeout: 60_000 }, async (_, code, rule) => {
		const { code: exit, output } = await check(code);
		expect(exit, output).not.toBe(0);
		expect(output).toContain(rule);
	});

	it('accepts a yielded effect', { timeout: 60_000 }, async () => {
		const code =
			"import { Effect } from 'effect';\nexport const f = Effect.gen(function* () {\n\tyield* Effect.log('x');\n});\n";
		const { code: exit, output } = await check(code);
		expect(exit, output).toBe(0);
	});
});

describe('dependency-cruiser', () => {
	const cruise = (files: Record<string, string>) =>
		inProject(
			{ 'tsconfig.json': JSON.stringify({ compilerOptions: { allowJs: true } }), ...files },
			(dir) =>
				run(bin('depcruise'), ['src', '--config', path.join(ROOT, '.dependency-cruiser.cjs')], dir),
		);

	it.each([
		[
			'server code importing a component',
			'src/lib/server/a.ts',
			'../components/b/b',
			'src/lib/components/b/b.ts',
			'server-stays-server',
		],
		[
			'a component importing server code',
			'src/lib/components/a/a.ts',
			'../../server/b',
			'src/lib/server/b.ts',
			'client-stays-client',
		],
		[
			'a contract importing client code',
			'src/lib/features/f/contracts/a.ts',
			'../client/b',
			'src/lib/features/f/client/b.ts',
			'contracts-are-shared',
		],
		[
			'a component importing asset storage',
			'src/lib/components/a/a.ts',
			'../../client/assets/b',
			'src/lib/client/assets/b.ts',
			'components-use-commands',
		],
		[
			'a use case calling its own API',
			'src/lib/server/generation/a.ts',
			'../api/b',
			'src/lib/server/api/b.ts',
			'use-cases-skip-the-api',
		],
		['an import from repos/', 'src/a.ts', '../repos/b', 'repos/b.ts', 'no-repos'],
	])('rejects %s', async (_, from, specifier, to, rule) => {
		const { code, output } = await cruise({
			[from]: `import { b } from '${specifier}';\nexport const a = b;\n`,
			[to]: 'export const b = 1;\n',
		});
		expect(code, output).not.toBe(0);
		expect(output).toContain(rule);
	});

	it('accepts a component that imports a domain command', async () => {
		const { code, output } = await cruise({
			'src/lib/components/a/a.ts':
				"import { b } from '../../features/comics/client/comic-commands';\nexport const a = b;\n",
			'src/lib/features/comics/client/comic-commands.ts': 'export const b = 1;\n',
		});
		expect(code, output).toBe(0);
	});
});

describe('the CSS Modules check', () => {
	const check = (files: Record<string, string>) =>
		inProject(files, (dir) => run('node', [path.join(ROOT, 'scripts/check-css-modules.mjs')], dir));
	const component = (code: string) => ({
		'src/lib/components/a/a.module.css': '@layer components { .root {} .title {} }\n',
		'src/lib/components/a/a.ts': `import styles from './a.module.css';\n${code}\n`,
	});

	it.each([
		[
			'a class the module lacks',
			'export const c = [styles.root, styles.title, styles.missing];',
			'"missing"',
		],
		['a class no component uses', 'export const c = styles.root;', '"title" is never used'],
		[
			'a class picked at run time',
			'export const c = (k: string) => [styles.root, styles.title, styles[k]];',
			'picks a class at run time',
		],
	])('rejects %s', async (_, code, message) => {
		const { code: exit, output } = await check(component(code));
		expect(exit, output).not.toBe(0);
		expect(output).toContain(message);
	});

	it('rejects a module no component imports', async () => {
		const { code, output } = await check({
			'src/lib/components/a/a.module.css': '@layer components { .root {} }\n',
		});
		expect(code).not.toBe(0);
		expect(output).toContain('no component imports it');
	});

	it('accepts a module whose classes are all used', async () => {
		const { code, output } = await check(
			component("export const c = [styles.root, styles['title']];"),
		);
		expect(code, output).toBe(0);
	});
});
