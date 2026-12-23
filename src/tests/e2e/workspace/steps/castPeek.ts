// The cast along the top edge of the right panel (#831).
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { activate } from '../../keyboard';
import { stored } from '../../panelImages';
import { WorkspacePage } from '../pages/workspacePage';

const peek = (page: Page) =>
	new WorkspacePage(page).inspector.getByRole('navigation', { name: m.castPeek(), exact: true });
const faceOf = (page: Page, name: string) => peek(page).getByRole('link', { name, exact: true });
const bubble = (page: Page) => peek(page).locator('p');

/** How far down a face sits: 0 when it is raised. */
const lowered = (face: Locator) =>
	face.evaluate((element) => {
		const { translate } = getComputedStyle(element);
		return translate === 'none' ? 0 : Number.parseFloat(translate.split(' ')[1] ?? '0');
	});

const initialsOf = (name: string) =>
	name
		.trim()
		.split(/\s+/)
		.slice(0, 2)
		.map((word) => [...word][0]?.toUpperCase() ?? '')
		.join('');

// REQ-831-1

Then('the right panel starts with a framed face for each character', async ({ page, ctx }) => {
	const { characters } = await stored(page, ctx);
	await expect(peek(page).getByRole('link')).toHaveCount(characters.length);
	for (const { name } of characters) {
		await expect(faceOf(page, name)).toBeVisible();
	}
	// Before the character's own heading.
	const { inspector } = new WorkspacePage(page);
	const [strip, heading] = await Promise.all([
		peek(page).boundingBox(),
		inspector.getByRole('heading', { name: ctx.character!, exact: true }).boundingBox(),
	]);
	expect(strip!.y).toBeLessThan(heading!.y);
});

Then("the chosen character's face is raised above the others", async ({ page, ctx }) => {
	const { characters } = await stored(page, ctx);
	// Away from the faces, since the one under the pointer or with focus rises too.
	await page.mouse.move(0, 0);
	await expect(faceOf(page, ctx.character!)).toHaveAttribute('aria-current', 'page');
	await expect.poll(() => lowered(faceOf(page, ctx.character!))).toBe(0);
	for (const { name } of characters.filter(({ name }) => name !== ctx.character)) {
		await expect(faceOf(page, name)).not.toHaveAttribute('aria-current');
		await expect.poll(() => lowered(faceOf(page, name))).toBeGreaterThan(0);
	}
});

// REQ-831-2

Then(
	'a speech bubble under the cast has one of its own lines, or none if it never speaks',
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		const character = comic.characters.find(({ name }) => name === ctx.character)!;
		const lines = comic.panels
			.flatMap(({ dialogue }) => dialogue)
			.filter(({ characterId }) => characterId === character.id)
			.map(({ text }) => text.trim());
		if (lines.length === 0) {
			await expect(bubble(page)).toHaveCount(0);
			return;
		}
		expect(lines).toContain(await bubble(page).innerText());
	},
);

Then(
	"a screen reader hears each face by the character's name, and not the bubble",
	async ({ page, ctx }) => {
		const { characters } = await stored(page, ctx);
		for (const { name } of characters) {
			await expect(faceOf(page, name)).toHaveAccessibleName(name);
		}
		for (const line of await bubble(page).all()) {
			await expect(line).toHaveAttribute('aria-hidden', 'true');
		}
	},
);

// REQ-831-3

Then("each face over the right panel shows the character's initials", async ({ page, ctx }) => {
	const { characters } = await stored(page, ctx);
	for (const { name } of characters) {
		const picture = faceOf(page, name).locator('[aria-hidden="true"]');
		await expect(picture).toHaveText(initialsOf(name));
		await expect(picture.locator('img')).toHaveCount(0);
	}
});

// REQ-831-4

When('I choose the second character from the faces over the right panel', async ({ page, ctx }) => {
	const [first, second] = (await stored(page, ctx)).characters;
	ctx.character = second!.name;
	ctx.hovered = first!.name;
	await activate(page, faceOf(page, second!.name));
});

Then(
	"the second character's face is raised and the first one's is lowered",
	async ({ page, ctx }) => {
		await expect(faceOf(page, ctx.character!)).toHaveAttribute('aria-current', 'page');
		await expect.poll(() => lowered(faceOf(page, ctx.character!))).toBe(0);
		await expect(faceOf(page, ctx.hovered!)).not.toHaveAttribute('aria-current');
		await expect.poll(() => lowered(faceOf(page, ctx.hovered!))).toBeGreaterThan(0);
	},
);

Then(
	'the right panel shows the second character, as its row in the Cast tab does',
	async ({ page, ctx }) => {
		const workspace = new WorkspacePage(page);
		await expect(
			workspace.inspector.getByRole('heading', { name: ctx.character!, exact: true }),
		).toBeVisible();
		const comic = await stored(page, ctx);
		const { id } = comic.characters.find(({ name }) => name === ctx.character)!;
		await expect(page).toHaveURL(new RegExp(`/cast/${id}$`));
		// Its row in the left panel is the current one.
		await expect(
			page.locator(`a[aria-current="page"][href$="/cast/${id}"]`).filter({ hasText: /\d|panel/i }),
		).toHaveCount(1);
	},
);

// REQ-831-5

Then('I can Tab to every face, each inside the row when it has focus', async ({ page, ctx }) => {
	const { characters } = await stored(page, ctx);
	const row = peek(page).getByRole('list');
	await faceOf(page, characters[0]!.name).focus();
	for (const [index, { name }] of characters.entries()) {
		if (index > 0) {
			await page.keyboard.press('Tab');
		}
		await expect(faceOf(page, name)).toBeFocused();
		const [around, own] = await Promise.all([row.boundingBox(), faceOf(page, name).boundingBox()]);
		expect(own!.x).toBeGreaterThanOrEqual(around!.x - 1);
		expect(own!.x + own!.width).toBeLessThanOrEqual(around!.x + around!.width + 1);
	}
});

Then('the row scrolls sideways without the right panel growing wider', async ({ page }) => {
	const row = peek(page).getByRole('list');
	expect(await row.evaluate((element) => getComputedStyle(element).overflowX)).toBe('auto');
	const { inspector } = new WorkspacePage(page);
	expect(await inspector.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
		true,
	);
});
