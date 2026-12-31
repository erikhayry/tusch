import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { createComicWithCover } from '../../coveredComic';
import { gotoHydrated } from '../../gotoHydrated';
import { activate } from '../../keyboard';
import { allowForImages, escapeRegExp, makeImage } from '../../panelImages';
import { storedComic } from '../../storage';
import { canvas, canvasPanel } from '../canvas';
import { WorkspacePage } from '../pages/workspacePage';

/** The comics a step can make, and what the composer is asked for to make each. */
const COMICS: Record<string, string | undefined> = {
	'a comic without panel images': undefined,
	'a one-panel comic': '1',
	'a complete comic': undefined,
};

Given(
	/^I made (a comic without panel images|a one-panel comic|a complete comic) from the article "([^"]*)"$/,
	async ({ page, ctx, $testInfo }, comic: string, url: string) => {
		const panels = COMICS[comic];
		ctx.comicUrl = await createComicWithCover(
			page,
			ctx,
			panels ? { source: url, panels } : { source: url },
		);
		if (comic === 'a complete comic') {
			// Complete: every panel has its image, made on the stage as a user makes them.
			const { panels: made } = await storedComic(page, ctx.comicUrl);
			allowForImages($testInfo, made.length);
			for (const number of made.keys()) {
				await makeImage(page, ctx, number + 1);
			}
		}
	},
);

When('I open its comic page', async ({ page, ctx }) => {
	await gotoHydrated(page, ctx.comicUrl!);
});

Then(
	"it shows the comic's title, its cover if it has one, and every panel in the storyboard with its image if it has one",
	async ({ page, ctx }) => {
		const comic = await storedComic(page, ctx.comicUrl!);
		const workspace = new WorkspacePage(page);
		await expect(workspace.title).toHaveText(comic.title);
		await expect(workspace.cover).toBeVisible();
		await expect(workspace.cover).toHaveAttribute('aria-current', 'page');
		await expect(workspace.cover.getByRole('img')).toHaveCount(0);
		// The stage shows the cover, or says there is none.
		if (comic.cover) {
			await expect(page.getByRole('img', { name: comic.cover.alt })).toBeVisible();
		} else {
			await expect(page.getByText(m.noCoverImage())).toBeVisible();
		}
		await expect(workspace.panels).toHaveCount(comic.panels.length);
		for (const [index, panel] of comic.panels.entries()) {
			const slot = workspace.panels.nth(index);
			// Named by its number, then its title (REQ-238-1).
			await expect(slot).toHaveAccessibleName(
				new RegExp(
					`^${m.panelNumber({ number: index + 1 })}\\s*${escapeRegExp(panel.editorialTitle)}$`,
				),
			);
			await expect(slot.locator('img')).toHaveCount(panel.image ? 1 : 0);
		}
	},
);

Then(
	'selecting a panel shows it on the stage, with its captions and dialogue in the inspector',
	async ({ page, ctx }) => {
		const comic = await storedComic(page, ctx.comicUrl!);
		const workspace = new WorkspacePage(page);
		const last = comic.panels.length - 1;
		const panel = comic.panels[last]!;
		await workspace.open(workspace.panels.nth(last));
		await expect(page).toHaveURL(new RegExp(`/panel/${panel.id}$`));
		await expect(workspace.panels.nth(last)).toHaveAttribute('aria-current', 'page');
		await expect(workspace.position(last + 1)).toBeVisible();
		if (panel.image) {
			await expect(workspace.image).toBeVisible();
		} else {
			await expect(page.getByText(m.noPanelImage())).toBeVisible();
		}
		for (const caption of panel.captions) {
			await expect(workspace.inspector.getByText(caption)).toBeVisible();
		}
		for (const line of panel.dialogue) {
			await expect(workspace.inspector.getByText(line.text)).toBeVisible();
		}
	},
);

Then(
	"the comic's title, at the top of the left panel, is the only level-1 heading, and no other heading repeats it",
	async ({ page, ctx }) => {
		const { title } = await storedComic(page, ctx.comicUrl!);
		// At the top of the left panel: beside the way back, in the window's top-left (#794).
		const box = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
		const library = (await page
			.getByRole('link', { name: m.library(), exact: true })
			.boundingBox())!;
		expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width / 3);
		expect(Math.abs(box.y - library.y)).toBeLessThan(library.height * 2);
		await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
		await expect(page.getByRole('heading', { name: title, exact: true })).toHaveCount(1);
	},
);

Then('the document title is the comic\'s title followed by " · Tusch"', async ({ page, ctx }) => {
	const { title } = await storedComic(page, ctx.comicUrl!);
	await expect(page).toHaveTitle(`${title} · ${m.tusch()}`);
});

Then(
	'its level-1 heading is "Untitled comic" and the document title "Untitled comic · Tusch"',
	async ({ page }) => {
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(m.untitledComic());
		await expect(page).toHaveTitle(`${m.untitledComic()} · ${m.tusch()}`);
	},
);

Then('the page has no empty heading', async ({ page }) => {
	const headings = page.getByRole('heading');
	expect(await headings.count()).toBeGreaterThan(0);
	for (const text of await headings.allTextContents()) {
		expect(text.trim()).not.toBe('');
	}
});

// the stage's Previous and Next.

const WHICH = { first: 0, second: 1 } as const;

When(
	/^I (?:open|select) its (first|second|last) panel on a (\d+) px wide screen$/,
	async ({ page, ctx }, which: string, width: string) => {
		await page.setViewportSize({ width: Number(width), height: 900 });
		const { panels } = await storedComic(page, ctx.comicUrl!);
		const index = which === 'last' ? panels.length - 1 : WHICH[which as keyof typeof WHICH];
		await gotoHydrated(page, `${ctx.comicUrl}/panel/${panels[index]!.id}`);
	},
);

/**
 * Follows Previous or Next by keyboard and waits for that panel to be selected; on a wide screen
 * the canvas brings it into view (#796).
 */
async function follow(page: Page, link: 'previous' | 'next', number: number) {
	await activate(page, new WorkspacePage(page)[link]);
	await expect(
		page.getByText(m.panelOfTotal({ number, total: await panelCount(page) })),
	).toBeVisible();
	const onCanvas = canvasPanel(page, number);
	if (await canvas(page).isVisible()) {
		await expect(onCanvas).toHaveAttribute('aria-current', 'true');
		await expect(onCanvas).toBeInViewport();
	}
}

/** How many panels the storyboard lists, once it has drawn them: `count()` doesn't wait. */
async function panelCount(page: Page) {
	const { panels } = new WorkspacePage(page);
	await expect(panels.first()).toBeVisible();
	return panels.count();
}

/** The end the stage can't move past shows its link, marked disabled, and goes nowhere. */
async function expectDisabled(page: Page, link: 'previous' | 'next') {
	const target = new WorkspacePage(page)[link];
	await expect(target).toHaveAttribute('aria-disabled', 'true');
	await expect(target).not.toHaveAttribute('href');
}

Then(
	'"Next" selects panel 3, then "Previous" selects panel 2 and then panel 1, and the canvas brings each into view',
	async ({ page }) => {
		await follow(page, 'next', 3);
		await follow(page, 'previous', 2);
		await follow(page, 'previous', 1);
	},
);

Then(
	/^"Previous" is shown and marked disabled, and "Next" works(?:, and the canvas brings each into view)?$/,
	async ({ page }) => {
		await expectDisabled(page, 'previous');
		await follow(page, 'next', 2);
	},
);

Then(
	/^"Next" is shown and marked disabled, and "Previous" works(?:, and the canvas brings each into view)?$/,
	async ({ page }) => {
		const total = await panelCount(page);
		await expectDisabled(page, 'next');
		await follow(page, 'previous', total - 1);
	},
);

When('I follow "Read" at the top of the right panel', async ({ page }) => {
	const workspace = new WorkspacePage(page);
	await activate(page, workspace.read);
});

Then("the comic's Reader opens", async ({ page, ctx }) => {
	await expect(page).toHaveURL(`${ctx.comicUrl}/read`);
	const { title } = await storedComic(page, ctx.comicUrl!);
	await expect(page).toHaveTitle(`${title} · ${m.tusch()}`);
});
