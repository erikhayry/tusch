import { assert, describe, it } from '@effect/vitest';
import { THEME_STORAGE_KEY } from '../lib/features/settings/contracts/theme';
import { THEME_SCRIPT } from './theme-script';

/** Runs the inline script against a stand-in page, as the browser does before first paint. */
function runWith(getItem: (key: string) => string | null) {
	const dataset: Record<string, string> = {};
	const page = { localStorage: { getItem }, document: { documentElement: { dataset } } };
	new Function('localStorage', 'document', THEME_SCRIPT)(page.localStorage, page.document);
	return dataset.theme;
}

describe('the theme script in index.html', () => {
	it.each(['light', 'dark'])('applies a stored %s theme', (theme) => {
		assert.strictEqual(
			runWith((key) => (key === THEME_STORAGE_KEY ? theme : null)),
			theme,
		);
	});

	it('leaves the system scheme when nothing is stored', () => {
		assert.isUndefined(runWith(() => null));
	});

	it('ignores a stored value it does not know', () => {
		assert.isUndefined(runWith(() => 'sepia'));
	});

	it('leaves the system scheme when storage is blocked', () => {
		assert.isUndefined(
			runWith(() => {
				throw new Error('SecurityError');
			}),
		);
	});
});
