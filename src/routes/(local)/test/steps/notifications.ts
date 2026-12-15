import { m } from '#lib/paraglide/messages.js';
import { expect, type Locator, type Page } from '@playwright/test';
import { addPanelThroughPopup } from '../../../../tests/e2e/addPanel';
import { submitWithInstructions } from '../../../../tests/e2e/aiFailures';
import { Given, Then, When } from '../../../../tests/e2e/bdd';
import { deleteCover } from '../../../../tests/e2e/cover';
import {
	createComic,
	createComicAtFirstPanel,
	generatePanelImage,
	storedComic,
} from '../../../../tests/e2e/createdComic';
import {
	cancelGenerationButton,
	generatingDialog,
	holdImageRequestsForever,
} from '../../../../tests/e2e/generatingOverlay';
import { gotoHydrated } from '../../../../tests/e2e/gotoHydrated';
import { holdRequest } from '../../../../tests/e2e/holdRequest';
import { MOCK_IMAGE_ALT } from '../../../../tests/e2e/imageFormat';
import { activate } from '../../../../tests/e2e/keyboard';
import {
	clickNotification,
	notificationState,
	notifyCopy,
	removeNotifications,
	setTabHidden,
	stubNotifications,
} from '../../../../tests/e2e/notifications';
import { CreatePage } from '../../comic/create/test/utils/createPage';

const CREATE_PANEL_REQUEST = /\?\/create-panel$/;
const COMIC_URL = /\/comic\/[0-9a-f-]{36}$/;

/** The comic, and its first panel, a step ran its AI action on. */
type Finished = { comicId: string; panelId?: string };
const finished = new WeakMap<Page, Finished>();

const addImageButton = (page: Page) => page.getByRole('button', { name: m.addImage() });
const addCoverButton = (page: Page) => page.getByRole('button', { name: m.addCover() });
const addPanelAfter1 = (page: Page) =>
	page.getByRole('button', { name: m.addPanelAfter({ number: 1 }), exact: true });
const notifySwitch = (scope: Locator) =>
	scope.getByRole('switch', { name: notifyCopy('notifyWhenDone') });
const blockedNote = (scope: Locator) => scope.getByText(notifyCopy('notificationsBlocked'));

const SURFACES: Record<string, (page: Page) => Locator> = {
	'the panel image dialog': (page) => generatingDialog(page),
	'the progress dialog': (page) => page.getByRole('dialog', { name: m.addingPanelTitle() }),
};

async function shownNotifications(page: Page) {
	await expect.poll(async () => (await notificationState(page)).shown.length).toBe(1);
	return (await notificationState(page)).shown;
}

Given(
	/^my browser (can show notifications and hasn't been asked yet|allows notifications|has blocked notifications|can't show notifications)$/,
	async ({ page }, browser: string) => {
		if (browser.startsWith("can't")) {
			await removeNotifications(page);
		} else if (browser.startsWith('allows')) {
			await stubNotifications(page, { permission: 'granted' });
		} else if (browser.startsWith('has blocked')) {
			await stubNotifications(page, { permission: 'denied' });
		} else {
			await stubNotifications(page, { permission: 'default', answer: 'granted' });
		}
	},
);

// REQ-92-1, REQ-92-4: an action held open, so its dialog so its dialog stays up.

When(
	/^I start (an image for panel 1|inserting a panel after panel 1) of a comic I made, and it is still running$/,
	async ({ page }, action: string) => {
		await createComicAtFirstPanel(page);
		if (action === 'an image for panel 1') {
			await holdImageRequestsForever(page);
			await activate(page, addImageButton(page));
			await expect(generatingDialog(page)).toBeVisible();
		} else {
			// Never released: the scenario ends while it runs.
			await holdRequest(page, CREATE_PANEL_REQUEST);
			await addPanelThroughPopup(page, addPanelAfter1(page));
			await expect(page.getByRole('progressbar')).toBeVisible();
		}
	},
);

Then(
	/^(the panel image dialog|the progress dialog) offers "([^"]*)", and nothing has asked for permission yet$/,
	async ({ page, ctx }, where: string, label: string) => {
		expect(label).toBe(notifyCopy('notifyWhenDone'));
		ctx.url = where;
		await expect(notifySwitch(SURFACES[where]?.(page) ?? page.locator('body'))).toBeVisible();
		expect((await notificationState(page)).requests).toBe(0);
	},
);

When('I turn it on', async ({ page, ctx }) => {
	await activate(page, notifySwitch(SURFACES[ctx.url ?? '']?.(page) ?? page.locator('body')));
});

Then(
	"the browser asks once, and the switch stays on and can't be turned off",
	async ({ page, ctx }) => {
		const toggle = notifySwitch(SURFACES[ctx.url ?? '']?.(page) ?? page.locator('body'));
		await expect.poll(async () => (await notificationState(page)).requests).toBe(1);
		// On and locked: only the browser can take the permission back.
		await expect(toggle).toBeChecked();
		await expect(toggle).toBeDisabled();
	},
);

Then(
	/^(the panel image dialog|the progress dialog) shows ("[^"]*" and no switch|neither a switch nor a note), and nothing has asked for permission$/,
	async ({ page }, where: string, shows: string) => {
		const scope = SURFACES[where]?.(page) ?? page.locator('body');
		await expect(notifySwitch(scope)).toHaveCount(0);
		if (shows.startsWith('neither')) {
			await expect(blockedNote(scope)).toHaveCount(0);
		} else {
			expect(shows.split('"')[1]).toBe(notifyCopy('notificationsBlocked'));
			await expect(blockedNote(scope)).toBeVisible();
			expect((await notificationState(page)).requests).toBe(0);
		}
	},
);

// REQ-92-2, REQ-92-3

/** Open panel 1 of a comic made through the UI, hide the tab (unless visible) and press `button`. */
async function onPanel1(page: Page, hidden = true) {
	const { comicId, panelId } = await createComicAtFirstPanel(page);
	finished.set(page, { comicId, panelId });
	await setTabHidden(page, hidden);
}

const ACTIONS: Record<string, (page: Page) => Promise<void>> = {
	'I make a comic in a hidden tab': async (page) => {
		const create = await new CreatePage(page).goto();
		await create.fillUrl('https://example.com/article');
		await setTabHidden(page, true);
		await create.submit();
		await expect(page).toHaveURL(COMIC_URL);
		finished.set(page, { comicId: page.url().split('/').at(-1) ?? '' });
	},
	'I add a cover to a comic I made, in a hidden tab': async (page) => {
		const comicId = await createComic(page);
		finished.set(page, { comicId });
		await deleteCover(page);
		await setTabHidden(page, true);
		await activate(page, addCoverButton(page));
	},
	'I add an image to panel 1 of a comic I made, in a hidden tab': async (page) => {
		await onPanel1(page);
		await activate(page, addImageButton(page));
	},
	'I insert a panel after panel 1 of a comic I made, in a hidden tab': async (page) => {
		await onPanel1(page);
		await addPanelThroughPopup(page, addPanelAfter1(page));
	},
	"I fix a character's crop in a comic I made, in a hidden tab": async (page) => {
		const comicId = await createComic(page);
		finished.set(page, { comicId });
		const { panels, characters } = await storedComic(page, comicId);
		const [panel] = panels;
		const [character] = characters;
		if (!panel || !character) {
			throw new Error('the made comic needs a panel and a character');
		}
		await generatePanelImage(page, comicId, panel.id);
		await gotoHydrated(page, `/comic/${comicId}`);
		const params = { name: character.name, number: 1, title: panel.editorialTitle };
		await activate(page, page.getByLabel(m.characterHeadAlt(params), { exact: true }));
		await setTabHidden(page, true);
		await activate(page, page.getByRole('button', { name: m.fixCharacterCrop(params) }));
	},
	'I add an image to panel 1 of a comic I made, in a hidden tab, and it fails': async (page) => {
		await onPanel1(page);
		await submitWithInstructions(page, addImageButton(page), 'mock-error:upstream');
	},
	'I add an image to panel 1 of a comic I made, in a visible tab': async (page) => {
		await onPanel1(page, false);
		await activate(page, addImageButton(page));
		await expect(page.getByRole('img', { name: MOCK_IMAGE_ALT }).first()).toBeVisible();
	},
	'I add an image to panel 1 of a comic I made, in a hidden tab, and cancel it': async (page) => {
		await onPanel1(page);
		await holdImageRequestsForever(page);
		await activate(page, addImageButton(page));
		await expect(generatingDialog(page)).toBeVisible();
		await activate(page, cancelGenerationButton(page));
		await expect(generatingDialog(page)).toBeHidden();
	},
};

When(
	/^(I (?:make a comic|add a cover to a comic I made,|add an image to panel 1 of a comic I made,|insert a panel after panel 1 of a comic I made,|fix a character's crop in a comic I made,) in a (?:hidden|visible) tab(?:, and it fails|, and cancel it)?)$/,
	async ({ page }, action: string) => {
		const run = ACTIONS[action];
		expect(run, `no action "${action}"`).toBeDefined();
		await run?.(page);
	},
);

Then(
	/^one notification "([^"]*)" shows, naming the comic(?: and "([^"]*)")?$/,
	async ({ page }, title: string, panel: string | undefined) => {
		const [notification] = await shownNotifications(page);
		expect(notification?.title).toBe(title);
		const { comicId } = finished.get(page) ?? { comicId: '' };
		expect(notification?.body).toContain((await storedComic(page, comicId)).title);
		if (panel) {
			expect(notification?.body).toContain(panel);
		}
	},
);

Then('no notification shows', async ({ page }) => {
	expect((await notificationState(page)).shown).toHaveLength(0);
});

When(
	/^I go on to (its comic page|my library) and then click the notification$/,
	async ({ page }, elsewhere: string) => {
		await shownNotifications(page);
		const { comicId } = finished.get(page) ?? { comicId: '' };
		const breadcrumb = page.getByRole('navigation', { name: m.breadcrumb() });
		if (elsewhere === 'its comic page') {
			const { title } = await storedComic(page, comicId);
			await activate(page, breadcrumb.getByRole('link', { name: title }));
			await expect(page).toHaveURL(new RegExp(`/comic/${comicId}$`));
		} else {
			await activate(page, breadcrumb.getByRole('link', { name: m.comics() }));
			await expect(page).not.toHaveURL(new RegExp(`/comic/${comicId}$`));
		}
		await clickNotification(page);
	},
);

Then(
	/^the tab is focused and (its panel 1's page|its comic page) opens$/,
	async ({ page }, destination: string) => {
		const { comicId, panelId } = finished.get(page) ?? { comicId: '' };
		const url =
			destination === 'its comic page' ? `/comic/${comicId}$` : `/comic/${comicId}/${panelId}$`;
		await expect(page).toHaveURL(new RegExp(url));
		expect((await notificationState(page)).focusCalls).toBeGreaterThan(0);
	},
);
