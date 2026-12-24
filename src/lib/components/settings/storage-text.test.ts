import { assert, describe, it } from '@effect/vitest';
import { storageText } from './storage-text';

const MB = 1_000_000;

describe('what Settings says about the storage used (#1031)', () => {
	const cases = [
		{ used: 0, allowed: 10_000 * MB, says: 'Nothing is saved in this browser yet.' },
		{ used: 1, allowed: null, says: 'less than 1 MB of this browser' },
		{ used: 240.4 * MB, allowed: null, says: 'use 240 MB of this browser' },
		{ used: 999.6 * MB, allowed: null, says: 'use 1 GB of' },
		{ used: 240 * MB, allowed: 10_000 * MB, says: 'use 240 MB of the 10 GB or so' },
		{ used: 1_260 * MB, allowed: 296_512 * MB, says: 'use 1.3 GB of the 297 GB or so' },
	];
	for (const { used, allowed, says } of cases) {
		it(`REQ-1031-1: ${used} bytes of ${allowed}`, () => {
			assert.include(storageText({ used, allowed }), says);
		});
	}
});
