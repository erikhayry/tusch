// Notifications when AI work is done (REQ-92). The browser's Notification API is replaced
// before the app loads (`page.addInitScript`, a test-only hook), so a scenario can count the
// permission prompts and the notifications shown.
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { activityCard } from '../../activityCard';
import { Given, Then, When } from '../../bdd';
import { ARTICLE, createComic, setUpAi, submitComic } from '../../createdComic';
import { activate, tabTo } from '../../keyboard';
import { control } from '../../requests';
import { WorkspacePage } from '../../workspace/pages/workspacePage';

type Recorded = { asked: number; shown: { title: string; body: string }[] };

/** A Notification API that starts with `permission` and grants it when asked. */
function fakeNotifications(page: Page, permission: NotificationPermission) {
	return page.addInitScript((initial) => {
		const recorded: Recorded = { asked: 0, shown: [] };
		Object.assign(window, { recorded });
		class FakeNotification {
			static permission: NotificationPermission = initial;
			static requestPermission() {
				recorded.asked++;
				FakeNotification.permission = 'granted';
				return Promise.resolve(FakeNotification.permission);
			}
			constructor(title: string, options?: NotificationOptions) {
				recorded.shown.push({ title, body: options?.body ?? '' });
			}
		}
		Object.assign(window, { Notification: FakeNotification });
	}, permission);
}

const recorded = (page: Page) =>
	page.evaluate(() => (window as unknown as { recorded: Recorded }).recorded);

const notifySwitch = (page: Page) =>
	activityCard(page, 'comic', 'running').getByRole('switch', { name: m.notifyWhenDone() });

Given("my browser can show notifications and hasn't been asked yet", async ({ page }) => {
	await fakeNotifications(page, 'default');
});

Given('my browser allows notifications', async ({ page }) => {
	await fakeNotifications(page, 'granted');
});

When('I start making a comic, and it is still running', async ({ page, ctx }) => {
	await setUpAi(page);
	ctx.requests = await control(page, 'comic', { hold: true });
	await submitComic(page, { source: ARTICLE });
	await expect(activityCard(page, 'comic', 'running')).toBeVisible();
});

Then(
	`the activity card offers "Notify me when it's done", and nothing has asked for permission yet`,
	async ({ page }) => {
		await expect(notifySwitch(page)).toHaveAttribute('aria-checked', 'false');
		expect((await recorded(page)).asked).toBe(0);
	},
);

When('I turn it on', async ({ page }) => {
	await tabTo(page, notifySwitch(page));
	await activate(page, notifySwitch(page), 'Space');
});

Then("the browser asks once, and the switch stays on and can't be turned off", async ({ page }) => {
	await expect(notifySwitch(page)).toHaveAttribute('aria-checked', 'true');
	await activate(page, notifySwitch(page), 'Space');
	await expect(notifySwitch(page)).toHaveAttribute('aria-checked', 'true');
	expect((await recorded(page)).asked).toBe(1);
});

When('I make a comic in a hidden tab', async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(document, 'hidden', { get: () => true });
		Object.defineProperty(document, 'visibilityState', { get: () => 'hidden' });
	});
	await createComic(page);
});

Then('one notification {string} shows, naming the comic', async ({ page }, title: string) => {
	const comicTitle = await new WorkspacePage(page).title.innerText();
	expect((await recorded(page)).shown).toEqual([{ title, body: comicTitle }]);
});
