import { assert, describe, it } from '@effect/vitest';
import { THEME_STORAGE_KEY } from '../lib/features/settings/contracts/theme';
import { THEME_SCRIPT } from './theme-script';

const LIGHT_BAR = '#ffffff';
const DARK_BAR = '#09090b';

/** Runs the inline script against a stand-in page, as the browser does before first paint. */
function runWith(getItem: (key: string) => string | null, systemDark = false) {
	const dataset: Record<string, string | undefined> = {};
	const bar = { content: LIGHT_BAR };
	const document = { documentElement: { dataset }, querySelector: () => bar };
	new Function('localStorage', 'document', 'matchMedia', THEME_SCRIPT)(
		{ getItem },
		document,
		() => ({ matches: systemDark }),
	);
	return { theme: dataset.theme, bar: bar.content };
}

const stored = (theme: string) => (key: string) => (key === THEME_STORAGE_KEY ? theme : null);
const blocked = () => {
	throw new Error('SecurityError');
};

describe('the theme script in index.html', () => {
	it.each([
		['light', LIGHT_BAR],
		['dark', DARK_BAR],
	])('applies a stored %s theme, whatever the system asks for', (theme, bar) => {
		assert.deepStrictEqual(runWith(stored(theme), false), { theme, bar });
		assert.deepStrictEqual(runWith(stored(theme), true), { theme, bar });
	});

	it.each([
		['nothing is stored', () => null],
		['the stored value is unknown', () => 'sepia'],
		['storage is blocked', blocked],
	])('follows the system when %s', (_case, getItem) => {
		assert.deepStrictEqual(runWith(getItem, false), { theme: undefined, bar: LIGHT_BAR });
		assert.deepStrictEqual(runWith(getItem, true), { theme: undefined, bar: DARK_BAR });
	});
});
