import { assert, describe, it } from '@effect/vitest';
import { Struct } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Comic } from '#lib/types/comic.ts';
import { castTiles, lineOf, lookParts, referenceChoices } from './cast';

const [example] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const comic = example as Comic;

const head = { src: 'head.webp', width: 64, height: 64 };
const full = { src: 'full.webp', width: 64, height: 128 };

describe('the Cast tab', () => {
	// The example's panel images place Mara in panels 1 and 2, and no crop was ever stored.
	it('previews a crop a panel image places but never stored (REQ-014, REQ-472-3)', () => {
		const [mara] = comic.characters;
		if (!mara) {
			return assert.fail('The example comic has characters');
		}
		const tiles = castTiles(comic, mara);
		assert.deepStrictEqual(
			tiles.map(({ _tag, number }) => [_tag, number]),
			[
				['Preview', 1],
				['Preview', 2],
			],
		);
	});

	it('shows a stored crop in its panel and counts one tile per panel (REQ-472-1, REQ-297-3)', () => {
		const [mara] = comic.characters;
		const [first] = comic.panels;
		if (!mara || !first) {
			return assert.fail('The example comic has characters and panels');
		}
		const crop = { id: 'crop-1', panelId: first.id, head, full };
		const stored = { ...mara, images: [crop] };
		const tiles = castTiles({ ...comic, characters: [stored] }, stored);
		assert.deepStrictEqual(tiles[0], {
			_tag: 'Stored',
			number: 1,
			panelId: first.id,
			imageId: 'crop-1',
			head,
		});
		assert.strictEqual(tiles.length, 2);
	});

	it("ignores a replaced image's crops once the panel lists its current ones", () => {
		const [mara] = comic.characters;
		const [first] = comic.panels;
		if (!mara || !first) {
			return assert.fail('The example comic has characters and panels');
		}
		const old = { id: 'old', panelId: first.id, head, full };
		const stored = { ...mara, images: [old] };
		const panels = [{ ...first, imageCropIds: [] }, ...comic.panels.slice(1)];
		const [tile] = castTiles({ ...comic, panels, characters: [stored] }, stored);
		assert.strictEqual(tile?._tag, 'Preview');
	});

	it('has no tiles for a character no panel image places', () => {
		const [mara] = comic.characters;
		if (!mara) {
			return assert.fail('The example comic has characters');
		}
		const panels = comic.panels.map(Struct.omit(['image']));
		assert.deepStrictEqual(castTiles({ ...comic, panels }, mara), []);
	});

	it('names an AI look by its parts, and a character without one has none', () => {
		const [mara] = comic.characters;
		if (!mara) {
			return assert.fail('The example comic has characters');
		}
		assert.deepStrictEqual(
			lookParts(mara).map(({ key }) => key),
			['age', 'hair', 'eyes', 'build', 'outfit'],
		);
		assert.include(lookParts(mara).at(-1)?.value ?? '', 'yellow raincoat');
		assert.deepStrictEqual(lookParts(Struct.omit(mara, ['description'])), []);
	});

	it("picks a character's first line that says something, and none for one who never speaks (REQ-831-2)", () => {
		const [first, second, ...rest] = comic.panels;
		if (!first || !second) {
			return assert.fail('The example comic has two panels');
		}
		const say = (characterId: string, text: string) => ({
			id: `${characterId}-${text}`,
			characterId,
			text,
		});
		const spoken = {
			...comic,
			panels: [
				{ ...first, dialogue: [say('a', '  '), say('b', 'Me first.')] },
				{ ...second, dialogue: [say('a', ' Wait for me! '), say('a', 'Later.')] },
				...rest.map((panel) => ({ ...panel, dialogue: [] })),
			],
		};
		assert.strictEqual(lineOf(spoken, 'a'), 'Wait for me!');
		assert.strictEqual(lineOf(spoken, 'b'), 'Me first.');
		assert.strictEqual(lineOf(spoken, 'nobody'), undefined);
	});

	it('offers as references the crops from other panels of the characters in a panel (REQ-439-1)', () => {
		const [mara, ...others] = comic.characters;
		const [first, second] = comic.panels;
		if (!mara || !first || !second) {
			return assert.fail('The example comic has characters and two panels');
		}
		const crops = [
			{ id: 'crop-1', panelId: first.id, head, full },
			{ id: 'crop-2', panelId: second.id, head, full },
		];
		const withCrops = { ...comic, characters: [{ ...mara, images: crops }, ...others] };
		// Panel 2 places Mara: only her crop from panel 1 is offered, never panel 2's own.
		assert.deepStrictEqual(
			referenceChoices(withCrops, second.id).map(({ name, crops }) => [
				name,
				crops.map(({ number }) => number),
			]),
			[[mara.name, [1]]],
		);
		// A character with no crop from another panel isn't offered.
		assert.deepStrictEqual(referenceChoices(comic, second.id), []);
		assert.deepStrictEqual(referenceChoices(withCrops, 'no-such-panel'), []);
	});
});
