import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import { expect, type Locator, type Page } from '@playwright/test';
import { comicFrom, Then, When } from '../bdd';
import { confirmDeletion } from '../confirm';
import { gotoHydrated } from '../gotoHydrated';
import { activate } from '../keyboard';

/** Each removal list on the panel page: its Delete button's name and its heading. */
const PANEL_LISTS = {
	caption: { deleteLabel: m.deleteCaption, heading: m.captions, headingName: 'Captions' },
	'dialogue line': {
		deleteLabel: m.deleteDialogue,
		heading: m.dialogues,
		headingName: 'Dialogues',
	},
} as const;
type PanelList = keyof typeof PANEL_LISTS;

function panelOf(comic: Comic, number: number) {
	const panel = comic.panels[number - 1];
	if (!panel) {
		throw new Error(`comic ${comic.id} has no panel ${number}`);
	}
	return panel;
}

/** Open the panel's page unless it is open already: a second delete keeps the focus it left. */
async function onPanelPage(page: Page, comic: Comic, number: number) {
	const path = `/comic/${comic.id}/${panelOf(comic, number).id}`;
	if (!new URL(page.url()).pathname.endsWith(path)) {
		await gotoHydrated(page, path);
	}
}

async function deleteWith(page: Page, button: Locator) {
	await activate(page, button);
	await confirmDeletion(page);
}

const deleteButton = (page: Page, list: PanelList, number: number) =>
	page.getByRole('button', { name: PANEL_LISTS[list].deleteLabel({ number }), exact: true });

for (const list of Object.keys(PANEL_LISTS) as PanelList[]) {
	When(
		`I delete ${list} {int} of panel {int}`,
		async ({ page, ctx }, number: number, panel: number) => {
			const comic = comicFrom(ctx);
			await onPanelPage(page, comic, panel);
			const items = page
				.getByRole('list', { name: PANEL_LISTS[list].heading(), exact: true })
				.getByRole('listitem');
			const before = await items.count();
			await deleteWith(page, deleteButton(page, list, number));
			await expect(items).toHaveCount(before - 1);
		},
	);

	Then(`focus is on the Delete button of ${list} {int}`, async ({ page }, number: number) => {
		await expect(deleteButton(page, list, number)).toBeFocused();
	});

	Then(`focus is on the ${PANEL_LISTS[list].headingName} heading`, async ({ page }) => {
		await expect(
			page.getByRole('heading', { name: PANEL_LISTS[list].heading(), exact: true }),
		).toBeFocused();
	});
}

const deletePanelButton = (page: Page, number: number) =>
	page.getByRole('button', { name: m.deletePanel({ number }), exact: true });

When("I delete panel {int} on the comic's page", async ({ page, ctx }, number: number) => {
	const comic = comicFrom(ctx);
	await gotoHydrated(page, `/comic/${comic.id}`);
	await deleteWith(page, deletePanelButton(page, number));
	await expect(deletePanelButton(page, comic.panels.length)).toHaveCount(0);
});

Then(
	"focus is on the Delete button of panel {int} on the comic's page",
	async ({ page }, number: number) => {
		await expect(deletePanelButton(page, number)).toBeFocused();
	},
);

/** The Delete buttons of the comics made from that article (they share its title), in page order. */
const deleteComicButtons = (page: Page, comic: Comic) =>
	page.getByRole('main').getByRole('button', { name: m.deleteComic({ title: comic.title }) });

When('I delete the first comic in my library', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	if (new URL(page.url()).pathname !== '/') {
		await gotoHydrated(page, '/');
	}
	const before = await deleteComicButtons(page, comic).count();
	await deleteWith(page, deleteComicButtons(page, comic).first());
	await expect(deleteComicButtons(page, comic)).toHaveCount(before - 1);
});

Then('focus is on the Delete button of the comic that is left', async ({ page, ctx }) => {
	const left = deleteComicButtons(page, comicFrom(ctx));
	await expect(left).toHaveCount(1);
	await expect(left).toBeFocused();
});

Then('focus is on the {string} heading', async ({ page }, name: string) => {
	expect(name).toBe(m.yourComics());
	await expect(page.getByRole('heading', { name, exact: true })).toBeFocused();
});

Then('focus is on the {string} button', async ({ page }, name: string) => {
	expect(name).toBe(m.addCover());
	await expect(page.getByRole('button', { name, exact: true })).toBeFocused();
});
