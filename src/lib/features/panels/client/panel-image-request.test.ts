import { assert, describe, it } from '@effect/vitest';
import type { Comic } from '#lib/types/comic.ts';
import { panelImagePayload } from './panel-image-request';

const MIRA = 'aaaaaaaa-0000-4000-8000-000000000003';
const CAT = 'aaaaaaaa-0000-4000-8000-000000000004';
const panel = {
	id: 'aaaaaaaa-0000-4000-8000-000000000002',
	editorialTitle: '',
	visualDescription: 'Mira waves from the window',
	captions: [],
	dialogue: [],
	characterIds: [MIRA],
};
const comic = (kids: boolean): Comic => ({
	id: 'aaaaaaaa-0000-4000-8000-000000000001',
	title: 'The Brave Cat',
	style: 'crayon',
	written: true,
	...(kids && { kids: true }),
	panels: [panel],
	characters: [
		{ id: MIRA, name: 'Mira', look: 'Curly red hair', images: [] },
		{ id: CAT, name: 'Cat', look: 'A black cat', images: [] },
	],
});

describe('panelImagePayload', () => {
	it("REQ-755-3: a kids comic sends only the panel's characters and no Settings instructions", () => {
		const payload = panelImagePayload(comic(true), panel, 'Always add a dragon');
		assert.deepStrictEqual(
			payload.characters.map(({ name }) => name),
			['Mira'],
		);
		assert.isUndefined(payload.globalInstructions);
	});

	it('another comic sends every character and the instructions from Settings', () => {
		const payload = panelImagePayload(comic(false), panel, 'Always add a dragon');
		assert.deepStrictEqual(
			payload.characters.map(({ name }) => name),
			['Mira', 'Cat'],
		);
		assert.strictEqual(payload.globalInstructions, 'Always add a dragon');
	});
});
