// Adding and deleting panels (REQ-013, REQ-190-1, REQ-225-4, REQ-237-1, REQ-238-2, REQ-298-1,
// REQ-323-5, REQ-445-2 … REQ-445-6, REQ-449-3, REQ-805-2, REQ-805-4).
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { activityCard } from '../../activityCard';
import { Given, Then, When, type Ctx } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { coverHeading } from '../../covers';
import { activate } from '../../keyboard';
import { comicOf, filesOf, openComic, openPanel, stored } from '../../panelImages';
import { control } from '../../requests';
import { storedFiles } from '../../storage';
import { WorkspacePage } from '../pages/workspacePage';
import { KidsPanelPage } from '../../kids/pages/kidsPanelPage';
import { canvasPanel } from '../canvas';
import { pressSidePanelToggle } from '../tabs';
import { inBar, pressInBar } from '../toolbar';

/** The add box the bottom bar's "Add panel" opens (#805). */
class Panels {
	readonly workspace: WorkspacePage;
	constructor(readonly page: Page) {
		this.workspace = new WorkspacePage(page);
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

/**
 * Opens the add box named `name` from the bottom bar (#805): "Add panel after panel n" with panel
 * n selected, else with the cover selected, which adds first, as in a comic with no panels.
 */
export async function openAddBox(page: Page, ctx: Ctx, name: string, select = true) {
	const after = new RegExp(`^${m.addPanelAfter({ number: 0 }).replace('0', '(\\d+)')}$`).exec(name);
	// Unless what is selected already says where it goes, such as an empty slot.
	if (select && after) {
		await openPanel(page, ctx, Number(after[1]));
	} else if (select && new URL(page.url()).pathname !== new URL(comicOf(ctx)).pathname) {
		// The cover: the comic's own address.
		await gotoHydrated(page, comicOf(ctx));
	}
	await pressInBar(page, inBar(page, m.addPanel()));
	await expect(new Panels(page).popup(name)).toBeVisible();
}

/** Opens the add box, types any instruction and adds the panel. */
export async function addPanel(
	page: Page,
	ctx: Ctx,
	name: string,
	instruction: string,
	wait = true,
	select = true,
) {
	ctx.before = await panelIds(page, ctx);
	const panels = new Panels(page);
	await openAddBox(page, ctx, name, select);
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
	if (ctx.cannotSave) {
		return;
	}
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

// REQ-237-1, REQ-190-1, REQ-805-2

When(
	/^I open panel 1 and add a panel (before panel 1|after panel 1|after the last panel)$/,
	async ({ page, ctx }, where: string) => {
		await openPanel(page, ctx, 1);
		await addPanel(page, ctx, await addName(page, ctx, where), '');
	},
);

Then(
	/^the new panel is (panel 1|panel 2|the last panel)( on the canvas and)? in the list, the others keep their order, and it is selected$/,
	async ({ page, ctx }, place: string, onCanvas: string | null) => {
		const { ids, added, index } = await newPanel(page, ctx);
		const expected = place === 'the last panel' ? ids.length - 1 : Number(place.slice(-1)) - 1;
		expect(index).toBe(expected);
		expect(ids.filter((id) => id !== added)).toEqual(ctx.before);
		const { panels } = new Panels(page).workspace;
		await expect(panels).toHaveCount(ids.length);
		// The new panel is selected (#805), and focus is on it (docs/rules/forms.md).
		await expect(page).toHaveURL(new RegExp(`/panel/${added}$`));
		await expect(panels.nth(index)).toHaveAttribute('aria-current', 'page');
		await expect(panels.nth(index)).toBeFocused();
		if (onCanvas) {
			await expect(canvasPanel(page, index + 1)).toHaveAttribute('aria-current', 'true');
		}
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
			await expect(workspace.stage.getByRole('heading', { level: 2 })).toHaveText(coverHeading());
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
	/^I select panel 1, press "Add panel" in the bottom bar(?:, type "([^"]*)" and press "Cancel"| and press Escape)$/,
	async ({ page, ctx }, text: string | null) => {
		const name = m.addPanelAfter({ number: 1 });
		ctx.before = await panelIds(page, ctx);
		const panels = new Panels(page);
		await openAddBox(page, ctx, name);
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
	`the box closes, focus is back on the bottom bar's "Add panel" and the comic still has the same panels`,
	async ({ page, ctx }) => {
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(inBar(page, m.addPanel())).toBeFocused();
		expect(await panelIds(page, ctx)).toEqual(ctx.before);
	},
);

When('I press {string}', async ({ page }, name: string) => {
	// In page mode and New comic the button is on its page or dialog; in the workspace, in the
	// storyboard.
	const { pathname } = new URL(page.url());
	// The side panels' toggle is in the left panel's header, or beside the title (#900).
	if (name === m.showSidePanels() || name === m.hideSidePanels()) {
		await pressSidePanelToggle(
			page,
			name === m.showSidePanels() ? m.showSidePanels : m.hideSidePanels,
		);
		return;
	}
	// The workspace's bottom bar comes first: Draw and Redraw (#795).
	const button = inBar(page, name);
	if (await button.isVisible()) {
		await pressInBar(page, button);
		return;
	}
	// A kids comic's panel screen has its Remove buttons in the speech step.
	const kidsRemove = new KidsPanelPage(page).speech.getByRole('button', { name, exact: true });
	if (await kidsRemove.isVisible()) {
		await activate(page, kidsRemove);
		return;
	}
	const target = pathname.includes('/page/')
		? page.getByRole('main').getByRole('button', { name, exact: true })
		: pathname === '/new'
			? page.getByRole('dialog').getByRole('button', { name, exact: true })
			: new Panels(page).workspace.storyboard.getByRole('button', { name, exact: true });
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

Then('the new panel shows in the storyboard', async ({ page, ctx }) => {
	await newPanel(page, ctx);
	await expect(new WorkspacePage(page).panels).toHaveCount(1);
});

When(
	'I add a panel from the bottom bar with the instruction {string}',
	async ({ page, ctx }, instruction: string) => {
		await watchPanelRequests(page, ctx);
		await addPanel(page, ctx, m.addPanel(), instruction);
	},
);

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
