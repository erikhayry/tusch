import { assert, describe, it } from '@effect/vitest';
import { Struct } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Comic } from '#lib/types/comic.ts';
import { suggestionsInput } from './suggest-texts';

const [stored] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const [ida, olav] = stored?.characters ?? [];
const [one, two, three] = stored?.panels ?? [];
if (!stored || !ida || !olav || !one || !two || !three) {
	throw new Error('The fixture needs two characters and three panels');
}
const comic: Comic = {
	...stored,
	title: 'The march',
	instructions: 'No slang.',
	panels: [
		{ ...one, captions: ['Dawn.'], dialogue: [], visualDescription: 'A yard.' },
		{
			...two,
			captions: ['Later.', '  '],
			dialogue: [
				{ characterId: ida.id, text: 'We walk.' },
				{ characterId: olav.id, text: 'Halt!' },
			],
			visualDescription: 'A gate.',
		},
		{ ...three, captions: [], dialogue: [], visualDescription: 'A road.' },
	],
};
const GATE = {
	captions: ['Later.', '  '],
	dialogue: [
		{ speaker: ida.name, text: 'We walk.' },
		{ speaker: olav.name, text: 'Halt!' },
	],
	scene: 'A gate.',
};
const YARD = { captions: ['Dawn.'], dialogue: [], scene: 'A yard.' };
const ROAD = { captions: [], dialogue: [], scene: 'A road.' };

describe('what is sent for other ways to say a text (#887)', () => {
	it('REQ-887-7: a line goes with its speaker, its panel and the ones around it', () => {
		assert.deepStrictEqual(suggestionsInput(comic, two.id, { kind: 'line', index: 1 }), {
			kind: 'line',
			text: 'Halt!',
			speaker: olav.name,
			title: 'The march',
			panel: GATE,
			before: YARD,
			after: ROAD,
			comicInstructions: 'No slang.',
		});
	});

	it('a caption and a scene have no speaker, and the first and last panel one neighbour', () => {
		assert.deepStrictEqual(suggestionsInput(comic, one.id, { kind: 'caption', index: 0 }), {
			kind: 'caption',
			text: 'Dawn.',
			title: 'The march',
			panel: YARD,
			after: GATE,
			comicInstructions: 'No slang.',
		});
		assert.deepStrictEqual(
			suggestionsInput(Struct.omit(comic, ['instructions']), three.id, {
				kind: 'scene',
				index: 0,
			}),
			{ kind: 'scene', text: 'A road.', title: 'The march', panel: ROAD, before: GATE },
		);
	});

	it('nothing is sent for a text the comic lacks, or an empty one', () => {
		assert.isNull(suggestionsInput(comic, 'no-panel', { kind: 'scene', index: 0 }));
		assert.isNull(suggestionsInput(comic, two.id, { kind: 'caption', index: 5 }));
		assert.isNull(suggestionsInput(comic, two.id, { kind: 'caption', index: 1 }));
		// A place past the lines is never taken for the scene.
		assert.isNull(suggestionsInput(comic, two.id, { kind: 'line', index: 5 }));
	});
});
