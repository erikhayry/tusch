// Notifications when AI work is done (REQ-92). The browser's Notification API is replaced
// before the app loads (`page.addInitScript`, a test-only hook), so a scenario can count the
// permission prompts and the notifications shown.
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { activityCard } from '../../activityCard';
import { Given, Then, When } from '../../bdd';
import type { Ctx } from '../../bdd';
import { ARTICLE, createComic, setUpAi, submitComic } from '../../createdComic';
import { activate, tabTo } from '../../keyboard';
import { openCover } from '../../covers';
import { makeImage, startImage } from '../../panelImages';
import { control } from '../../requests';
import { positionOf, WorkspacePage } from '../../workspace/pages/workspacePage';

type Recorded = { asked: number; shown: { title: string; body: string }[]; focused: number };

/**
 * A Notification API that starts with `permission` and grants it when asked; `denied` never
 * grants, and `missing` takes the API away. It keeps the notifications shown, so a step can
 * click one, and counts the times the tab was focused.
 */
export function fakeNotifications(page: Page, permission: NotificationPermission | 'missing') {
	return page.addInitScript((initial) => {
		const recorded: Recorded = { asked: 0, shown: [], focused: 0 };
		const instances: { onclick: (() => void) | null }[] = [];
		Object.assign(window, { recorded, notifications: instances });
		window.focus = () => {
			recorded.focused++;
		};
		if (initial === 'missing') {
			Reflect.deleteProperty(window, 'Notification');
			return;
		}
		const start: NotificationPermission = initial;
		class FakeNotification {
			static permission: NotificationPermission = start;
			onclick: (() => void) | null = null;
			static requestPermission() {
				recorded.asked++;
				if (FakeNotification.permission === 'default') {
					FakeNotification.permission = 'granted';
				}
				return Promise.resolve(FakeNotification.permission);
			}
			constructor(title: string, options?: NotificationOptions) {
				recorded.shown.push({ title, body: options?.body ?? '' });
				instances.push(this);
			}
		}
		Object.assign(window, { Notification: FakeNotification });
	}, permission);
}

/** Makes the tab look hidden from now on, as when the user switched to another tab. */
const hideTab = (page: Page) =>
	page.evaluate(() => {
		Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
		Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
	});

const recorded = (page: Page) =>
	page.evaluate(() => (window as unknown as { recorded: Recorded }).recorded);

const notifySwitch = (page: Page, ctx: Ctx) =>
	activityCard(page, ctx.card ?? 'comic', 'running').getByRole('switch', {
		name: m.notifyWhenDone(),
	});

Given("my browser can show notifications and hasn't been asked yet", async ({ page }) => {
	await fakeNotifications(page, 'default');
});

Given('my browser allows notifications', async ({ page }) => {
	await fakeNotifications(page, 'granted');
});

Given('my browser has blocked notifications', async ({ page }) => {
	await fakeNotifications(page, 'denied');
});

Given("my browser can't show notifications", async ({ page }) => {
	await fakeNotifications(page, 'missing');
});

When(
	/^I start (making a comic|an image for panel 1 of a comic I made), and it is still running$/,
	async ({ page, ctx }, what: string) => {
		if (what === 'making a comic') {
			await setUpAi(page);
			ctx.requests = await control(page, 'comic', { hold: true });
			ctx.card = 'comic';
			await submitComic(page, { source: ARTICLE });
		} else {
			ctx.comicUrl = await createComic(page);
			await startImage(page, ctx, { hold: true });
		}
		await expect(activityCard(page, ctx.card ?? 'comic', 'running')).toBeVisible();
	},
);

Then(
	`the activity card offers "Notify me when it's done", and nothing has asked for permission yet`,
	async ({ page, ctx }) => {
		await expect(notifySwitch(page, ctx)).toHaveAttribute('aria-checked', 'false');
		expect((await recorded(page)).asked).toBe(0);
	},
);

When('I turn it on', async ({ page, ctx }) => {
	await tabTo(page, notifySwitch(page, ctx));
	await activate(page, notifySwitch(page, ctx), 'Space');
});

Then(
	"the browser asks once, and the switch stays on and can't be turned off",
	async ({ page, ctx }) => {
		await expect(notifySwitch(page, ctx)).toHaveAttribute('aria-checked', 'true');
		await activate(page, notifySwitch(page, ctx), 'Space');
		await expect(notifySwitch(page, ctx)).toHaveAttribute('aria-checked', 'true');
		expect((await recorded(page)).asked).toBe(1);
	},
);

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

When(
	/^I add an image to panel 1 of a comic I made, in a (hidden|visible) tab(, and it fails|, and cancel it)?$/,
	async ({ page, ctx }, tab: string, then: string | undefined) => {
		ctx.comicUrl = await createComic(page);
		if (tab === 'hidden') {
			await hideTab(page);
		}
		if (then === ', and it fails') {
			await startImage(page, ctx, { failFirst: Number.MAX_SAFE_INTEGER });
			await expect(activityCard(page, 'panel', 'failed')).toBeVisible();
		} else if (then === ', and cancel it') {
			await startImage(page, ctx, { hold: true });
			await activate(
				page,
				activityCard(page, 'panel', 'running').getByRole('button', { name: m.cancelGeneration() }),
			);
			await expect.poll(() => ctx.requests?.aborted.length).toBe(1);
		} else {
			await makeImage(page, ctx);
		}
	},
);

Then(
	/^one notification "([^"]*)" shows, naming the comic and "([^"]*)"$/,
	async ({ page }, title: string, panel: string) => {
		const comicTitle = await new WorkspacePage(page).title.innerText();
		await expect
			.poll(async () => (await recorded(page)).shown)
			.toEqual([{ title, body: m.notifyPanelBody({ title: comicTitle, panel }) }]);
	},
);

Then('no notification shows', async ({ page }) => {
	expect((await recorded(page)).shown).toEqual([]);
});

When(
	/^I redraw the cover of a comic I made, in a hidden tab(, and it fails)?$/,
	async ({ page, ctx }, fails: string | undefined) => {
		ctx.comicUrl = await createComic(page);
		const workspace = await openCover(page, ctx);
		ctx.requests = await control(
			page,
			'coverImage',
			fails ? { failFirst: Number.MAX_SAFE_INTEGER } : {},
		);
		ctx.card = 'cover';
		await workspace.openBox();
		await hideTab(page);
		await activate(page, workspace.send);
		await expect(activityCard(page, 'cover', fails ? 'failed' : 'running')).toBeVisible({
			timeout: 30_000,
		});
		if (!fails) {
			await expect(activityCard(page, 'cover', 'running')).toHaveCount(0);
		}
	},
);

When('I go on to its comic page and then click the notification', async ({ page }) => {
	const workspace = new WorkspacePage(page);
	await workspace.open(workspace.cover);
	await expect(page).toHaveURL(/\/comic\/[^/]+$/);
	await page.evaluate(() => {
		const [shown] = (window as unknown as { notifications: { onclick: (() => void) | null }[] })
			.notifications;
		shown?.onclick?.();
	});
});

Then("the tab is focused and its panel 1's page opens", async ({ page }) => {
	await expect(page).toHaveURL(/\/panel\//);
	await expect(page.getByRole('main').getByText(positionOf(1))).toBeVisible();
	expect((await recorded(page)).focused).toBe(1);
});

Then(
	/^the activity card shows ("Notifications are blocked in your browser" and no switch|neither a switch nor a note), and nothing has asked for permission$/,
	async ({ page, ctx }, shows: string) => {
		const running = activityCard(page, 'panel', 'running');
		await expect(running.getByRole('switch')).toHaveCount(0);
		const note = running.getByText(m.notificationsBlocked(), { exact: true });
		await expect(note).toHaveCount(shows.startsWith('"') ? 1 : 0);
		expect((await recorded(page)).asked).toBe(0);
		expect(ctx.requests?.aborted).toHaveLength(0);
	},
);
