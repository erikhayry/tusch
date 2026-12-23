import { describe, expect, it } from 'vitest';
import { sketchOf } from './sketch';

const A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const B = 'aaaaaaaa-0000-4000-8000-00000000000b';
const line = (characterId: string) => ({ characterId, text: 'Hi' });

describe('the sketch of a panel with no image (#830)', () => {
	it('is a place with no characters, one person with one, people together with more', () => {
		expect(sketchOf({ dialogue: [] })).toBe('place');
		expect(sketchOf({ dialogue: [line(A)] })).toBe('one');
		expect(sketchOf({ dialogue: [line(A), line(B)] })).toBe('together');
	});

	it('counts a character once, however often it speaks', () => {
		expect(sketchOf({ dialogue: [line(A), line(A)] })).toBe('one');
	});

	it("counts a kids panel's characters, who may not speak", () => {
		expect(sketchOf({ dialogue: [], characterIds: [A] })).toBe('one');
		expect(sketchOf({ dialogue: [line(A)], characterIds: [A, B] })).toBe('together');
	});
});
