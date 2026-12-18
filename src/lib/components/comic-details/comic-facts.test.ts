import { assert, describe, it } from '@effect/vitest';
import { countsOf } from './comic-facts';

const comic = (panels: number, characters: number) =>
	({
		panels: Array.from({ length: panels }),
		characters: Array.from({ length: characters }),
	}) as unknown as Parameters<typeof countsOf>[0];

describe('countsOf (REQ-297-1)', () => {
	it('counts panels and characters', () => {
		assert.strictEqual(countsOf(comic(3, 3)), '3 panels · 3 characters');
	});

	it('uses the singular for one', () => {
		assert.strictEqual(countsOf(comic(1, 1)), '1 panel · 1 character');
	});

	it('leaves out the characters when there are none', () => {
		assert.strictEqual(countsOf(comic(1, 0)), '1 panel');
	});
});
