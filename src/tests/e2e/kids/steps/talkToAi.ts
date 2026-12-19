// Talk to the AI under a kids picture (#757).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { activate, typeInto } from '../../keyboard';
import { KIDS_COMIC, startKidsComic } from '../../kidsComic';
import { control } from '../../requests';
import { storedComic } from '../../storage';
import { KidsPanelPage } from '../pages/kidsPanelPage';

const portraitOf = async (page: Page, url: string) =>
	(await storedComic(page, url)).panels[0]?.image?.portrait?.src;

Given(
	'I drew a kids picture of {string} with {string}',
	async ({ page, ctx }, scene: string, name: string) => {
		const [mira, cat] = KIDS_COMIC.characters;
		ctx.comicUrl = await startKidsComic(page, KIDS_COMIC);
		ctx.kidsCharacters = [mira!, cat!];
		const kids = new KidsPanelPage(page);
		await typeInto(page, kids.scene, scene);
		await activate(page, kids.castToggle(name));
		await expect(kids.castToggle(name)).toHaveAttribute('aria-pressed', 'true');
		await expect
			.poll(async () => (await storedComic(page, ctx.comicUrl!)).panels[0]?.characterIds)
			.toHaveLength(1);
		await activate(page, kids.draw);
		await expect(kids.talk).toBeVisible();
		ctx.firstPicture = await portraitOf(page, ctx.comicUrl!);
	},
);

async function redraw(page: Page, instruction: string, button: string) {
	expect(button).toBe(m.kidsRedraw());
	const kids = new KidsPanelPage(page);
	await typeInto(page, kids.talk, instruction);
	await activate(page, kids.redraw);
}

When(
	'I say {string} to the AI and press {string}',
	async ({ page, ctx }, instruction: string, button: string) => {
		ctx.requests = await control(page, 'panelImage');
		await redraw(page, instruction, button);
	},
);

Given(
	'I said {string} to the AI and pressed {string}',
	async ({ page }, instruction: string, button: string) => {
		await redraw(page, instruction, button);
		await expect(new KidsPanelPage(page).keepNew).toBeVisible();
	},
);

Then('the last picture and the new one show side by side', async ({ page }) => {
	const kids = new KidsPanelPage(page);
	await expect(kids.pictures).toHaveCount(2);
	await expect(kids.pictures.nth(0)).toContainText(m.kidsLastPicture());
	await expect(kids.pictures.nth(1)).toContainText(m.kidsNewPicture());
	await expect(kids.keepNew).toBeVisible();
	await expect(kids.goBack).toBeVisible();
});

Then('under the field it says {string}', async ({ page }, words: string) => {
	await expect(page.getByRole('main').getByText(words, { exact: true })).toBeVisible();
});

Then(
	'the picture was redrawn from the current one with {string}',
	async ({ ctx }, instruction: string) => {
		const sent = JSON.parse(ctx.requests!.bodies[0]!) as {
			instructions: string;
			image?: string;
			kids?: boolean;
		};
		expect(sent.instructions).toBe(instruction);
		expect(sent.image).toBeDefined();
		expect(sent.kids).toBe(true);
	},
);

When('I pick the tip {string}', async ({ page }, name: string) => {
	await activate(page, new KidsPanelPage(page).tip(name));
});

Then('the field to talk to the AI reads {string} and has focus', async ({ page }, text: string) => {
	const kids = new KidsPanelPage(page);
	await expect(kids.talk).toHaveValue(text);
	await expect(kids.talk).toBeFocused();
});

When('I pick {string} under the pictures', async ({ page }, name: string) => {
	await activate(page, page.getByRole('main').getByRole('button', { name, exact: true }));
});

Then('only the new picture shows, and I can talk to the AI again', async ({ page, ctx }) => {
	const kids = new KidsPanelPage(page);
	await expect(kids.pictures).toHaveCount(0);
	await expect(kids.talk).toBeFocused();
	const stored = (await storedComic(page, ctx.comicUrl!)).panels[0];
	expect(stored?.previousImage).toBeUndefined();
	expect(stored?.image?.portrait?.src).not.toBe(ctx.firstPicture);
});

Then('the first picture shows again, and I can talk to the AI again', async ({ page, ctx }) => {
	const kids = new KidsPanelPage(page);
	await expect(kids.pictures).toHaveCount(0);
	await expect(kids.talk).toBeFocused();
	expect(await portraitOf(page, ctx.comicUrl!)).toBe(ctx.firstPicture);
});

Then(
	"the card says my picture wasn't drawn and offers {string}",
	async ({ page }, button: string) => {
		const main = page.getByRole('main');
		await expect(main.getByRole('alert')).toBeVisible();
		await expect(main.getByRole('button', { name: button, exact: true })).toBeFocused();
	},
);

When('I close the card', async ({ page }) => {
	await activate(
		page,
		page.getByRole('main').getByRole('button', { name: m.close(), exact: true }),
	);
});
