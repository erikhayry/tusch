import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { submitWithInstructions } from '../../../tests/e2e/aiFailures';
import { deleteCover } from '../../../tests/e2e/cover';
import {
	createComic,
	createComicAtFirstPanel,
	generatePanelImage,
	storedComic,
} from '../../../tests/e2e/createdComic';
import {
	cancelGenerationButton,
	generatingDialog,
	holdImageRequestsForever,
} from '../../../tests/e2e/generatingOverlay';
import { gotoHydrated } from '../../../tests/e2e/gotoHydrated';
import { holdRequest } from '../../../tests/e2e/holdRequest';
import { MOCK_IMAGE_ALT } from '../../../tests/e2e/imageFormat';
import { activate } from '../../../tests/e2e/keyboard';
import {
	clickNotification,
	notificationState,
	notifyCopy,
	removeNotifications,
	setTabHidden,
	stubNotifications,
	type NotificationSetup,
	type NotifyKey,
} from '../../../tests/e2e/notifications';
import { CreatePage } from '../comic/create/test/utils/createPage';
import { addPanelThroughPopup } from '../../../tests/e2e/addPanel';

const CREATE_PANEL_REQUEST = /\?\/create-panel$/;
const GRANTED: NotificationSetup = { permission: 'granted' };
const UNDECIDED: NotificationSetup = { permission: 'default', answer: 'granted' };

const addImageButton = (page: Page) => page.getByRole('button', { name: m.addImage() });
const addCoverButton = (page: Page) => page.getByRole('button', { name: m.addCover() });
const notifyButton = (scope: Locator) =>
	scope.getByRole('switch', { name: notifyCopy('notifyWhenDone') });
const blockedNote = (scope: Locator) => scope.getByText(notifyCopy('notificationsBlocked'));

/** Poll until `count` notifications have been shown, then return them. */
async function shownNotifications(page: Page, count = 1) {
	await expect.poll(async () => (await notificationState(page)).shown.length).toBe(count);
	return (await notificationState(page)).shown;
}

/** A created comic's first panel with an inserted panel's request held open, so the global loader shows. */
async function startInsertPanel(page: Page) {
	await createComicAtFirstPanel(page);
	const release = await holdRequest(page, CREATE_PANEL_REQUEST);
	await addPanelThroughPopup(
		page,
		page.getByRole('button', { name: m.addPanelAfter({ number: 1 }), exact: true }),
	);
	await expect(page.getByRole('progressbar')).toBeVisible();
	return { scope: page.getByTestId('loader-test-id'), release };
}

/** A created comic's first panel with its image request held open, so the dialog shows. */
async function startPanelImage(page: Page) {
	await createComicAtFirstPanel(page);
	await holdImageRequestsForever(page);
	await activate(page, addImageButton(page));
	await expect(generatingDialog(page)).toBeVisible();
	return { scope: generatingDialog(page), release: () => {} };
}

const SURFACES = [
	{ name: 'the panel image dialog', start: startPanelImage },
	{ name: 'the global loader', start: startInsertPanel },
];

for (const surface of SURFACES) {
	test(
		`${surface.name} offers the switch and asks for permission only when it is turned on`,
		{ tag: ['@REQ-92-1'] },
		async ({ page }) => {
			await stubNotifications(page, UNDECIDED);

			const { scope, release } = await surface.start(page);

			await expect(notifyButton(scope)).toBeVisible();
			expect((await notificationState(page)).requests).toBe(0);

			await activate(page, notifyButton(scope));

			await expect.poll(async () => (await notificationState(page)).requests).toBe(1);
			// On and locked: only the browser can take the permission back.
			await expect(notifyButton(scope)).toBeChecked();
			await expect(notifyButton(scope)).toBeDisabled();
			release();
		},
	);

	test(
		`${surface.name} shows the note instead of the switch when permission is denied`,
		{ tag: ['@REQ-92-4'] },
		async ({ page }) => {
			await stubNotifications(page, { permission: 'denied' });

			const { scope, release } = await surface.start(page);

			await expect(blockedNote(scope)).toBeVisible();
			await expect(notifyButton(scope)).toHaveCount(0);
			expect((await notificationState(page)).requests).toBe(0);
			release();
		},
	);

	test(
		`${surface.name} shows neither switch nor note without Notification`,
		{ tag: ['@REQ-92-4'] },
		async ({ page }) => {
			await removeNotifications(page);

			const { scope, release } = await surface.start(page);

			await expect(notifyButton(scope)).toHaveCount(0);
			await expect(blockedNote(scope)).toHaveCount(0);
			release();
		},
	);
}

type Finished = { comicId: string; panelNumber?: number };

/** Runs an AI action on a comic the user made and returns once it has been started (tab hidden). */
type Action = {
	name: string;
	ready: NotifyKey;
	run: (page: Page) => Promise<Finished>;
};

async function startOnPanel(
	page: Page,
	button: (page: Page) => Locator,
	press: typeof activate = activate,
) {
	const { comicId } = await createComicAtFirstPanel(page);
	await setTabHidden(page, true);
	await press(page, button(page));
	return { comicId, panelNumber: 1 };
}

const ACTIONS: Action[] = [
	{
		name: 'create comic',
		ready: 'notifyComicReady',
		run: async (page) => {
			const createPage = await new CreatePage(page).goto();
			await createPage.fillUrl('https://example.com/article');
			await setTabHidden(page, true);
			await createPage.submit();
			await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}$/);
			return { comicId: page.url().split('/').at(-1) ?? '' };
		},
	},
	{
		name: 'generate cover',
		ready: 'notifyCoverReady',
		run: async (page) => {
			const comicId = await createComic(page);
			await deleteCover(page);
			await setTabHidden(page, true);
			await activate(page, addCoverButton(page));
			return { comicId };
		},
	},
	{
		name: 'generate panel image',
		ready: 'notifyPanelImageReady',
		run: (page) => startOnPanel(page, addImageButton),
	},
	{
		name: 'insert panel',
		ready: 'notifyPanelReady',
		run: (page) =>
			startOnPanel(
				page,
				(p) => p.getByRole('button', { name: m.addPanelAfter({ number: 1 }), exact: true }),
				addPanelThroughPopup,
			),
	},
	{
		name: 'fix crop',
		ready: 'notifyCropReady',
		run: async (page) => {
			const comicId = await createComic(page);
			const { panels, characters } = await storedComic(page, comicId);
			const panel = panels[0];
			const character = characters[0];
			if (!panel || !character) {
				throw new Error('created comic needs a panel and a character');
			}
			await generatePanelImage(page, comicId, panel.id);
			await gotoHydrated(page, `/comic/${comicId}`);
			const params = { name: character.name, number: 1, title: panel.editorialTitle };
			await activate(page, page.getByLabel(m.characterHeadAlt(params), { exact: true }));
			await setTabHidden(page, true);
			await activate(page, page.getByRole('button', { name: m.fixCharacterCrop(params) }));
			return { comicId };
		},
	},
];

for (const action of ACTIONS) {
	test(
		`${action.name} finishing in a hidden tab shows one ready notification with the comic title`,
		{ tag: ['@REQ-92-2'] },
		async ({ page }) => {
			await stubNotifications(page, GRANTED);

			const { comicId, panelNumber } = await action.run(page);

			const [notification] = await shownNotifications(page);
			expect(notification?.title).toBe(notifyCopy(action.ready));
			expect(notification?.body).toContain((await storedComic(page, comicId)).title);
			if (panelNumber !== undefined) {
				expect(notification?.body).toContain(notifyCopy('notifyPanelNumber', { n: panelNumber }));
			}
			expect((await notificationState(page)).shown).toHaveLength(1);
		},
	);
}

test(
	'a failed panel image in a hidden tab shows one failed notification with the panel',
	{ tag: ['@REQ-92-2'] },
	async ({ page }) => {
		await stubNotifications(page, GRANTED);
		const { comicId } = await createComicAtFirstPanel(page);
		await setTabHidden(page, true);

		await submitWithInstructions(page, addImageButton(page), 'mock-error:upstream');

		const [notification] = await shownNotifications(page);
		expect(notification?.title).toBe(notifyCopy('notifyPanelImageFailed'));
		expect(notification?.body).toContain((await storedComic(page, comicId)).title);
		expect(notification?.body).toContain(notifyCopy('notifyPanelNumber', { n: 1 }));
	},
);

test(
	'a generation finishing in a visible tab shows no notification',
	{ tag: ['@REQ-92-2'] },
	async ({ page }) => {
		await stubNotifications(page, GRANTED);
		await createComicAtFirstPanel(page);

		await activate(page, addImageButton(page));

		await expect(page.getByRole('img', { name: MOCK_IMAGE_ALT }).first()).toBeVisible();
		expect((await notificationState(page)).shown).toHaveLength(0);
	},
);

test(
	'a cancelled generation in a hidden tab shows no notification',
	{ tag: ['@REQ-92-2'] },
	async ({ page }) => {
		await stubNotifications(page, GRANTED);
		await createComicAtFirstPanel(page);
		await holdImageRequestsForever(page);
		await setTabHidden(page, true);
		await activate(page, addImageButton(page));
		await expect(generatingDialog(page)).toBeVisible();

		await activate(page, cancelGenerationButton(page));

		await expect(generatingDialog(page)).toBeHidden();
		expect((await notificationState(page)).shown).toHaveLength(0);
	},
);

const CLICK_CASES = [
	{
		name: 'a panel image notification opens that panel',
		/** Finish the action, then leave for a page the notification must bring the user back from. */
		run: async (page: Page) => {
			const { comicId, panelId } = await createComicAtFirstPanel(page);
			await setTabHidden(page, true);
			await activate(page, addImageButton(page));
			await shownNotifications(page);
			const { title } = await storedComic(page, comicId);
			await activate(
				page,
				page.getByRole('navigation', { name: m.breadcrumb() }).getByRole('link', { name: title }),
			);
			await expect(page).toHaveURL(new RegExp(`/comic/${comicId}$`));
			return new RegExp(`/comic/${comicId}/${panelId}$`);
		},
	},
	{
		name: 'a cover notification opens the comic',
		run: async (page: Page) => {
			const comicId = await createComic(page);
			await deleteCover(page);
			await setTabHidden(page, true);
			await activate(page, addCoverButton(page));
			await shownNotifications(page);
			await activate(
				page,
				page
					.getByRole('navigation', { name: m.breadcrumb() })
					.getByRole('link', { name: m.comics() }),
			);
			await expect(page).not.toHaveURL(new RegExp(`/comic/${comicId}$`));
			return new RegExp(`/comic/${comicId}$`);
		},
	},
];

for (const clickCase of CLICK_CASES) {
	test(`${clickCase.name} and focuses the tab`, { tag: ['@REQ-92-3'] }, async ({ page }) => {
		await stubNotifications(page, GRANTED);
		const destination = await clickCase.run(page);

		await clickNotification(page);

		await expect(page).toHaveURL(destination);
		expect((await notificationState(page)).focusCalls).toBeGreaterThan(0);
	});
}
