// Adding and deleting panels (REQ-013, REQ-021, REQ-190-1, REQ-225-4, REQ-237-1, REQ-238-2,
// REQ-298-1, REQ-323-2, REQ-323-5, REQ-445-1 … REQ-445-7, REQ-449-3).
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { activityCard } from '../../activityCard';
import { Given, Then, When, type Ctx } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { activate, tabTo } from '../../keyboard';
import { filesOf, openComic, openPanel, stored } from '../../panelImages';
import { control } from '../../requests';
import { storedFiles } from '../../storage';
import { WorkspacePage } from '../pages/workspacePage';
import { bottomBar, inBar, pressInBar } from '../toolbar';

/** The storyboard's add buttons and the popup they open. */
class Panels {
	readonly workspace: WorkspacePage;
	constructor(readonly page: Page) {
		this.workspace = new WorkspacePage(page);
	}

	add(name: string) {
		return this.workspace.storyboard.getByRole('button', { name, exact: true });
	}

	/** Every add button on the page, wherever it is. */
	get addButtons() {
		return this.page.getByRole('button', {
			name: new RegExp(
				`^(${m.addPanel()}|${m.addPanelBefore({ number: 0 }).replace('0', '\\d+')}|${m.addPanelAfter({ number: 0 }).replace('0', '\\d+')})$`,
			),
		});
	}

	popup(name: string) {
		return this.page.getByRole('dialog', { name, exact: true });
	}

	get instruction() {
		return this.page.getByLabel(m.addPanelInstruction(), { exact: true });
	}

	get deletePanel() {
		return this.workspace.inspector.getByRole('button', { name: m.deletePanel(), exact: true });
	}

	get confirmDelete() {
		return this.page.getByRole('alertdialog').getByRole('button', { name: m.deletePanel() });
	}

	/** The storyboard's panel links, in order, by their names. */
	links() {
		return this.workspace.panels.allInnerTexts();
	}
}

/** The comic's panel ids, in order, as stored. */
const panelIds = async (page: Page, ctx: Ctx) =>
	(await stored(page, ctx)).panels.map(({ id }) => id);

/** The add button for a place: "before panel 1", "after panel 2", "after the last panel". */
async function addName(page: Page, ctx: Ctx, where: string) {
	if (where === 'before panel 1') {
		return m.addPanelBefore({ number: 1 });
	}
	if (where === 'after the last panel') {
		return m.addPanelAfter({ number: (await panelIds(page, ctx)).length });
	}
	return m.addPanelAfter({ number: Number(/\d+/.exec(where)?.[0]) });
}

/** Opens the popup from an add button, types any instruction and adds the panel. */
export async function addPanel(
	page: Page,
	ctx: Ctx,
	name: string,
	instruction: string,
	wait = true,
) {
	ctx.before = await panelIds(page, ctx);
	const panels = new Panels(page);
	await activate(page, panels.add(name));
	await expect(panels.instruction).toBeFocused();
	if (instruction !== '') {
		await page.keyboard.type(instruction);
	}
	await page.keyboard.press('Tab');
	await expect(
		panels.popup(name).getByRole('button', { name: m.addPanel(), exact: true }),
	).toBeFocused();
	await page.keyboard.press('Enter');
	if (wait) {
		await expect
			.poll(async () => (await panelIds(page, ctx)).length)
			.toBe((ctx.before as string[]).length + 1);
	}
}

/** The id the comic gained since the step that added a panel. */
async function newPanel(page: Page, ctx: Ctx) {
	const before = ctx.before as string[];
	const ids = await panelIds(page, ctx);
	const added = ids.find((id) => !before.includes(id));
	expect(added).toBeDefined();
	return { ids, added: added!, index: ids.indexOf(added!) };
}

/** Deletes the open panel from the inspector, confirming it. */
async function deleteOpenPanel(page: Page) {
	const panels = new Panels(page);
	await activate(page, panels.deletePanel);
	await expect(page.getByRole('alertdialog')).toBeVisible();
	await activate(page, panels.confirmDelete);
}

/** Deletes panel `number`, confirming, and waits for it to go. */
export async function deletePanel(page: Page, ctx: Ctx, number: number) {
	// The comic as it was, for the checks on what went with the panel (REQ-047).
	ctx.comic = await stored(page, ctx);
	ctx.before = ctx.comic.panels.map(({ id }) => id);
	await openPanel(page, ctx, number);
	await deleteOpenPanel(page);
	await expect
		.poll(async () => (await panelIds(page, ctx)).length)
		.toBe((ctx.before as string[]).length - 1);
}

// REQ-013, REQ-225-4

When(
	/^I delete panel (\d+)(?: on the comic's page| and confirm)?$/,
	async ({ page, ctx }, number: string) => {
		await deletePanel(page, ctx, Number(number));
	},
);

Then(
	'the comic has one panel fewer, and panel 2 is the one that was panel 3',
	async ({ page, ctx }) => {
		const before = ctx.before as string[];
		const ids = await panelIds(page, ctx);
		expect(ids).toEqual(before.filter((_, index) => index !== 1));
		expect(ids[1]).toBe(before[2]);
	},
);

Then(
	'panel 1 is the one that was panel 2, and focus is on its thumbnail in the storyboard',
	async ({ page, ctx }) => {
		const before = ctx.before as string[];
		expect((await panelIds(page, ctx))[0]).toBe(before[1]);
		await expect(new WorkspacePage(page).panels.first()).toBeFocused();
	},
);

// REQ-021, REQ-237-1, REQ-190-1

Then(
	'it offers to add a panel before panel 1 once, and after each panel once',
	async ({ page, ctx }) => {
		const count = (await panelIds(page, ctx)).length;
		const names = [
			m.addPanelBefore({ number: 1 }),
			...Array.from({ length: count }, (_, index) => m.addPanelAfter({ number: index + 1 })),
		];
		// In the panel list; the bottom bar's "Add panel" adds after the selected one (#795).
		const panels = new Panels(page);
		await expect(panels.workspace.storyboard.locator(panels.addButtons)).toHaveCount(names.length);
		for (const name of names) {
			await expect(new Panels(page).add(name)).toHaveCount(1);
		}
	},
);

When(
	/^I open panel 1 and add a panel (before panel 1|after panel 1|after the last panel)$/,
	async ({ page, ctx }, where: string) => {
		await openPanel(page, ctx, 1);
		ctx.openedAt = page.url();
		await addPanel(page, ctx, await addName(page, ctx, where), '');
	},
);

Then(
	/^the new panel is (panel 1|panel 2|the last panel) in the list, the others keep their order, and I am still on the same page$/,
	async ({ page, ctx }, place: string) => {
		const { ids, added, index } = await newPanel(page, ctx);
		const expected = place === 'the last panel' ? ids.length - 1 : Number(place.slice(-1)) - 1;
		expect(index).toBe(expected);
		expect(ids.filter((id) => id !== added)).toEqual(ctx.before);
		await expect(new Panels(page).workspace.panels).toHaveCount(ids.length);
		expect(page.url()).toBe(ctx.openedAt);
		// After an AI request, focus goes to the new panel (docs/rules/forms.md).
		await expect(new Panels(page).workspace.panels.nth(index)).toBeFocused();
	},
);

Then('after a reload the panel list keeps that order', async ({ page, ctx }) => {
	const shown = await new Panels(page).links();
	await page.reload();
	await expect(page.locator('html[data-hydrated]')).toBeAttached();
	await expect.poll(() => new Panels(page).links()).toEqual(shown);
	expect(shown).toHaveLength((await panelIds(page, ctx)).length);
});

Then(
	`the new panel's link in the panel list is named "Panel 1", and the page has no accessibility violations`,
	async ({ page }) => {
		const first = new WorkspacePage(page).panels.first();
		await expect(first).toHaveAccessibleName(m.panelNumber({ number: 1 }));
		const { violations } = await new AxeBuilder({ page }).analyze();
		expect(violations.map(({ id }) => id)).toEqual([]);
	},
);

// REQ-298-1

Given('I added an untitled panel before panel 1', async ({ page, ctx }) => {
	await openPanel(page, ctx, 1);
	// The AI's new panel has no title (the mock's answer), as a panel can.
	await addPanel(page, ctx, m.addPanelBefore({ number: 1 }), '');
	expect((await stored(page, ctx)).panels[0]?.editorialTitle).toBe('');
});

Then(
	/^the right panel shows "Panel (\d+) of" the panel count above a heading that reads ("Panel 1"|its title)$/,
	async ({ page, ctx }, number: string, heading: string) => {
		const index = Number(number) - 1;
		const { panels } = await stored(page, ctx);
		const workspace = new WorkspacePage(page);
		const position = workspace.stage.getByText(
			m.panelOfTotal({ number: index + 1, total: panels.length }),
			{ exact: true },
		);
		// The selection's heading is the first in its region; the right panel has more below.
		const title = workspace.stage.getByRole('heading', { level: 2 }).first();
		await expect(title).toHaveText(
			heading === 'its title' ? panels[index]!.editorialTitle : 'Panel 1',
		);
		const [above, below] = await Promise.all([position.boundingBox(), title.boundingBox()]);
		expect(above!.y).toBeLessThan(below!.y);
	},
);

// REQ-238-2

Given('I added panels until it has {int}', async ({ page, ctx }, total: number) => {
	// Each panel is one AI request, through the UI.
	test.info().setTimeout(test.info().timeout + total * 1_500);
	await openComic(page, ctx);
	while ((await panelIds(page, ctx)).length < total) {
		const count = (await panelIds(page, ctx)).length;
		await addPanel(page, ctx, m.addPanelAfter({ number: count }), '');
	}
});

Then(
	'its row in the Pages list is in view and is the only one marked as the current panel',
	async ({ page }) => {
		const { storyboard, panels } = new WorkspacePage(page);
		const current = storyboard.locator('[aria-current="page"]');
		await expect(current).toHaveCount(1);
		await expect(panels.last()).toHaveAttribute('aria-current', 'page');
		await expect(panels.last()).toBeInViewport();
	},
);

// REQ-323-2

Then(
	'the storyboard\'s add-panel buttons are icons, one before panel 1 and one after each panel, each named by a tooltip, and the bottom bar\'s "Add panel" is the only other one',
	async ({ page, ctx }) => {
		const panels = new Panels(page);
		const count = (await panelIds(page, ctx)).length;
		const inStoryboard = panels.workspace.storyboard.locator(panels.addButtons);
		await expect(inStoryboard).toHaveCount(count + 1);
		await expect(panels.addButtons).toHaveCount(count + 2);
		await expect(bottomBar(page).locator(panels.addButtons)).toHaveAccessibleName(m.addPanel());
		for (const [index, button] of (await inStoryboard.all()).entries()) {
			const name =
				index === 0 ? m.addPanelBefore({ number: 1 }) : m.addPanelAfter({ number: index });
			await expect(button).toHaveAccessibleName(name);
			// An icon: no words of its own, only the name its tooltip shows.
			expect((await button.innerText()).trim()).toBe('+');
			await tabTo(page, button);
			await expect(page.getByText(name, { exact: true })).toBeVisible();
		}
	},
);

// REQ-323-5

When(
	/^I press "Delete panel" in the inspector for panel (\d+) and confirm$/,
	async ({ page, ctx }, number: string) => {
		const index = Number(number) - 1;
		const comic = await stored(page, ctx);
		ctx.before = comic.panels.map(({ id }) => id);
		ctx.pictureFiles = filesOf(comic.panels[index]?.image);
		expect(ctx.pictureFiles.length).toBeGreaterThan(0);
		await openPanel(page, ctx, index + 1);
		await deleteOpenPanel(page);
		ctx.deleted = comic.panels[index]?.id;
	},
);

Then(
	/^(panel 1|the new first panel|the cover) is on the stage, and the comic no longer has that panel or its image files$/,
	async ({ page, ctx }, opens: string) => {
		await expect.poll(() => panelIds(page, ctx)).not.toContain(ctx.deleted);
		const workspace = new WorkspacePage(page);
		if (opens === 'the cover') {
			await expect(page).not.toHaveURL(/\/panel\//);
			await expect(workspace.stage.getByRole('heading', { level: 2 })).toHaveText(m.cover());
		} else {
			await expect(page).toHaveURL(new RegExp(`/panel/${(await panelIds(page, ctx))[0]}$`));
			await expect(workspace.position(1)).toBeVisible();
		}
		await expect.poll(() => storedFiles(page)).not.toContain(ctx.pictureFiles![0]);
		for (const file of ctx.pictureFiles!) {
			expect(await storedFiles(page)).not.toContain(file);
		}
	},
);

// REQ-445

When(/^I open its first panel and press "([^"]*)"$/, async ({ page, ctx }, name: string) => {
	await openPanel(page, ctx, 1);
	await activate(page, new Panels(page).add(name));
});

Then(
	/^I see the "([^"]*)" popup with the field "([^"]*)", an "([^"]*)" button and a "([^"]*)" button$/,
	async ({ page }, name: string, field: string, add: string, cancel: string) => {
		const popup = new Panels(page).popup(name);
		await expect(popup).toBeVisible();
		await expect(popup.getByLabel(field, { exact: true })).toBeVisible();
		await expect(popup.getByRole('button', { name: add, exact: true })).toBeVisible();
		await expect(popup.getByRole('button', { name: cancel, exact: true })).toBeVisible();
	},
);

Then(/^focus is in "([^"]*)"$/, async ({ page }, field: string) => {
	await expect(page.getByLabel(field, { exact: true })).toBeFocused();
});

/** Records the panel requests the app sends, to read what the AI was told. */
async function watchPanelRequests(page: Page, ctx: Ctx, fail = false) {
	const controlled = await control(page, 'panel', fail ? { failFirst: 1 } : {});
	ctx.apiCalls = controlled.bodies;
}

When(
	/^I add a panel after panel 1 (?:with the instruction "([^"]*)"|and leave the instruction empty)( and it fails)?$/,
	async ({ page, ctx }, instruction: string | null, fails: string | null) => {
		await openPanel(page, ctx, 1);
		await watchPanelRequests(page, ctx, fails !== null);
		ctx.card = 'newPanel';
		await addPanel(page, ctx, m.addPanelAfter({ number: 1 }), instruction ?? '', fails === null);
	},
);

Given(
	'I added a panel after panel 1 with the instruction {string}',
	async ({ page, ctx }, instruction: string) => {
		await openPanel(page, ctx, 1);
		await addPanel(page, ctx, m.addPanelAfter({ number: 1 }), instruction);
	},
);

Then('the popup closes and the new panel shows as panel 2', async ({ page, ctx }) => {
	await expect(page.getByRole('dialog')).toHaveCount(0);
	const { index } = await newPanel(page, ctx);
	expect(index).toBe(1);
	await expect(new WorkspacePage(page).panels.nth(1)).toHaveAccessibleName(
		m.panelNumber({ number: 2 }),
	);
});

/** What the last panel request asked for. */
const lastRequest = (ctx: Ctx) => JSON.parse(ctx.apiCalls!.at(-1)!) as { instruction?: string };

Then('the AI is told {string} for the new panel', async ({ ctx }, instruction: string) => {
	expect(lastRequest(ctx).instruction).toBe(instruction);
});

Then('the AI is given no instruction for the new panel', async ({ ctx }) => {
	expect(lastRequest(ctx).instruction).toBeUndefined();
});

When(
	/^I press "([^"]*)"(?:, type "([^"]*)" and press "Cancel"| and press Escape)$/,
	async ({ page, ctx }, name: string, text: string | null) => {
		await openPanel(page, ctx, 1);
		ctx.before = await panelIds(page, ctx);
		const panels = new Panels(page);
		await activate(page, panels.add(name));
		await expect(panels.instruction).toBeFocused();
		if (text === null) {
			await page.keyboard.press('Escape');
		} else {
			await page.keyboard.type(text);
			await activate(
				page,
				panels.popup(name).getByRole('button', { name: m.cancel(), exact: true }),
			);
		}
	},
);

Then(
	/^the popup closes, focus is back on "([^"]*)" and the comic still has the same panels$/,
	async ({ page, ctx }, name: string) => {
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(new Panels(page).add(name)).toBeFocused();
		expect(await panelIds(page, ctx)).toEqual(ctx.before);
	},
);

When('I press {string}', async ({ page }, name: string) => {
	// In page mode and New comic the button is on its page or dialog; in the workspace, in the
	// storyboard.
	const { pathname } = new URL(page.url());
	// The workspace's bottom bar comes first: Draw, Redraw and the side panels' toggle (#795).
	const button = inBar(page, name);
	if (await button.isVisible()) {
		await pressInBar(page, button);
		return;
	}
	const target = pathname.includes('/page/')
		? page.getByRole('main').getByRole('button', { name, exact: true })
		: pathname === '/new'
			? page.getByRole('dialog').getByRole('button', { name, exact: true })
			: new Panels(page).add(name);
	await activate(page, target);
});

Then('{string} is empty', async ({ page }, field: string) => {
	await expect(page.getByLabel(field, { exact: true })).toHaveValue('');
});

Given('I deleted all its panels', async ({ page, ctx, $testInfo }) => {
	// Each deletion asks first and writes once: give each its own time.
	$testInfo.setTimeout($testInfo.timeout + (await panelIds(page, ctx)).length * 3_000);
	while ((await panelIds(page, ctx)).length > 0) {
		await deletePanel(page, ctx, 1);
	}
});

When(
	'I press "Add panel" in the storyboard and add it with the instruction {string}',
	async ({ page, ctx }, instruction: string) => {
		await gotoHydrated(page, ctx.comicUrl!);
		await watchPanelRequests(page, ctx);
		await addPanel(page, ctx, m.addPanel(), instruction);
	},
);

Then('the new panel shows in the storyboard', async ({ page, ctx }) => {
	await newPanel(page, ctx);
	await expect(new WorkspacePage(page).panels).toHaveCount(1);
});

// REQ-449-3

Then(
	/^the "([^"]*)" popup is open again with "([^"]*)" in its field, and focus is in that field$/,
	async ({ page }, name: string, text: string) => {
		const panels = new Panels(page);
		await expect(panels.popup(name)).toBeVisible();
		await expect(panels.instruction).toHaveValue(text);
		await expect(panels.instruction).toBeFocused();
	},
);

Then('the comic still has the same panels and the page shows no error', async ({ page, ctx }) => {
	expect(await panelIds(page, ctx)).toEqual(ctx.before);
	await expect(activityCard(page, 'newPanel', 'failed')).toHaveCount(0);
	await expect(page.getByRole('alert')).toHaveCount(0);
});
