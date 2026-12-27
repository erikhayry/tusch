// Panel images on the stage and their activity card (REQ-015, REQ-016, REQ-185-1, REQ-238-1,
// REQ-301, REQ-323-6, REQ-412, REQ-423-1, REQ-447-1 to REQ-447-6, REQ-468-4).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Comic, ImageVariant } from '#lib/types/comic.ts';
import {
	activityCard,
	announcements,
	anyActivityCard,
	expectTimerSilent,
} from '../../activityCard';
import { Given, Then, When, type Ctx } from '../../bdd';
import { activate } from '../../keyboard';
import { LibraryPage } from '../../library/pages/libraryPage';
import {
	escapeRegExp,
	filesOf,
	formatNamed,
	makeImage,
	openComic,
	openPanel,
	panelFiles,
	startImage,
	stored,
} from '../../panelImages';
import { control } from '../../requests';
import { storedFiles } from '../../storage';
import { WorkspacePage } from '../pages/workspacePage';

/** The buttons that make one missing variant, by their words. */
const VARIANT_BUTTONS: Record<string, ImageVariant> = {
	[m.createPortraitImage()]: 'portrait',
	[m.createLandscapeImage()]: 'landscape',
};

const panel1 = async (page: Page, ctx: Ctx) => (await stored(page, ctx)).panels[0];

const descriptions = async (page: Page, ctx: Ctx) =>
	(await stored(page, ctx)).characters.map(({ id, description }) => ({ id, description }));

// Making images

Given('I generated an image for panel {int}', async ({ page, ctx }, number: number) => {
	await makeImage(page, ctx, number);
});

Given(/^panel 1 has (an image|no image)$/, async ({ page, ctx }, image: string) => {
	if (image === 'an image') {
		await makeImage(page, ctx);
	}
});

// The image is made in one format, then Comic details changes it, as a user does (REQ-103-1).
Given(
	/^panel 1 has (?:a "([^"]*)" image|no image) and the comic is now "([^"]*)"$/,
	async ({ page, ctx }, madeAs: string | null, now: string) => {
		const workspace = await openComic(page, ctx);
		if (madeAs) {
			await workspace.setImageFormat(formatNamed(madeAs));
			await makeImage(page, ctx);
		}
		await workspace.setImageFormat(formatNamed(now));
	},
);

When('I open panel {int}', async ({ page, ctx }, number: number) => {
	await openPanel(page, ctx, number);
});

When('I move to panel {int}', async ({ page, ctx }, number: number) => {
	await openPanel(page, ctx, number);
});

// REQ-015, REQ-016, REQ-185-1, REQ-423-1

When(
	/^I open panel 1 and add its image(?: with the instructions "([^"]*)")?(, and the AI's first answer has no image)?$/,
	async ({ page, ctx }, instructions: string | undefined, noImage: string | undefined) => {
		await makeImage(page, ctx, 1, noImage ? 'mock-error:no-image-once' : (instructions ?? ''));
	},
);

When('I add an image to its first panel', async ({ page, ctx }) => {
	await makeImage(page, ctx);
});

Then(
	"panel 1 shows its image, and its characters' crops are saved, also after a reload",
	async ({ page, ctx }) => {
		const workspace = new WorkspacePage(page);
		const check = async () => {
			await expect(workspace.image).toBeVisible();
			// Visible comes before decoded: wait until the picture has loaded.
			await expect
				.poll(() => workspace.image.evaluate((img: HTMLImageElement) => img.naturalWidth))
				.toBeGreaterThan(0);
			const panel = await panel1(page, ctx);
			expect(panel?.imageCropIds?.length ?? 0).toBeGreaterThan(0);
			const files = await storedFiles(page);
			for (const src of filesOf(panel?.image)) {
				expect(files).toContain(src);
			}
		};
		await check();
		await page.reload();
		await check();
	},
);

When('I replace the image of panel 1', async ({ page, ctx }) => {
	ctx.filesBefore = await panelFiles(page, ctx);
	await makeImage(page, ctx);
});

Then('panel 1 shows a new image file in place of the old one', async ({ page, ctx }) => {
	const files = await panelFiles(page, ctx);
	expect(files.length).toBeGreaterThan(0);
	for (const src of files) {
		expect(ctx.filesBefore).not.toContain(src);
	}
	await expect(new WorkspacePage(page).image).toBeVisible();
});

When(
	'the AI answers my first request for a panel image without an image',
	async ({ page, ctx }) => {
		await makeImage(page, ctx, 1, 'mock-error:no-image-once');
	},
);

Then('the second try succeeds and I see the image, with no error', async ({ page }) => {
	await expect(new WorkspacePage(page).image).toBeVisible();
	await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
});

Then('when both answers have no image, I see {string}', async ({ page, ctx }, text: string) => {
	await startImage(page, ctx, {}, 1, 'mock-error:no-image');
	await expect(activityCard(page, 'panel', 'failed')).toContainText(text);
});

Then(
	'the image request asks to keep the top-left quarter and the bottom band free of faces, heads and key action, with only background there',
	async ({ page }) => {
		// The mock draws no image for a request without that rule (testing.md, "AI is always mocked").
		await expect(new WorkspacePage(page).image).toBeVisible();
	},
);

// REQ-238-1

When('I open panel 1 and look at the panel list', async ({ page, ctx }) => {
	const workspace = await openPanel(page, ctx, 1);
	await expect(workspace.storyboard).toBeVisible();
});

/** Panel `number`'s card in the storyboard, named by its number and then its title. */
const slot = (page: Page, number: number, title: string) =>
	new WorkspacePage(page).storyboard.getByRole('link', {
		name: new RegExp(`^${escapeRegExp(m.panelNumber({ number }))}\\s*${escapeRegExp(title)}$`),
	});

Then(
	`panel 1's card is one link, named "Panel 1" and its title, showing its image with an empty alt text`,
	async ({ page, ctx }) => {
		const card = slot(page, 1, (await panel1(page, ctx))?.editorialTitle ?? '');
		await expect(card).toHaveCount(1);
		await expect(card.locator('img')).toHaveAttribute('alt', '');
	},
);

Then(
	'every other card is one link, named "Panel <number>" and its title, showing an empty 2:3 placeholder that screen readers skip, as big as that image',
	async ({ page, ctx }) => {
		const { panels } = await stored(page, ctx);
		expect(panels.length).toBeGreaterThan(1);
		const image = await slot(page, 1, panels[0]?.editorialTitle ?? '')
			.locator('img')
			.boundingBox();
		for (const [index, panel] of panels.entries()) {
			if (index === 0) {
				continue;
			}
			const card = slot(page, index + 1, panel.editorialTitle);
			await expect(card).toHaveCount(1);
			await expect(card.locator('img')).toHaveCount(0);
			const placeholder = card.locator('[aria-hidden="true"]');
			await expect(placeholder).toHaveCount(1);
			const box = await placeholder.boundingBox();
			expect(Math.abs((box?.width ?? 0) - (image?.width ?? 0))).toBeLessThanOrEqual(1);
			expect(Math.abs((box?.height ?? 0) - (image?.height ?? 0))).toBeLessThanOrEqual(1);
			expect(Math.abs((box?.width ?? 0) / (box?.height ?? 1) - 2 / 3)).toBeLessThan(0.02);
		}
	},
);

// REQ-412

When(
	/^I (?:make|made) the first panel's image with the instruction "([^"]*)"$/,
	async ({ page, ctx }, instruction: string) => {
		ctx.typed = instruction;
		await makeImage(page, ctx, 1, instruction);
	},
);

When("I make the second panel's image", async ({ page, ctx }) => {
	ctx.requests = await control(page, 'panelImage');
	await makeImage(page, ctx, 2);
});

When("I reload the page and make the second panel's image", async ({ page, ctx }) => {
	await page.reload();
	ctx.requests = await control(page, 'panelImage');
	await makeImage(page, ctx, 2);
});

Then("the AI gets that character's description with red hair and a green coat", ({ ctx }) => {
	const body = JSON.parse(ctx.requests?.bodies.at(-1) ?? '{}') as {
		characters?: { description?: Comic['characters'][number]['description'] }[];
	};
	const changed = (body.characters ?? []).filter(
		({ description }) =>
			description?.facialFeatures.hairStyleAndColor === ctx.typed &&
			description?.defaultOutfit.top === ctx.typed,
	);
	expect(changed).toHaveLength(1);
});

When("I make the first panel's image without an instruction", async ({ page, ctx }) => {
	ctx.before = await descriptions(page, ctx);
	await makeImage(page, ctx);
});

When(
	"making the first panel's image with the instruction {string} fails",
	async ({ page, ctx }, instruction: string) => {
		ctx.before = await descriptions(page, ctx);
		await startImage(page, ctx, { failFirst: Number.MAX_SAFE_INTEGER }, 1, instruction);
		await expect(activityCard(page, 'panel', 'failed')).toBeVisible();
	},
);

Then("every character's description is the same as before", async ({ page, ctx }) => {
	await page.reload();
	expect(await descriptions(page, ctx)).toEqual(ctx.before);
});

// REQ-323-6

Then(
	'every visible button and link outside the site header is at least 24 px tall',
	async ({ page }) => {
		const short = await page.evaluate(() =>
			[...document.querySelectorAll('a, button')]
				.filter((el) => !el.closest('header') && el.checkVisibility())
				.filter((el) => el.getBoundingClientRect().height < 24)
				.map((el) => el.textContent?.trim() || el.getAttribute('aria-label') || el.tagName),
		);
		expect(short).toEqual([]);
	},
);

// REQ-301, REQ-468-4

/** Opens panel 1 and starts its image, or a missing version, from the Redraw box; the AI holds it. */
export async function pressWhileWorking(page: Page, ctx: Ctx, button: string) {
	{
		const variant = VARIANT_BUTTONS[button];
		if (variant === undefined) {
			const workspace = await openPanel(page, ctx, 1);
			await expect(workspace.generate).toHaveText(button);
			await startImage(page, ctx, { hold: true });
		} else {
			// The Redraw box offers it, from the Portrait tab: a Landscape tab with no image has
			// Draw instead, which opens no such box (#1057).
			const workspace = await openPanel(page, ctx, 1);
			ctx.requests = await control(page, 'panelImage', { hold: true });
			ctx.card = 'panel';
			await workspace.startVariant(variant);
		}
		await expect(activityCard(page, 'panel', 'running')).toBeVisible();
		// The AI has the request: the status bar doesn't take focus as it shows (#804), so a step
		// that cancels at once could otherwise stop it before it was sent.
		await expect.poll(() => ctx.requests?.bodies.length ?? 0).toBeGreaterThan(0);
		// The storyboard marks the panel a moment after the card shows. A later step that tabs
		// through the storyboard could otherwise race that redraw (#728).
		await expect(new WorkspacePage(page).panels.first()).toContainText(m.drawingNow());
	}
}

When(
	/^I open panel 1 and press "([^"]*)" while the AI (?:is still working|holds its answer)$/,
	async ({ page, ctx }, button: string) => {
		await pressWhileWorking(page, ctx, button);
	},
);

Given("panel 1's image is being made", async ({ page, ctx }) => {
	await startImage(page, ctx, { hold: true });
	await expect(activityCard(page, 'panel', 'running')).toBeVisible();
});

When('the AI answers', ({ ctx }) => {
	ctx.requests?.finish();
});

Then(
	'an activity card on the stage names panel 1, its title and the {string} being made',
	async ({ page, ctx }, variants: string) => {
		const title = (await panel1(page, ctx))?.editorialTitle ?? '';
		const name = m.drawingPanelImage({ number: 1, title, variants });
		const { stage } = new WorkspacePage(page);
		await expect(stage.getByRole('region', { name, exact: true })).toBeVisible();
	},
);

Then(
	/^it has a timer counting up from 0:00, the note "([^"]*)" and a "Cancel generation" button, and no other loader shows$/,
	async ({ page }, note: string) => {
		const running = activityCard(page, 'panel', 'running');
		await expect(running).toContainText(/0:0\d so far/);
		const first = await running.getByText(/\d+:\d\d so far/).innerText();
		await expect(running.getByText(/\d+:\d\d so far/)).not.toHaveText(first, { timeout: 5000 });
		await expect(running.getByText(note, { exact: true })).toBeVisible();
		await expect(running.getByRole('button', { name: m.cancelGeneration() })).toBeVisible();
		await expect(page.getByRole('progressbar')).toHaveCount(0);
		await expect(page.getByText(/\d+:\d\d so far/)).toHaveCount(1);
	},
);

Then(
	'the card gives way to the new image with no error, and focus is on the new image',
	async ({ page }) => {
		const workspace = new WorkspacePage(page);
		await expect(anyActivityCard(page, 'panel')).toHaveCount(0);
		await expect(workspace.image).toBeVisible();
		await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
		await expect(workspace.imageFrame).toBeFocused();
	},
);

Then('the card closes and the browser aborted the request', async ({ page, ctx }) => {
	await expect(anyActivityCard(page, 'panel')).toHaveCount(0);
	await expect.poll(() => ctx.requests?.aborted.length).toBe(1);
});

Then(
	'panel 1 is as it was, with no error and nothing to restore, also after a reload',
	async ({ page, ctx }) => {
		await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
		// Nothing to restore: the image it could restore before is still the one it can.
		expect(await panel1(page, ctx)).toEqual(ctx.panelBefore);
		await page.reload();
		await expect(page.locator('html[data-hydrated]')).toHaveCount(1);
		expect(await panel1(page, ctx)).toEqual(ctx.panelBefore);
	},
);

Then(
	'the request is still running, and the storyboard marks panel 1 as being drawn',
	async ({ page, ctx }) => {
		await expect(new WorkspacePage(page).panels.first()).toContainText(m.drawingNow());
		expect(ctx.requests?.aborted).toHaveLength(0);
	},
);

Then(
	'my library opens with no prompt, and the browser aborted the request',
	async ({ page, ctx }) => {
		await expect(new LibraryPage(page).heading).toBeVisible();
		await expect(page.getByRole('dialog').or(page.getByRole('alertdialog'))).toHaveCount(0);
		await expect.poll(() => ctx.requests?.aborted.length).toBe(1);
	},
);

Then(
	/^"([^"]*)" is in a live region once, and the timer ticks outside any live region$/,
	async ({ page }, text: string) => {
		await expect(announcements(page, text)).toHaveCount(1);
		await expectTimerSilent(page);
	},
);

Then(`its "Draw" button is disabled, says why, and shows the default cursor`, async ({ page }) => {
	const { generate } = new WorkspacePage(page);
	await expect(generate).toHaveText(m.draw());
	await expect(generate).toBeDisabled();
	await expect(generate).toHaveAccessibleDescription(`${m.imageBusy()} ${m.usesAi()}`);
	await expect(generate).toHaveCSS('cursor', 'default');
});

// REQ-447-1 to REQ-447-6

When(
	/^I generate a new image for panel 1 and (it fails|it fails the first time|the AI returns no image)$/,
	async ({ page, ctx }, outcome: string) => {
		const firstOnly = outcome === 'it fails the first time';
		// A new image replaces one, so panel 1 has one first.
		await makeImage(page, ctx);
		if (outcome === 'the AI returns no image') {
			await startImage(page, ctx, {}, 1, 'mock-error:no-image');
		} else {
			const plan = firstOnly
				? { failFirst: 1, hold: true }
				: { failFirst: Number.MAX_SAFE_INTEGER };
			await startImage(page, ctx, plan);
		}
		await expect(activityCard(page, 'panel', 'failed')).toBeVisible();
	},
);

Then(
	'the card closes, focus is on "Redraw" and the panel keeps its image',
	async ({ page, ctx }) => {
		const workspace = new WorkspacePage(page);
		await expect(anyActivityCard(page, 'panel')).toHaveCount(0);
		await expect(workspace.generate).toHaveText(m.redraw());
		await expect(workspace.generate).toBeFocused();
		await expect(workspace.image).toBeVisible();
		expect(await panel1(page, ctx)).toEqual(ctx.panelBefore);
	},
);

Then(
	/^focus is on "Try again" in the activity card, and a screen reader hears "([^"]*)" and the error once$/,
	async ({ page }, title: string) => {
		const failed = activityCard(page, 'panel', 'failed');
		await expect(failed.getByRole('button', { name: m.tryAgain(), exact: true })).toBeFocused();
		const alert = failed.getByRole('alert');
		await expect(alert).toHaveCount(1);
		await expect(alert).toContainText(title);
		await expect(alert).toContainText(m.failedConnection());
	},
);

Then(
	/^the activity card shows "([^"]*)" and a collapsed "Show details" with the technical message$/,
	async ({ page }, text: string) => {
		const failed = activityCard(page, 'panel', 'failed');
		await expect(failed).toContainText(text);
		const details = failed.getByRole('button', { name: m.showDetails() });
		await expect(details).toHaveAttribute('aria-expanded', 'false');
		await activate(page, details);
		await expect(details).toHaveAttribute('aria-expanded', 'true');
		await expect(failed.locator('pre')).not.toBeEmpty();
	},
);
