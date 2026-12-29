// A picture drawn from the image's other shape is sent that picture and told to keep what is in
// it (#1073). The prompt isn't visible in the UI: the mock gateway draws no image from a request
// that attaches the other shape without the rule (REQ-423), so a picture that arrives proves it.
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Ctx } from '../../bdd';
import { Then, When } from '../../bdd';
import { openPanel, stored } from '../../panelImages';
import { control } from '../../requests';

type Asked = { imageFormat: string; existingImage?: string };

/** The shapes the scenarios name: what is attached and what is drawn from it. */
const SHAPES = {
	portrait: { drawn: 'landscape', size: 'wider' },
	landscape: { drawn: 'portrait', size: 'taller' },
	cover: { drawn: 'landscape', size: 'wider' },
} as const;
type Attached = keyof typeof SHAPES;

const lastAsked = (ctx: Ctx) => JSON.parse(ctx.requests!.bodies.at(-1)!) as Asked;

When('I open panel 1 and press {string}', async ({ page, ctx }, button: string) => {
	expect(button).toBe(m.createPortraitImage());
	const workspace = await openPanel(page, ctx, 1);
	ctx.requests = await control(page, 'panelImage', {});
	ctx.card = 'panel';
	await workspace.startVariant('portrait');
});

const drawnImage = async (page: Page, ctx: Ctx, attached: Attached) => {
	const comic = await stored(page, ctx);
	return attached === 'cover' ? comic.cover : comic.panels[0]?.image;
};

Then(
	'the image request asks to draw the attached {word} again in the {word} shape: keep what is in it, add nothing it lacks, and follow the picture where it differs from the {word}',
	async ({ page, ctx }, attached: Attached, size: string, against: string) => {
		const shape = SHAPES[attached];
		expect(shape.size).toBe(size);
		expect(against).toBe(attached === 'cover' ? 'comic' : 'scene');
		// An earlier request (the portrait just drawn) may be the last one for a moment.
		await expect
			.poll(() => (ctx.requests?.bodies.length ? lastAsked(ctx).imageFormat : ''))
			.toBe(shape.drawn);
		// 'I create the landscape cover' holds the cover's request.
		if (attached === 'cover') {
			ctx.requests!.finish();
		}
		const asked = lastAsked(ctx);
		expect(asked.imageFormat).toBe(shape.drawn);
		expect(asked.existingImage).toMatch(/^data:image\//);
		// The picture only comes back when the prompt had the rule (the mock, REQ-423).
		await expect
			.poll(async () => (await drawnImage(page, ctx, attached))?.[shape.drawn]?.src, {
				timeout: 30_000,
			})
			.toBeTruthy();
		if (attached === 'portrait') {
			await expect
				.poll(async () => {
					const image = await drawnImage(page, ctx, attached);
					return image?.landscapeOf === image?.portrait?.src;
				})
				.toBe(true);
		}
	},
);

Then(
	'the image request attaches no picture to draw again and carries no such rule',
	async ({ ctx }) => {
		expect(ctx.requests!.bodies).toHaveLength(1);
		const asked = lastAsked(ctx);
		expect(asked.imageFormat).toBe('portrait');
		expect(asked.existingImage).toBeUndefined();
	},
);
