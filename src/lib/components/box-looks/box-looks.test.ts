import { assert, describe, it } from '@effect/vitest';
import { Schema } from 'effect';
import { BoxLooksSchema } from '#lib/types/comic.ts';
import { boxLookOf, boxLookStylesOf, lookRadiusOf, ownTextColour } from './box-looks';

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

	describe('corner radius (#786)', () => {
		const decodes = Schema.is(BoxLooksSchema);
		const looks = (radius: number) => ({ caption: 'noir', speech: 'noir', captionRadius: radius });

		it('keeps a whole number of px from 0 to 24, and nothing else', () => {
			assert.isTrue(decodes(looks(0)));
			assert.isTrue(decodes(looks(24)));
			assert.isFalse(decodes(looks(25)));
			assert.isFalse(decodes(looks(-1)));
			assert.isFalse(decodes(looks(8.5)));
		});

		it('looks saved before a radius existed still decode', () => {
			assert.isTrue(decodes({ caption: 'noir', speech: 'manga', captionColour: '#FFB3C6' }));
		});

		it('shows each look\u2019s own corners: square 0, rounded 12, oval 24', () => {
			assert.strictEqual(lookRadiusOf({ caption: 'classic-marvel', speech: 'noir' }, 'caption'), 0);
			assert.strictEqual(lookRadiusOf({ caption: 'noir', speech: 'franco-belgian' }, 'speech'), 12);
			assert.strictEqual(lookRadiusOf({ caption: 'noir', speech: 'anime' }, 'speech'), 24);
		});

		it('draws a set radius inline, and the title box takes the caption\u2019s', () => {
			const comic = {
				style: 'classic-marvel',
				boxLooks: { caption: 'classic-marvel', speech: 'anime', captionRadius: 8 },
			} as const;
			assert.strictEqual(boxLookOf(comic, 'caption').style, '--box-radius: 8px');
			assert.strictEqual(boxLookOf(comic, 'title').style, '--box-radius: 8px');
			assert.isNull(boxLookOf(comic, 'speech').style);
		});

		it('a comic with no radius set draws no inline style, as before', () => {
			assert.isNull(boxLookOf({ style: 'anime' }, 'speech').style);
		});
	});
});
