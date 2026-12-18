// The cover on the stage: made, remade, restored, uploaded and removed like a panel image
// (docs/v2/ux-proposal.md, "Cover"; REQ-011, REQ-012, REQ-280-1, REQ-413, REQ-414, REQ-584-8).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Comic, ImageVariant } from '#lib/types/comic.ts';
import { activityCard, anyActivityCard } from '../../activityCard';
import { Given, Then, When, type Ctx } from '../../bdd';
import { ARTICLE, createComic } from '../../createdComic';
import { gotoHydrated } from '../../gotoHydrated';
import { activate, tabTo, typeInto } from '../../keyboard';
import { LibraryPage } from '../../library/pages/libraryPage';
import {
	filesOf,
	formatNamed,
	makeImage,
	openComic,
	stored,
	VARIANT_TABS,
} from '../../panelImages';
import { pngFile } from '../../pictures';
import { control, type Plan } from '../../requests';
import { loseStoredFile, storedFiles } from '../../storage';
import { expectAnnouncedOnce, expectFocusLeaves } from '../../steps/activity';
import { WorkspacePage } from '../pages/workspacePage';
import { addPanel } from './panels';

const coverOf = async (page: Page, ctx: Ctx) => (await stored(page, ctx)).cover;

/** A button on the stage, by its name. */
const stageButton = (page: Page, name: string) =>
	new WorkspacePage(page).stage.getByRole('button', { name, exact: true });

/** "Add Cover", or "Generate new cover" once there is one: it opens the drawer. */
const generateButton = (page: Page) =>
	new WorkspacePage(page).stage.getByRole('button', {
		name: new RegExp(`^(${m.addCover()}|${m.generateNewCover()})$`),
	});

/** Keeps the cover and the stored files as they are, for the steps that compare. */
async function remember(page: Page, ctx: Ctx) {
	ctx.before = await stored(page, ctx);
	ctx.filesBefore = await storedFiles(page);
}
const coverBefore = (ctx: Ctx) => (ctx.before as Comic | undefined)?.cover;

/** The comic's cover on the stage, opened from the storyboard when the page is elsewhere. */
async function openCover(page: Page, ctx: Ctx) {
	const workspace = await openComic(page, ctx);
	if (new URL(page.url()).pathname !== new URL(ctx.comicUrl!, page.url()).pathname) {
		await workspace.open(workspace.cover);
	}
	await expect(
		workspace.stage.getByRole('heading', { name: m.cover(), exact: true }),
	).toBeVisible();
	return workspace;
}

/** Deletes the whole cover from the stage, confirming in the dialog. */
async function deleteCover(page: Page, ctx: Ctx) {
	const workspace = await openCover(page, ctx);
	await activate(page, stageButton(page, m.deleteCover()));
	await expect(workspace.removeDialog).toBeVisible();
	await activate(
		page,
		workspace.removeDialog.getByRole('button', { name: m.deleteCover(), exact: true }),
	);
	await expect(workspace.removeDialog).toHaveCount(0);
	await expect.poll(() => coverOf(page, ctx)).toBeUndefined();
}

/** Removes one of the cover's variants from its tab, confirming in the dialog. */
async function removeCoverVariant(page: Page, ctx: Ctx, variant: ImageVariant) {
	const workspace = await openCover(page, ctx);
	await workspace.pickVariant(VARIANT_TABS[variant]());
	await workspace.removeShownVersion();
	await expect.poll(async () => (await coverOf(page, ctx))?.[variant]).toBeUndefined();
}

type CoverRequest = {
	readonly plan?: Plan;
	readonly instructions?: string;
	readonly useCurrentCover?: boolean;
};

/** Opens the drawer, fills it in and sends the cover request; it doesn't wait for the answer. */
async function startCover(page: Page, ctx: Ctx, request: CoverRequest = {}) {
	const workspace = await openCover(page, ctx);
	await remember(page, ctx);
	ctx.requests = await control(page, 'coverImage', request.plan ?? {});
	ctx.card = 'cover';
	await activate(page, generateButton(page));
	await expect(workspace.send).toBeVisible();
	if (request.instructions) {
		await typeInto(page, workspace.instructions, request.instructions);
	}
	if (request.useCurrentCover) {
		const toggle = workspace.stage.getByRole('switch', { name: m.useCurrentCover() });
		await activate(page, toggle);
		await expect(toggle).toBeChecked();
	}
	await activate(page, workspace.send);
	return workspace;
}

/** Makes a new cover and waits until it is stored and on the stage. */
async function makeCover(page: Page, ctx: Ctx, request: CoverRequest = {}) {
	const workspace = await startCover(page, ctx, request);
	await expect
		.poll(async () => filesOf(await coverOf(page, ctx)))
		.not.toEqual(filesOf(coverBefore(ctx)));
	await expect(anyActivityCard(page, 'cover')).toHaveCount(0);
	await expect(workspace.image).toBeVisible();
}

/** The last cover request's body. */
const lastCoverRequest = (ctx: Ctx) =>
	JSON.parse(ctx.requests!.bodies.at(-1)!) as {
		instructions: string;
		image?: string;
		includeImage?: boolean;
		comicInstructions?: string;
	};

/** The stage shows the cover's variants as `cover` holds them, on their tabs when it has tabs. */
async function expectCoverShows(page: Page, cover: Comic['cover']) {
	const workspace = new WorkspacePage(page);
	const tabbed = (await workspace.variantTabs.count()) > 0;
	for (const variant of ['portrait', 'landscape'] as const) {
		if (cover?.[variant]) {
			if (tabbed) {
				await workspace.pickVariant(VARIANT_TABS[variant]());
			}
			await expect(workspace.image).toHaveAttribute('width', String(cover[variant].width));
		}
	}
}

// REQ-011

Given('it is {string} and has no cover', async ({ page, ctx }, format: string) => {
	const workspace = await openComic(page, ctx);
	await workspace.setImageFormat(formatNamed(format));
	await deleteCover(page, ctx);
});

const COVER_MARKERS: Record<string, string> = {
	", and the AI's first answer has no image": 'mock-error:no-image-once',
	', and the landscape image fails': 'mock-error:no-landscape',
	', and no answer has an image': 'mock-error:no-image',
};

When(
	/^I ask for a new cover(, and the AI's first answer has no image|, and the landscape image fails|, and no answer has an image)?$/,
	async ({ page, ctx }, and: string | undefined) => {
		const instructions = and ? COVER_MARKERS[and] : '';
		if (instructions === 'mock-error:no-image') {
			await startCover(page, ctx, { instructions });
			await expect(activityCard(page, 'cover', 'failed')).toBeVisible({ timeout: 30_000 });
			return;
		}
		await makeCover(page, ctx, { instructions });
	},
);

Then('a portrait and a landscape cover show', async ({ page, ctx }) => {
	const cover = await coverOf(page, ctx);
	expect(cover?.portrait).toBeDefined();
	expect(cover?.landscape).toBeDefined();
	await expect(new WorkspacePage(page).variantTabs).toHaveCount(2);
	await expectCoverShows(page, cover);
});

Then("only a landscape cover shows, and my library's card shows it", async ({ page, ctx }) => {
	const cover = await coverOf(page, ctx);
	expect(cover?.portrait).toBeUndefined();
	expect(cover?.landscape).toBeDefined();
	const workspace = new WorkspacePage(page);
	await expect(workspace.variantTabs).toHaveCount(0);
	await expect(workspace.image).toHaveAttribute('width', String(cover?.landscape?.width));
	const library = new LibraryPage(page);
	await library.goto();
	const title = (await stored(page, ctx)).title;
	await expect(library.tile(title).locator('img')).toHaveAttribute(
		'width',
		String(cover?.landscape?.width),
	);
});

Then(
	'only the portrait cover shows, with the error that the landscape one failed',
	async ({ page, ctx }) => {
		const cover = await coverOf(page, ctx);
		expect(cover?.portrait).toBeDefined();
		expect(cover?.landscape).toBeUndefined();
		const workspace = new WorkspacePage(page);
		await expect(
			workspace.stage.getByRole('status').filter({ hasText: m.landscapeImageFailed() }),
		).toBeVisible();
		await expect(workspace.image).toBeVisible();
	},
);

Then(
	'a friendly error with details shows, and no cover or file is saved',
	async ({ page, ctx }) => {
		const failed = activityCard(page, 'cover', 'failed');
		await expect(failed.getByRole('button', { name: m.showDetails() })).toBeVisible();
		await expect(failed).not.toContainText('{');
		expect(await coverOf(page, ctx)).toBeUndefined();
		expect(await storedFiles(page)).toEqual(ctx.filesBefore);
	},
);

// REQ-012, REQ-225-6, REQ-413-7

When(/^I delete (?:its whole cover|the cover)$/, async ({ page, ctx }) => {
	await deleteCover(page, ctx);
});

Then('the comic page shows no cover and offers {string}', async ({ page, ctx }, name: string) => {
	expect(await coverOf(page, ctx)).toBeUndefined();
	const workspace = new WorkspacePage(page);
	await expect(workspace.stage.locator('img')).toHaveCount(0);
	await expect(workspace.stage.getByText(m.noCoverImage(), { exact: true })).toBeVisible();
	await expect(stageButton(page, name)).toBeVisible();
});

Then('focus is on the {string} button', async ({ page }, name: string) => {
	await expect(stageButton(page, name)).toBeFocused();
});

Then('it offers {string} and nothing to restore', async ({ page, ctx }, name: string) => {
	await expect(stageButton(page, name)).toBeVisible();
	await expect(stageButton(page, m.restorePrevious())).toHaveCount(0);
	expect((await stored(page, ctx)).previousCover).toBeUndefined();
});

// REQ-235-2, REQ-413-9, REQ-414

Given('I removed its cover', async ({ page, ctx }) => {
	await deleteCover(page, ctx);
});

// A new comic is portrait only (#636), so its cover gets a landscape version first.
Given('I removed its landscape cover', async ({ page, ctx }) => {
	const workspace = await openCover(page, ctx);
	await workspace.setImageFormat('both');
	await workspace.pickVariant(VARIANT_TABS.landscape());
	await activate(page, stageButton(page, m.createLandscapeCover()));
	await expect.poll(async () => (await coverOf(page, ctx))?.landscape).toBeDefined();
	await removeCoverVariant(page, ctx, 'landscape');
});

Then(
	"its tile shows the comic's title in a plain frame the shape of a cover, with no picture",
	async ({ page, ctx }) => {
		const title = (await stored(page, ctx)).title;
		const tile = new LibraryPage(page).tile(title);
		await expect(tile.locator('img')).toHaveCount(0);
		// The title in the frame, and again under it.
		const titles = tile.getByText(title, { exact: true });
		await expect(titles).toHaveCount(2);
		const frame = await titles.first().locator('..').boundingBox();
		expect(frame && frame.height > frame.width).toBe(true);
	},
);

// REQ-280-1

const variantActions = [
	'look at it',
	'create the landscape cover',
	'create the landscape cover and remove the portrait version',
	"create the landscape cover after the portrait cover's file is gone",
	"open it again after the portrait cover's file is gone",
] as const;

When(
	new RegExp(`^I open its cover and (${variantActions.join('|')})$`),
	async ({ page, ctx }, action: (typeof variantActions)[number]) => {
		await remember(page, ctx);
		const lost = action.endsWith("the portrait cover's file is gone");
		if (lost) {
			await loseStoredFile(page, coverBefore(ctx)!.portrait!.src);
			await gotoHydrated(page, ctx.comicUrl!);
		}
		const workspace = await openCover(page, ctx);
		if (!action.startsWith('create')) {
			return;
		}
		await workspace.pickVariant(VARIANT_TABS.landscape());
		ctx.requests = await control(page, 'coverImage');
		ctx.card = 'cover';
		await activate(page, stageButton(page, m.createLandscapeCover()));
		if (lost) {
			await expect(anyActivityCard(page, 'cover')).toHaveCount(0);
			return;
		}
		await expect.poll(async () => (await coverOf(page, ctx))?.landscape).toBeDefined();
		if (action.endsWith('remove the portrait version')) {
			await removeCoverVariant(page, ctx, 'portrait');
		}
	},
);

Then(
	/^the "(Portrait)" tab shows the portrait cover, and the "(Landscape)" tab offers only "([^"]*)"$/,
	async ({ page }, portrait: string, landscape: string, create: string) => {
		const workspace = new WorkspacePage(page);
		await workspace.pickVariant(portrait);
		await expect(workspace.image).toBeVisible();
		await workspace.pickVariant(landscape);
		await expect(workspace.stage.locator('img')).toHaveCount(0);
		await expect(stageButton(page, create)).toBeVisible();
		await expect(generateButton(page)).toHaveCount(0);
	},
);

Then(
	'both tabs show a cover, the portrait one is the same file as before, and no create button is left',
	async ({ page, ctx }) => {
		const cover = await coverOf(page, ctx);
		expect(cover?.portrait?.src).toBe(coverBefore(ctx)?.portrait?.src);
		expect(cover?.landscape).toBeDefined();
		await expectCoverShows(page, cover);
		await expect(stageButton(page, m.createLandscapeCover())).toHaveCount(0);
		await expect(stageButton(page, m.createPortraitCover())).toHaveCount(0);
	},
);

Then(
	'only the landscape cover is left, the portrait file is deleted, and "Delete Cover" applies',
	async ({ page, ctx }) => {
		const removed = coverBefore(ctx)?.portrait?.src ?? '';
		expect(removed).not.toBe('');
		const cover = await coverOf(page, ctx);
		expect(cover?.portrait).toBeUndefined();
		expect(cover?.landscape).toBeDefined();
		await expect.poll(() => storedFiles(page)).not.toContain(removed);
		const workspace = new WorkspacePage(page);
		await workspace.pickVariant(VARIANT_TABS.landscape());
		await expect(workspace.image).toBeVisible();
		await expect(stageButton(page, m.deleteCover())).toBeVisible();
	},
);

Then('no landscape cover is made, and the page shows no error', async ({ page, ctx }) => {
	expect((await coverOf(page, ctx))?.landscape).toBeUndefined();
	expect(ctx.requests?.bodies).toHaveLength(0);
	await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
});

Then('the cover opens without an error', async ({ page }) => {
	const workspace = new WorkspacePage(page);
	await expect(generateButton(page)).toBeVisible();
	await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
	await expect(
		workspace.stage.getByRole('heading', { name: m.cover(), exact: true }),
	).toBeVisible();
});

// REQ-372-3

/** Makes a panel image, inserts a panel and adds a cover, keeping what each request sent. */
async function generateAll(page: Page, ctx: Ctx) {
	const panelImages = await control(page, 'panelImage');
	const panels = await control(page, 'panel');
	await makeImage(page, ctx);
	await addPanel(page, ctx, m.addPanelAfter({ number: 1 }), '');
	await makeCover(page, ctx);
	return [panelImages.bodies, panels.bodies, ctx.requests!.bodies].map(
		(bodies) => JSON.parse(bodies.at(-1)!) as Record<string, unknown>,
	);
}

Given(
	/^I (?:make|made) a comic with the instructions "([^"]*)"$/,
	async ({ page, ctx }, text: string) => {
		ctx.comicUrl = await createComic(page, { source: ARTICLE, instructions: text });
		ctx.typed = text;
	},
);

When('I later make a panel image, insert a panel and add a cover', async ({ page, ctx }) => {
	ctx.apiCalls = (await generateAll(page, ctx)).map((body) => JSON.stringify(body));
});

Then(
	"each request carries the comic's instructions, after my global instructions",
	async ({ ctx }) => {
		for (const call of ctx.apiCalls!) {
			const body = JSON.parse(call) as Record<string, unknown>;
			// Each is its own field, which the server puts after the global ones (REQ-372-3).
			expect(body.comicInstructions).toBe(ctx.typed);
			expect(body.globalInstructions).not.toBe(ctx.typed);
		}
	},
);

Then('a comic without instructions sends the same requests as before', async ({ page, ctx }) => {
	ctx.comicUrl = await createComic(page);
	for (const body of await generateAll(page, ctx)) {
		expect(body).not.toHaveProperty('comicInstructions');
	}
});

// REQ-413

When(
	'I generate a new cover with the instructions {string}',
	async ({ page, ctx }, instructions: string) => {
		await makeCover(page, ctx, { instructions });
	},
);

Then('the comic page shows the new cover in place of the old one', async ({ page, ctx }) => {
	const cover = await coverOf(page, ctx);
	expect(filesOf(cover)).not.toEqual(filesOf(coverBefore(ctx)));
	await expectCoverShows(page, cover);
});

Then(
	'my instructions {string} were sent with the request',
	async ({ ctx }, instructions: string) => {
		expect(lastCoverRequest(ctx).instructions).toBe(instructions);
	},
);

When('I tick "Use current cover as reference" and generate a new cover', async ({ page, ctx }) => {
	await makeCover(page, ctx, { useCurrentCover: true });
});

Then('the current cover was sent with the request as a reference', async ({ ctx }) => {
	const sent = lastCoverRequest(ctx);
	expect(sent.includeImage).toBe(true);
	expect(sent.image).toMatch(/^data:image\//);
});

Given(/^I generated a new cover( twice)?$/, async ({ page, ctx }, twice: string | undefined) => {
	const original = await coverOf(page, ctx);
	await makeCover(page, ctx);
	ctx.covers = { original, firstMade: await coverOf(page, ctx) };
	if (twice) {
		await makeCover(page, ctx);
	}
});

When('I restore the previous cover', async ({ page, ctx }) => {
	await remember(page, ctx);
	const workspace = await openCover(page, ctx);
	await activate(page, workspace.restore);
	await expect
		.poll(async () => filesOf(await coverOf(page, ctx)))
		.not.toEqual(filesOf(coverBefore(ctx)));
});

Then(
	'the comic page shows the cover it had before, with all its variants',
	async ({ page, ctx }) => {
		const cover = await coverOf(page, ctx);
		expect(cover).toEqual(ctx.covers?.original);
		await expectCoverShows(page, cover);
	},
);

Then(
	'the comic page shows the cover from the first time I generated one',
	async ({ page, ctx }) => {
		const cover = await coverOf(page, ctx);
		expect(cover).toEqual(ctx.covers?.firstMade);
		await expectCoverShows(page, cover);
	},
);

Then(
	/^it (no longer offers|offers|doesn't offer) to restore a previous cover$|^it offers to restore the previous cover$/,
	async ({ page, ctx }, offers: string | undefined) => {
		const workspace = await openCover(page, ctx);
		// The stage's own button: the toast after a replacement has one of the same name.
		if (offers !== 'no longer offers' && offers !== "doesn't offer") {
			await expect(workspace.restore).toBeVisible();
		} else {
			await expect(stageButton(page, m.restorePrevious())).toHaveCount(0);
		}
	},
);

Then('it offers to generate a new cover', async ({ page, ctx }) => {
	await openCover(page, ctx);
	await expect(stageButton(page, m.generateNewCover())).toBeVisible();
});

Then('the {string} button has keyboard focus', async ({ page }, name: string) => {
	await expect(stageButton(page, name)).toBeFocused();
});

Then('it offers {string} and {string}', async ({ page }, first: string, second: string) => {
	const workspace = new WorkspacePage(page);
	await workspace.pickVariant(VARIANT_TABS.landscape());
	await expect(stageButton(page, first)).toBeVisible();
	await workspace.pickVariant(VARIANT_TABS.portrait());
	await expect(stageButton(page, second)).toBeVisible();
});

// REQ-414

When('I add a cover', async ({ page, ctx }) => {
	await startCover(page, ctx, { plan: { hold: true } });
	await expect(activityCard(page, 'cover', 'running')).toBeVisible();
});

When('I create the landscape cover', async ({ page, ctx }) => {
	const workspace = await openCover(page, ctx);
	await workspace.pickVariant(VARIANT_TABS.landscape());
	ctx.requests = await control(page, 'coverImage', { hold: true });
	ctx.card = 'cover';
	await activate(page, stageButton(page, m.createLandscapeCover()));
});

Then(
	/^an activity card on the cover says "([^"]*)", "([^"]*)", with a timer from "0:00" and a "Cancel generation" button$/,
	async ({ page }, what: string, variants: string) => {
		const running = activityCard(page, 'cover', 'running');
		await expect(running).toHaveAccessibleName(`${what}, ${variants}`);
		await expect(running).toContainText(/0:0\d so far/);
		await expect(running.getByRole('button', { name: m.cancelGeneration() })).toBeVisible();
	},
);

Then(
	'the activity card on the cover says {string} and {string}',
	async ({ page }, what: string, variant: string) => {
		await expect(activityCard(page, 'cover', 'running')).toHaveAccessibleName(
			`${what}, ${variant}`,
		);
	},
);

When(/^I add a cover and it (finishes|fails)$/, async ({ page, ctx }, end: string) => {
	if (end === 'finishes') {
		await makeCover(page, ctx);
		return;
	}
	await startCover(page, ctx, { plan: { failFirst: 1 } });
	await expect(activityCard(page, 'cover', 'failed')).toBeVisible();
});

Then('the card gives way to the cover, and focus is on the new cover', async ({ page }) => {
	const workspace = new WorkspacePage(page);
	await expect(anyActivityCard(page, 'cover')).toHaveCount(0);
	await expect(workspace.image).toBeVisible();
	await expect(workspace.imageFrame).toBeFocused();
});

Then(
	/^the card closes, focus is back on "([^"]*)" and the comic still has no cover$/,
	async ({ page, ctx }, name: string) => {
		await expect(anyActivityCard(page, 'cover')).toHaveCount(0);
		await expect(stageButton(page, name)).toBeFocused();
		expect(await coverOf(page, ctx)).toBeUndefined();
	},
);

When('I add a cover and cancel the generation', async ({ page, ctx }) => {
	await startCover(page, ctx, { plan: { hold: true } });
	const running = activityCard(page, 'cover', 'running');
	await activate(page, running.getByRole('button', { name: m.cancelGeneration() }));
});

Then(
	'the card closes, no error shows and the comic still has no cover, also after a reload',
	async ({ page, ctx }) => {
		await expect(anyActivityCard(page, 'cover')).toHaveCount(0);
		await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
		await expect.poll(() => ctx.requests?.aborted.length).toBe(1);
		expect(await coverOf(page, ctx)).toBeUndefined();
		await gotoHydrated(page, page.url());
		expect(await coverOf(page, ctx)).toBeUndefined();
		await expect(stageButton(page, m.addCover())).toBeVisible();
	},
);

When('I add a cover and go back to my library', async ({ page, ctx }) => {
	await startCover(page, ctx, { plan: { hold: true } });
	await expect(activityCard(page, 'cover', 'running')).toBeVisible();
	await tabTo(page, page.getByRole('banner').getByRole('link', { name: m.library(), exact: true }));
	await page.keyboard.press('Enter');
});

Then(
	"I'm not asked to confirm, and when I open the comic again it has no cover",
	async ({ page, ctx }) => {
		await expect(new LibraryPage(page).heading).toBeVisible();
		await expect(page.getByRole('dialog').or(page.getByRole('alertdialog'))).toHaveCount(0);
		await expect.poll(() => ctx.requests?.aborted.length).toBe(1);
		await openCover(page, ctx);
		expect(await coverOf(page, ctx)).toBeUndefined();
		await expect(stageButton(page, m.addCover())).toBeVisible();
	},
);

Then(
	/^focus is on "Cancel generation" in the card, Tab can leave the card, and a screen reader hears "([^"]*)" once$/,
	async ({ page, ctx }, text: string) => {
		await expectFocusLeaves(page, ctx);
		await expectAnnouncedOnce(page, text);
	},
);

// REQ-423-3

Then(
	'the cover request asks to keep the top-left corner free of faces, heads and key action, with only background there',
	async ({ page }) => {
		// The mock draws no cover for a request without that rule (testing.md, "AI is always mocked").
		await expect(new WorkspacePage(page).image).toBeVisible();
	},
);

// REQ-584-8

When(
	/^I upload a (\d+) by (\d+) PNG image as the cover$/,
	async ({ page, ctx }, width: string, height: string) => {
		const original = await coverOf(page, ctx);
		ctx.covers = { original };
		const workspace = await openCover(page, ctx);
		await workspace.chooseFile(
			workspace.upload,
			await pngFile(page, Number(width), Number(height)),
		);
		await expect.poll(async () => filesOf(await coverOf(page, ctx))).not.toEqual(filesOf(original));
	},
);

Then(
	"the comic page shows my image as the portrait cover, described by the comic's title",
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		expect(comic.cover?.portrait).toBeDefined();
		expect(comic.cover?.landscape).toBeUndefined();
		expect(comic.cover?.alt).toBe(comic.title);
		const workspace = new WorkspacePage(page);
		await expect(workspace.image).toHaveAttribute('alt', comic.title);
		await expect(workspace.imageFrame).toBeFocused();
	},
);
