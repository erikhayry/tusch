import { assert, describe, it } from '@effect/vitest';
import { countWords, storyWords } from './story-words';

const panel = (visualDescription: string, captions: string[] = [], lines: string[] = []) => ({
	id: 'aaaaaaaa-0000-4000-8000-000000000001',
	editorialTitle: '',
	visualDescription,
	captions,
	dialogue: lines.map((text) => ({ characterId: 'aaaaaaaa-0000-4000-8000-000000000002', text })),
});

describe('story words', () => {
	it('counts words with a letter or a digit, in any language', () => {
		assert.strictEqual(countWords(''), 0);
		assert.strictEqual(countWords('  The cat  climbs - the tree! '), 5);
		assert.strictEqual(countWords('Katten klättrar upp i trädet'), 5);
		assert.strictEqual(countWords('Åsa är 7 år'), 4);
	});

	it("counts every panel's scene, boxes of words and speech", () => {
		assert.strictEqual(
			storyWords({
				panels: [
					panel('The cat climbs the tree', ['Once upon a time'], ['Hold on!']),
					panel('', [], ['Be careful up there']),
				],
			}),
			5 + 4 + 2 + 4,
		);
	});
});
