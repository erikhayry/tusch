// A selected panel's settings in the right panel, in a fixed order (#801).
import { expect, type Locator } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { stored } from '../../panelImages';
import { WorkspacePage } from '../pages/workspacePage';
import { openWide, selectOnCanvas } from '../canvas';
import { sceneField } from './writtenComic';

/** Whether each item comes after the one before it in the page. */
async function inOrder(items: Locator[]) {
	const handles = await Promise.all(items.map((item) => item.elementHandle()));
	for (let at = 1; at < handles.length; at++) {
		const follows = await handles[at - 1]!.evaluate(
			(before, after) =>
				Boolean(before.compareDocumentPosition(after!) & Node.DOCUMENT_POSITION_FOLLOWING),
			handles[at],
		);
		expect(follows, `item ${at + 1} comes after item ${at}`).toBe(true);
	}
}

Then(
	'the right panel shows, in this order: "Panel 1 of" the panel count and its heading with "Delete panel", "Redraw", "Captions", "Dialogue", "How the AI described this scene", its setting and "Take out of the comic"',
	async ({ page, ctx }) => {
		const { inspector } = new WorkspacePage(page);
		const { panels } = await stored(page, ctx);
		const heading = (name: string) => inspector.getByRole('heading', { name, exact: true });
		const items = [
			inspector.getByText(m.panelOfTotal({ number: 1, total: panels.length }), { exact: true }),
			heading(panels[0]!.editorialTitle.trim() || m.panelNumber({ number: 1 })),
			inspector.getByRole('button', { name: m.deletePanel(), exact: true }),
			heading(m.redraw()),
			heading(m.captions()),
			heading(m.dialogue()),
			heading(m.sceneByAi()),
			heading(m.setting()),
			inspector.getByRole('button', { name: m.takeOutOfComic(), exact: true }),
		];
		for (const item of items) {
			await expect(item).toBeVisible();
		}
		await inOrder(items);
	},
);

// REQ-891-1, REQ-891-2

Then('the right panel has no layout to choose', async ({ page }) => {
	const { inspector } = new WorkspacePage(page);
	await expect(
		inspector.getByRole('button', { name: m.takeOutOfComic(), exact: true }),
	).toBeVisible();
	await expect(
		inspector.getByRole('group', { name: m.pageLayoutOf({ number: 1 }), exact: true }),
	).toHaveCount(0);
});

Then('"Take out of the comic" says {string}', async ({ page }, note: string) => {
	const { inspector } = new WorkspacePage(page);
	await expect(
		inspector.getByRole('button', { name: m.takeOutOfComic(), exact: true }),
	).toHaveAccessibleDescription(note);
	await expect(inspector.getByText(note, { exact: true })).toBeVisible();
});

Then(
	`"How the AI described this scene" shows the scene as text I can't edit`,
	async ({ page, ctx }) => {
		const section = new WorkspacePage(page).inspector.getByRole('region', {
			name: m.sceneByAi(),
			exact: true,
		});
		const [panel] = (await stored(page, ctx)).panels;
		await expect(section.getByText(panel!.visualDescription, { exact: true })).toBeVisible();
		await expect(section.getByRole('textbox')).toHaveCount(0);
	},
);

When('I select the panel on the canvas', async ({ page, ctx }) => {
	await openWide(page, ctx.comicUrl!);
	await selectOnCanvas(page, 1);
});

Then(
	'"Scene" is a field I can edit, holding what happens in the picture',
	async ({ page, ctx }) => {
		const field = sceneField(new WorkspacePage(page).inspector);
		const [panel] = (await stored(page, ctx)).panels;
		await expect(field).toHaveValue(panel!.visualDescription);
		await expect(field).toBeEditable();
	},
);
