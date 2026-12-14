import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { addPanelThroughPopup } from '../../../../../../tests/e2e/addPanel';
import { comicFrom, Then, When } from '../../../../../../tests/e2e/bdd';
import {
	createComic,
	generatePanelImage,
	storedComic,
} from '../../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { activate } from '../../../../../../tests/e2e/keyboard';

/** The comic the user made, read back from storage. */
async function madeComic(page: Page) {
	return storedComic(page, await createComic(page));
}

When('I insert a panel after panel 1 of a comic I made', async ({ page, ctx }) => {
	const comic = await madeComic(page);
	ctx.comic = comic;
	await gotoHydrated(page, `/comic/${comic.id}/${comic.panels[0]?.id}`);
	await addPanelThroughPopup(
		page,
		page.getByRole('button', { name: m.addPanelAfter({ number: 1 }) }),
	);
});

Then('the comic has one panel more', async ({ page, ctx }) => {
	const { id, panels } = comicFrom(ctx);
	await expect
		.poll(async () => (await storedComic(page, id)).panels.length)
		.toBe(panels.length + 1);
});

/** The first character's name, panel number and panel title: the crop buttons' names. */
const cropNames = new Map<string, { name: string; number: number; title: string }>();

When(
	"I fix the first character's crop in a comic I made with an image",
	async ({ page, $testInfo }) => {
		const { id, panels, characters } = await madeComic(page);
		const [panel] = panels;
		const [character] = characters;
		expect(panel && character).toBeTruthy();
		await generatePanelImage(page, id, panel?.id ?? '');
		await gotoHydrated(page, `/comic/${id}`);
		const name = character?.name ?? '';
		const params = { name, number: 1, title: panel?.editorialTitle ?? '' };
		cropNames.set($testInfo.testId, params);
		const section = page
			.locator('ul[aria-labelledby="characters"] > li')
			.filter({ has: page.getByRole('heading', { name, exact: true }) });
		await activate(page, section.getByLabel(m.characterHeadAlt(params), { exact: true }));
		// The fix and undo actions are in the dialog the head crop opens (#472).
		await activate(
			page,
			page.getByRole('dialog').getByRole('button', { name: m.fixCharacterCrop(params) }),
		);
	},
);

Then('the crop dialog offers to undo the fix', async ({ page, $testInfo }) => {
	const params = cropNames.get($testInfo.testId);
	expect(params).toBeDefined();
	if (params) {
		await expect(
			page.getByRole('dialog').getByRole('button', { name: m.undoCharacterCropFix(params) }),
		).toBeVisible();
	}
});
