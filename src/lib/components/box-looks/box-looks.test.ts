import { assert, describe, it } from '@effect/vitest';
import { boxLookStylesOf, ownTextColour } from './box-looks';

describe('box looks', () => {
	it('REQ-498-1: a comic that never chose takes its own style\u2019s look', () => {
		assert.deepStrictEqual(boxLookStylesOf({ style: 'noir' }), { caption: 'noir', speech: 'noir' });
	});

	it('a custom style takes Classic Marvel\u2019s look', () => {
		assert.deepStrictEqual(boxLookStylesOf({ style: 'custom' }), {
			caption: 'classic-marvel',
			speech: 'classic-marvel',
		});
	});

	it('keeps what the user chose, own colours too', () => {
		const boxLooks = { caption: 'noir', speech: 'manga', captionColour: '#FFB3C6' } as const;
		assert.deepStrictEqual(boxLookStylesOf({ style: 'anime', boxLooks }), boxLooks);
	});

	it('REQ-540-1: black text on a light colour, white on a dark one', () => {
		assert.strictEqual(ownTextColour('#FFB3C6'), '#000000');
		assert.strictEqual(ownTextColour('#1E3A8A'), '#ffffff');
	});
});
