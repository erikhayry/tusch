import { assert, describe, it } from '@effect/vitest';
import { styleLookOf } from './style-look';

describe('styleLookOf (REQ-827-4)', () => {
	it.each([
		['on', true],
		['off', false],
		[null, true],
		['yes', true],
	])('reads %s as %s', (stored, on) => {
		assert.strictEqual(styleLookOf(stored), on);
	});
});
