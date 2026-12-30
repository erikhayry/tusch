// The writer of a comic, set in Cover and settings and shown under the title (#1030).
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { type Ctx, Given, Then, When } from '../../bdd';
import { typeInto } from '../../keyboard';
import { stored } from '../../panelImages';
import { read, readerOf } from '../../reader/reading';
import { openWide } from '../canvas';
import { WorkspacePage } from '../pages/workspacePage';

const writerField = (page: Page) => page.getByLabel(m.writerLabel(), { exact: true });

/** Types the writer and leaves the field by Enter, which saves it, then waits for the write. */
async function write(page: Page, ctx: Ctx, writer: string) {
	await openWide(page, ctx.comicUrl!);
	await new WorkspacePage(page).openDetails();
	await typeInto(page, writerField(page), writer);
	await page.keyboard.press('Enter');
	if (ctx.cannotSave) {
		return;
	}
	await expect.poll(async () => (await stored(page, ctx)).writer).toBe(writer || undefined);
}

/** The title over the cover, which comes before the sample of the title's look. */
const titleOnCover = (stage: Locator, title: string) =>
	stage.getByText(title, { exact: true }).first();

/** `text` is right under the title, in the same column. */
async function isUnder(title: Locator, text: Locator) {
	await expect(text).toBeVisible();
	const [above, below] = [await title.boundingBox(), await text.boundingBox()];
	expect(below!.y).toBeGreaterThanOrEqual(above!.y + above!.height - 1);
	expect(Math.abs(below!.x - above!.x)).toBeLessThanOrEqual(1);
}

Given(
	'I wrote {string} as its writer in Cover and settings',
	async ({ page, ctx }, writer: string) => {
		await write(page, ctx, writer);
	},
);

When(
	'I write {string} as its writer in Cover and settings',
	async ({ page, ctx }, writer: string) => {
		await write(page, ctx, writer);
	},
);

When('I empty its writer in Cover and settings', async ({ page, ctx }) => {
	await write(page, ctx, '');
});

Then(
	'the cover says {string} under the title in the editor, also after a reload',
	async ({ page, ctx }, byline: string) => {
		const { title } = await stored(page, ctx);
		const { stage } = new WorkspacePage(page);
		for (const reload of [false, true]) {
			if (reload) {
				await page.reload();
				await expect(page.locator('html[data-hydrated]')).toBeAttached();
			}
			await isUnder(titleOnCover(stage, title), stage.getByText(byline, { exact: true }));
			await expect(writerField(page)).toHaveValue(byline.replace('By ', ''));
		}
	},
);

Then('it says so in the Reader too', async ({ page, ctx }) => {
	const reader = await read(page, ctx);
	await isUnder(reader.title, reader.main.getByText('By Erik and Sara', { exact: true }));
});

Then('{string} is under the title', async ({ page, ctx }, byline: string) => {
	const reader = readerOf(page, ctx);
	await isUnder(reader.title, reader.main.getByText(byline, { exact: true }));
});

Then('neither the editor nor the Reader says who made it', async ({ page, ctx }) => {
	const { stage } = new WorkspacePage(page);
	await expect(titleOnCover(stage, (await stored(page, ctx)).title)).toBeVisible();
	await expect(stage.getByText(/^By/)).toHaveCount(0);
	const reader = await read(page, ctx);
	await expect(reader.title).toBeVisible();
	await expect(reader.main.getByText(/^By/)).toHaveCount(0);
});
