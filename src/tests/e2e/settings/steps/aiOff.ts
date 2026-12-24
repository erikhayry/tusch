// "Use AI" in Settings, and the app with it off (#1028).
import { expect, type Page } from '@playwright/test';
import { API_PATHS } from '../../requests';
import { m } from '#lib/paraglide/messages.js';
import { type Ctx, Given, Then, When } from '../../bdd';
import { ComposerPage } from '../../composer/pages/composerPage';
import { startEpisode } from '../../episodes';
import { gotoHydrated } from '../../gotoHydrated';
import { KidsPanelPage } from '../../kids/pages/kidsPanelPage';
import { activate, typeInto } from '../../keyboard';
import { LibraryPage } from '../../library/pages/libraryPage';
import { stored } from '../../panelImages';
import { pngFile } from '../../pictures';
import { VIEWS } from '../../views';
import { WorkspacePage } from '../../workspace/pages/workspacePage';
import { addWrittenPanel } from '../../writtenComic';
import { SettingsPage } from '../pages/settingsPage';

const useAi = (page: Page) => page.getByRole('switch', { name: m.useAi(), exact: true });

/** Settings' groups, by their names, whichever show. */
const groups = (page: Page) =>
	page.getByRole('dialog', { name: m.settings() }).getByRole('heading', { level: 3 });

/** Switches AI off, and notes every request to the comics API from then on. */
async function switchOff(page: Page, ctx: Ctx) {
	await gotoHydrated(page, VIEWS.settings);
	await expect(useAi(page)).toHaveAttribute('aria-checked', 'true');
	await activate(page, useAi(page));
	await expect(useAi(page)).toHaveAttribute('aria-checked', 'false');
	await expect(useAi(page)).toBeFocused();
	const requests: string[] = [];
	ctx.comicRequests = requests;
	page.on('request', (request) => {
		const { pathname } = new URL(request.url());
		if (request.method() === 'POST' && pathname.startsWith(API_PATHS.comic)) {
			requests.push(pathname);
		}
	});
}

/** No button on the page is named by one of the AI's actions. */
async function expectNoAi(page: Page) {
	const names = [
		m.draw(),
		m.redraw(),
		m.suggest(),
		m.suggestForScene(),
		m.fixCrop(),
		m.kidsDrawPicture(),
		m.kidsRedraw(),
	];
	for (const name of names) {
		await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
	}
}

When('I switch "Use AI" off in Settings', async ({ page, ctx }) => {
	await switchOff(page, ctx);
});

Given('I switched "Use AI" off', async ({ page, ctx }) => {
	await switchOff(page, ctx);
});

Then(
	"Settings has only what isn't about the AI, also after I reload the page",
	async ({ page }) => {
		const left = [m.languageGroup(), m.appearance(), m.backupGroup(), m.storageGroup()];
		await expect(groups(page)).toHaveText(left);
		await gotoHydrated(page, VIEWS.settings);
		await expect(useAi(page)).toHaveAttribute('aria-checked', 'false');
		await expect(groups(page)).toHaveText(left);
	},
);

Then('switching "Use AI" on again shows my key as saved', async ({ page }) => {
	await activate(page, useAi(page));
	await expect(useAi(page)).toHaveAttribute('aria-checked', 'true');
	await expect(new SettingsPage(page).keyGroup.getByText(m.keyBadgeSaved())).toBeVisible();
});

Then(
	'it offers only "Write it yourself" and "New episode", and no key is asked for',
	async ({ page }) => {
		const ways = page.getByRole('list', { name: m.waysToStart() }).getByRole('link');
		await expect(ways).toHaveCount(2);
		const library = new LibraryPage(page);
		await expect(library.wayToStart(m.writeMyOwn())).toBeVisible();
		await expect(library.wayToStart(m.newEpisode())).toBeVisible();
		await expect(page.getByRole('link', { name: m.writeYourself(), exact: true })).toBeVisible();
		await expect(page.getByRole('button', { name: m.makeWithAi(), exact: true })).toHaveCount(0);
	},
);

Then(
	'the address of a kids comic opens "Write it yourself", with no "Generate style"',
	async ({ page }) => {
		await gotoHydrated(page, `${VIEWS.composer}?mode=kids`);
		const composer = new ComposerPage(page);
		await expect(composer.modes.getByRole('tab')).toHaveCount(2);
		await expect(composer.writeMyOwn).toHaveAttribute('aria-selected', 'true');
		await expect(composer.title).toBeVisible();
		await composer.chooseStyle(m.styleCustomName());
		await expect(composer.customStyle).toBeVisible();
		await expect(composer.generateStyle).toHaveCount(0);
	},
);

Then('nothing there draws or suggests', async ({ page }) => {
	await expect(new WorkspacePage(page).upload).toBeVisible();
	await expectNoAi(page);
});

Then('I can upload my own picture, and remove it again', async ({ page, ctx }) => {
	const workspace = new WorkspacePage(page);
	await workspace.chooseFile(workspace.upload, await pngFile(page, 300, 400));
	await expect
		.poll(async () => (await stored(page, ctx)).panels[0]?.image?.portrait?.src)
		.toMatch(/\.webp$/);
	await activate(page, workspace.stage.getByRole('button', { name: m.removeImage(), exact: true }));
	await activate(
		page,
		workspace.removeDialog.getByRole('button', { name: m.removeImage(), exact: true }),
	);
	await expect.poll(async () => (await stored(page, ctx)).panels[0]?.image).toBeUndefined();
	// Its own button went with the picture, so focus goes to the one that adds another.
	await expect(workspace.upload).toBeFocused();
	expect(ctx.comicRequests).toEqual([]);
});

When('I add a panel saying {string} happens in it', async ({ page, ctx }, scene: string) => {
	await addWrittenPanel(page, ctx, scene);
	ctx.typed = scene;
});

Then(
	'it is in the comic with those words, and nothing was sent to the AI',
	async ({ page, ctx }) => {
		expect((await stored(page, ctx)).panels.at(-1)?.visualDescription).toBe(ctx.typed);
		expect(ctx.comicRequests).toEqual([]);
	},
);

When('I start its next episode and call it {string}', async ({ page, ctx }, title: string) => {
	const composer = await startEpisode(page, ctx);
	await expect(composer.storyGroup).toHaveCount(0);
	await typeInto(page, composer.title, title);
	await activate(page, composer.submit);
	await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}$/);
	await expect(new WorkspacePage(page).title).toHaveText(title);
	ctx.comicUrl = page.url();
});

Then(
	'the episode opens empty with the same characters, and nothing was sent to the AI',
	async ({ page, ctx }) => {
		const earlier = ctx.before as Awaited<ReturnType<typeof stored>>;
		const comic = await stored(page, ctx);
		expect(comic.panels).toEqual([]);
		expect(comic.characters.map(({ name }) => name)).toEqual(
			earlier.characters.map(({ name }) => name),
		);
		expect(ctx.comicRequests).toEqual([]);
	},
);

When('I open its first panel to write in it', async ({ page, ctx }) => {
	const comic = await stored(page, ctx);
	await new KidsPanelPage(page).goto(`/comic/${comic.id}/panel/${comic.panels[0]!.id}`);
});

Then('I can write what happens, and nothing offers to draw', async ({ page, ctx }) => {
	const scene = 'Mira jumps in every puddle on the way to school this morning';
	await typeInto(page, new KidsPanelPage(page).scene, scene);
	await expect.poll(async () => (await stored(page, ctx)).panels[0]?.visualDescription).toBe(scene);
	await expectNoAi(page);
});
