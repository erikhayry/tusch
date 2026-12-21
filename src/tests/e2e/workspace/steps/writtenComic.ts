// A comic the user wrote: its characters and its panels, added by hand with no AI, and the
// images drawn from their words (REQ-494-4 … 8, REQ-524).
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Panel } from '#lib/types/comic.ts';
import { Given, Then, When } from '../../bdd';
import { setUpAi } from '../../createdComic';
import { gotoHydrated } from '../../gotoHydrated';
import { activate, typeInto } from '../../keyboard';
import { makeImage, openPanel, stored } from '../../panelImages';
import { control } from '../../requests';
import {
	MIRA_LOOK,
	addCharacter,
	addCharacterButton,
	addLine,
	addWrittenPanel,
	characterDialog,
	charactersIn,
	fillCharacter,
	fillPanel,
	panelDialog,
	writeComic,
} from '../../writtenComic';
import { WorkspacePage } from '../pages/workspacePage';
import { castTab, showCharacter } from './cast';
import { pickTab } from '../tabs';
import { openAddBox } from './panels';

/** A written comic's scene, a field in the right panel (#801). */
export const sceneField = (inspector: Locator) =>
	inspector.getByRole('textbox', { name: m.scene(), exact: true });

const LOST_MAP = 'The Lost Map';
const SCENE = 'Mira unfolds an old map on a kitchen table';

/** A character's look and thumbnails: its card, or from 48em the right panel (#807). */
const cardOf = (page: Page, name: string) => showCharacter(page, name);

/** The look a request body gave the character with this name. */
const sentLook = (body: string, name: string) =>
	charactersIn(body).find((character) => character.name === name);

Given('I wrote a comic myself titled {string}', async ({ page, ctx }, title: string) => {
	ctx.comicUrl = await writeComic(page, { title });
});

Given(
	'I wrote a comic myself titled {string} and added {string} who looks {string}',
	async ({ page, ctx }, title: string, name: string, look: string) => {
		ctx.comicUrl = await writeComic(page, { title });
		await addCharacter(page, name, look);
		// Drawing needs a key, saved as a user would before asking for a picture.
		await setUpAi(page);
	},
);

Given(
	/^I wrote a comic myself with (?:the character "([^"]*)"(?:, who looks "([^"]*)",)? and )?(one panel|two panels|one panel with a caption and a speech bubble)$/,
	async ({ page, ctx }, name: string | null, look: string | null, panels: string) => {
		ctx.comicUrl = await writeComic(page, { title: LOST_MAP });
		if (name !== null) {
			await addCharacter(page, name, look ?? MIRA_LOOK);
		}
		await addWrittenPanel(page, ctx, SCENE);
		if (panels === 'two panels') {
			await addWrittenPanel(page, ctx, 'Mira climbs the stairs to the attic');
		}
		// These scenarios go on to draw, which needs a key, saved as a user would.
		if (panels !== 'one panel') {
			await setUpAi(page);
		}
		if (panels.includes('caption')) {
			const workspace = await openPanel(page, ctx, 1);
			await typeInto(
				page,
				workspace.inspector.getByLabel(m.newCaption(), { exact: true }),
				'Late that night.',
			);
			await activate(
				page,
				workspace.inspector.getByRole('button', { name: m.addCaption(), exact: true }),
			);
			await expect
				.poll(async () => (await stored(page, ctx)).panels[0]?.captions)
				.toEqual(['Late that night.']);
			await addLine(page, ctx, name ?? 'Mira', 'This map is older than the house');
		}
	},
);

// REQ-494-4 … REQ-494-8

When(
	'I press "Add character" and add {string} who looks {string}',
	async ({ page }, name: string, look: string) => {
		await addCharacter(page, name, look);
	},
);

Then(
	'the dialog closes and the Cast tab shows {string} with {string} and {string}',
	async ({ page }, name: string, look: string, noImages: string) => {
		await expect(characterDialog(page)).toHaveCount(0);
		const card = await cardOf(page, name);
		await expect(card).toContainText(look);
		await expect(card).toContainText(noImages);
	},
);

Then('she is still there after I reload the page', async ({ page, ctx }) => {
	await page.reload();
	await expect(page.locator('html[data-hydrated]')).toBeAttached();
	await expect(await cardOf(page, 'Mira')).toContainText(MIRA_LOOK);
	expect((await stored(page, ctx)).characters.map(({ name }) => name)).toEqual(['Mira']);
});

When(
	'I press "Add character" and add one with an empty name and an empty look',
	async ({ page }) => {
		const dialog = await fillCharacter(page, '', '');
		await activate(page, dialog.getByRole('button', { name: m.addCharacter(), exact: true }));
	},
);

Then(
	'"Name" says "Enter a name", "Look" says "Describe how they look" and no character is added',
	async ({ page, ctx }) => {
		const dialog = characterDialog(page);
		await expect(dialog.getByLabel(m.characterName(), { exact: true })).toHaveAccessibleDescription(
			m.nameMissing(),
		);
		await expect(dialog.getByLabel(m.characterLook(), { exact: true })).toHaveAccessibleDescription(
			new RegExp(m.lookMissing()),
		);
		expect((await stored(page, ctx)).characters).toEqual([]);
	},
);

When(
	'I press "Add character", type {string} and press "Cancel", then do the same and press Escape',
	async ({ page }, name: string) => {
		const cancelled = await fillCharacter(page, name, '');
		await activate(page, cancelled.getByRole('button', { name: m.cancel(), exact: true }));
		await expect(cancelled).toHaveCount(0);
		await expect(await addCharacterButton(page)).toBeFocused();
		await fillCharacter(page, name, '');
		await page.keyboard.press('Escape');
	},
);

Then(
	'the dialog closes each time, focus is back on "Add character" and the comic has no characters',
	async ({ page, ctx }) => {
		await expect(characterDialog(page)).toHaveCount(0);
		await expect(await addCharacterButton(page)).toBeFocused();
		expect((await stored(page, ctx)).characters).toEqual([]);
		await expect(await castTab(page)).toContainText(m.noCharacters());
	},
);

Then('the cover shows', async ({ page, ctx }) => {
	// "I add a cover" holds the request to show its card; here it goes on.
	ctx.requests!.finish();
	await expect(new WorkspacePage(page).image).toBeVisible();
	await expect.poll(async () => (await stored(page, ctx)).cover?.portrait?.src).toBeTruthy();
});

Then("the AI was given Mira's look exactly as I wrote it", async ({ ctx }) => {
	const [body] = ctx.requests!.bodies;
	expect(sentLook(body!, 'Mira')).toEqual(
		expect.objectContaining({ name: 'Mira', look: MIRA_LOOK }),
	);
	expect(sentLook(body!, 'Mira')?.description).toBeUndefined();
});

Then(
	'there is no "Add character" button, and no note about the AI choosing the cast',
	async ({ page }) => {
		const tab = await castTab(page);
		await expect(page.getByRole('button', { name: m.addCharacter(), exact: true })).toHaveCount(0);
		// The note is gone (#900), whatever its wording was.
		await expect(tab.getByText(/The AI casts this comic/)).toHaveCount(0);
	},
);

// REQ-524

When('I press "Add panel" on the comic page', async ({ page, ctx }) => {
	await openAddBox(page, ctx, m.addPanel());
});

When('I add a panel with {string}', async ({ page, ctx }, scene: string) => {
	// The storyboard's step finds the new panel by the ids there were before.
	ctx.before = (await stored(page, ctx)).panels.map(({ id }) => id);
	await addWrittenPanel(page, ctx, scene);
});

Then(
	'the right panel shows {string} as its scene, with no time of day, season or year',
	async ({ page, ctx }, scene: string) => {
		const workspace = await openPanel(page, ctx, 1);
		await expect(sceneField(workspace.inspector)).toHaveValue(scene);
		await expect(workspace.inspector.getByText(m.timeOfDay(), { exact: true })).toHaveCount(0);
		const [panel] = (await stored(page, ctx)).panels as Panel[];
		expect(panel?.visualDescription).toBe(scene);
		for (const key of ['year', 'season', 'timeOfDay', 'place'] as const) {
			expect(panel?.[key]).toBeUndefined();
		}
	},
);

When(
	'I press "Add panel" and add it with "What happens in the picture?" empty',
	async ({ page, ctx }) => {
		const dialog = await fillPanel(page, ctx, '');
		await activate(page, dialog.getByRole('button', { name: m.addPanel(), exact: true }));
	},
);

Then('the field says {string} and no panel is added', async ({ page, ctx }, error: string) => {
	const field = panelDialog(page).getByLabel(m.whatHappens(), { exact: true });
	await expect(field).toHaveAccessibleDescription(error);
	expect((await stored(page, ctx)).panels).toEqual([]);
});

When(
	'I open the panel and add a speech bubble for {string} saying {string}',
	async ({ page, ctx }, name: string, text: string) => {
		await openPanel(page, ctx, 1);
		await addLine(page, ctx, name, text);
	},
);

Then(
	/^the panel shows (\w+) saying "([^"]*)", also after I reload the page$/,
	async ({ page }, name: string, text: string) => {
		const inspector = new WorkspacePage(page).inspector;
		const line = inspector.getByRole('listitem').filter({ hasText: text });
		await expect(line).toContainText(name);
		await page.reload();
		await expect(page.locator('html[data-hydrated]')).toBeAttached();
		await expect(line).toContainText(name);
	},
);

Then('the comic reader shows it as her speech bubble', async ({ page, ctx }) => {
	await gotoHydrated(page, `${ctx.comicUrl}/read`);
	const { dialogue } = (await stored(page, ctx)).panels[0]!;
	await expect(page.getByRole('main').getByText(dialogue[0]!.text)).toBeVisible();
});

When('I edit its scene to {string}', async ({ page, ctx }, scene: string) => {
	const { inspector } = await openPanel(page, ctx, 1);
	const field = sceneField(inspector);
	await typeInto(page, field, scene);
	await activate(page, inspector.getByRole('button', { name: m.save(), exact: true }));
	// Saved: Save and Cancel go, and focus goes back to the field (#801).
	await expect(inspector.getByRole('button', { name: m.save(), exact: true })).toHaveCount(0);
});

Then('the panel shows {string} as the scene', async ({ page, ctx }, scene: string) => {
	const field = sceneField(new WorkspacePage(page).inspector);
	await expect(field).toHaveValue(scene);
	await expect(field).toBeFocused();
	await expect.poll(async () => (await stored(page, ctx)).panels[0]?.visualDescription).toBe(scene);
});

When("I make the panel's image", async ({ page, ctx }) => {
	ctx.requests = await control(page, 'panelImage');
	await makeImage(page, ctx, 1);
});

Then('the image shows', async ({ page }) => {
	await expect(new WorkspacePage(page).image).toBeVisible();
});

Then(
	"the AI was given the scene, the caption, the speech bubble and Mira's look exactly as I wrote them, and no place, year, season or time of day",
	async ({ page, ctx }) => {
		const body = JSON.parse(ctx.requests!.bodies.at(-1)!) as {
			panel: Record<string, unknown> & { dialogue: Array<{ text: string }> };
		};
		const written = (await stored(page, ctx)).panels[0]!;
		expect(body.panel.visualDescription).toBe(SCENE);
		expect(body.panel.captions).toEqual(['Late that night.']);
		expect(body.panel.dialogue.map(({ text }) => text)).toEqual([
			'This map is older than the house',
		]);
		expect(written.dialogue).toHaveLength(1);
		for (const key of ['place', 'year', 'season', 'timeOfDay']) {
			expect(body.panel[key]).toBeUndefined();
		}
		expect(sentLook(ctx.requests!.bodies.at(-1)!, 'Mira')?.look).toBe(MIRA_LOOK);
	},
);

Then("the AI gets Mira's look exactly as I wrote it", async ({ page, ctx }) => {
	expect(sentLook(ctx.requests!.bodies.at(-1)!, 'Mira')?.look).toBe(MIRA_LOOK);
	expect(sentLook(ctx.requests!.bodies.at(-1)!, 'Mira')?.description).toBeUndefined();
	expect((await stored(page, ctx)).characters[0]?.look).toBe(MIRA_LOOK);
});

// REQ-864-1

When('I look at the Cast tab on a {int} px wide screen', async ({ page, ctx }, width: number) => {
	ctx.widths = [width];
	await page.setViewportSize({ width, height: 900 });
	// A tab from 48em, and on a phone the Cast list's sheet (#810).
	await expect(await pickTab(page, m.inspectorCast)).toBeVisible();
});
