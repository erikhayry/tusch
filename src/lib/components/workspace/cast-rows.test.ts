import { assert, describe, it } from '@effect/vitest';
import { initialsOf } from './cast-rows';

describe('initialsOf', () => {
	it('REQ-807-1: takes the first letter of the first two words, in capitals', () => {
		assert.strictEqual(initialsOf('mira lind andersson'), 'ML');
		assert.strictEqual(initialsOf('  Soldaten '), 'S');
		assert.strictEqual(initialsOf('Åsa Öberg'), 'ÅÖ');
		assert.strictEqual(initialsOf(''), '');
	});
});
