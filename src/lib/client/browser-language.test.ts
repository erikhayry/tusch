import { assert, describe, it } from '@effect/vitest';
import { localeForLanguages } from './browser-language';

describe('Browser language (#1076)', () => {
	it('matches a Swedish tag by its language, in the browser order (REQ-1076-1)', () => {
		assert.strictEqual(localeForLanguages(['sv-SE']), 'sv-se');
		assert.strictEqual(localeForLanguages(['sv']), 'sv-se');
		assert.strictEqual(localeForLanguages(['sv-FI']), 'sv-se');
		assert.strictEqual(localeForLanguages(['de', 'sv']), 'sv-se');
		assert.strictEqual(localeForLanguages(['en-GB', 'sv-SE']), 'en');
		assert.strictEqual(localeForLanguages(['de']), undefined);
		assert.strictEqual(localeForLanguages([]), undefined);
	});
});
