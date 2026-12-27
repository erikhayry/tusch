// Dialogs in Safari's engine (REQ-1065-1 to REQ-1065-4): each is made ready in the scenario's own
// browser, then opened and measured in WebKit on what that browser stored.
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When, type Ctx } from '../../bdd';
import { chooseDelete as chooseDeleteStyle, saveStyle } from '../../composer/steps/savedStyles';
import { boxButton, removeCoverVariant } from '../../covers';
import { createComic } from '../../createdComic';
import { gotoHydrated } from '../../gotoHydrated';
import { activate } from '../../keyboard';
import { LibraryPage } from '../../library/pages/libraryPage';
import { deletePageButton } from '../../pageLayouts';
import { makeImage, openComic, stored } from '../../panelImages';
import { addCharacterButton } from '../../writtenComic';
import { button, first, inspector, thumb } from '../../workspace/crops';
import { WorkspacePage } from '../../workspace/pages/workspacePage';
import { showCharacter } from '../../workspace/steps/cast';

type Safari = (screen: { width: number; height: number }) => Promise<Page>;

/** Over a thousand characters: more lines of title than a 320 by 568 px screen holds. */
const LONG_TITLE = 'The very long night at sea '.repeat(40).trim();

/** Safari at `screen` with the app at `address`, kept in `ctx` for the steps that measure. */
async function visit(safari: Safari, ctx: Ctx, screen: Parameters<Safari>[0], address: string) {
	const page = await safari(screen);
	await gotoHydrated(page, address);
	ctx.safari = page;
	return page;
}

const shownIn = (ctx: Ctx) => {
	if (!ctx.safari) {
		throw new Error('The scenario opened nothing in Safari');
	}
	return ctx.safari;
};

/** The dialog the scenario opened: a confirmation, or the other dialog on top of the page. */
const dialogOf = (ctx: Ctx) => {
	const page = shownIn(ctx);
	return page
		.getByRole('alertdialog')
		.or(page.getByRole('dialog', { name: new RegExp(`^(${m.addCharacter()}|${m.editLook()})`) }));
};

When(
	'I open my library in Safari at {int} by {int} px and choose "Delete" from its tile\'s menu',
	async ({ page, ctx, safari }, width: number, height: number) => {
		const { title } = await stored(page, ctx);
		const shown = await visit(safari, ctx, { width, height }, '/');
		const library = new LibraryPage(shown);
		await library.chooseDelete(library.tile(title));
	},
);

Given(
	"I made a comic and gave it a title too long to fit on a phone's screen",
	async ({ page, ctx }) => {
		ctx.comicUrl = await createComic(page);
		await new WorkspacePage(page).rename(LONG_TITLE);
		await expect.poll(async () => (await stored(page, ctx)).title).toBe(LONG_TITLE);
	},
);

// The other dialogs

When(
	'I open the {string} dialog in Safari at {int} by {int} px',
	async ({ page, ctx, safari }, name: string, width: number, height: number) => {
		const [character] = (await stored(page, ctx)).characters;
		const shown = await visit(safari, ctx, { width, height }, ctx.comicUrl!);
		if (name === m.addCharacter()) {
			await activate(shown, await addCharacterButton(shown));
		} else {
			const card = await showCharacter(shown, character!.name);
			await activate(
				shown,
				card.getByRole('button', { name: m.editLookOf({ name: character!.name }), exact: true }),
			);
		}
		await expect(shown.getByRole('dialog', { name: new RegExp(`^${name}`) })).toBeVisible();
	},
);

// Every other confirmation box

type Removal = {
	/** What the comic needs before there is something to remove, made as a user does. */
	readonly prepare: (page: Page, ctx: Ctx) => Promise<unknown>;
	/** Asks for the removal in Safari, which leaves the confirmation open. */
	readonly ask: (shown: Page, ctx: Ctx) => Promise<unknown>;
};

const panelAddress = async (page: Page, ctx: Ctx) =>
	`${ctx.comicUrl}/panel/${(await stored(page, ctx)).panels[0]!.id}`;

/** Makes the comic "Portrait and landscape" (Pages), which has pages and two image versions. */
async function toPages(page: Page, ctx: Ctx) {
	const workspace = await openComic(page, ctx);
	await workspace.setImageFormat('both');
}

/** Removes the whole image from the open Redraw box. */
const askRemoveImage = async (shown: Page) =>
	activate(shown, await boxButton(shown, m.removeImage()));

const REMOVALS: Record<string, Removal> = {
	'a panel': {
		prepare: async () => {},
		ask: async (shown, ctx) => {
			await gotoHydrated(shown, await panelAddress(shown, ctx));
			const { inspector: panel } = new WorkspacePage(shown);
			await activate(shown, panel.getByRole('button', { name: m.deletePanel(), exact: true }));
		},
	},
	'an empty page': {
		prepare: async (page, ctx) => {
			await toPages(page, ctx);
			await activate(page, page.getByRole('button', { name: m.addPage(), exact: true }));
			// Stored pages appear with the first change to them, the added one last.
			await expect.poll(async () => (await stored(page, ctx)).pages).toBeDefined();
		},
		ask: async (shown, ctx) => {
			// The added page is the last one.
			const number = (await stored(shown, ctx)).pages!.length;
			await gotoHydrated(shown, `${ctx.comicUrl}/page/${number}`);
			await activate(shown, deletePageButton(shown, number));
		},
	},
	"a panel's image": {
		prepare: (page, ctx) => makeImage(page, ctx),
		ask: async (shown, ctx) => {
			await gotoHydrated(shown, await panelAddress(shown, ctx));
			await askRemoveImage(shown);
		},
	},
	"the cover's image": {
		// With both versions the box removes one at a time, as "the cover's image" is one.
		prepare: async (page, ctx) => {
			const { cover } = await stored(page, ctx);
			expect(cover).toBeDefined();
			if (cover?.portrait && cover.landscape) {
				await removeCoverVariant(page, ctx, 'landscape');
			}
		},
		ask: async (shown) => {
			// On a narrow screen the cover's controls are in the Cover and settings sheet.
			const workspace = new WorkspacePage(shown);
			await workspace.openDetails();
			await activate(
				shown,
				workspace.details.getByRole('button', { name: m.redraw(), exact: true }),
			);
			await activate(shown, workspace.box.getByRole('button', { name: m.removeImage() }));
		},
	},
	"one version of a panel's image": {
		prepare: async (page, ctx) => {
			await toPages(page, ctx);
			await makeImage(page, ctx);
			const image = (await stored(page, ctx)).panels[0]?.image;
			expect(image?.portrait && image.landscape).toBeTruthy();
		},
		ask: async (shown, ctx) => {
			await gotoHydrated(shown, await panelAddress(shown, ctx));
			await activate(shown, await boxButton(shown, m.removeThisVersion()));
		},
	},
	"a character's crop that isn't them": {
		prepare: (page, ctx) => makeImage(page, ctx),
		ask: async (shown, ctx) => {
			const { name } = first(await stored(shown, ctx));
			const card = await showCharacter(shown, name);
			await activate(shown, thumb(card, name, 1));
			await activate(shown, button(inspector(shown, name, 1), m.notThisCharacter()));
		},
	},
	'a saved style': {
		prepare: (page, ctx) => saveStyle(page, ctx, 'Soft watercolour washes'),
		ask: chooseDeleteStyle,
	},
};

const removalOf = (what: string) => {
	const removal = REMOVALS[what];
	if (!removal) {
		throw new Error(`Nothing removes "${what}"`);
	}
	return removal;
};

Given(
	/^I made a comic from the article "([^"]*)" that has (.+)$/,
	async ({ page, ctx }, source: string, what: string) => {
		ctx.comicUrl = await createComic(page, { source });
		await removalOf(what).prepare(page, ctx);
	},
);

When(
	/^I ask to remove (.+) in Safari at (\d+) by (\d+) px$/,
	async ({ ctx, safari }, what: string, width: string, height: string) => {
		const screen = { width: Number(width), height: Number(height) };
		const shown = await visit(safari, ctx, screen, ctx.comicUrl!);
		await removalOf(what).ask(shown, ctx);
		await expect(shown.getByRole('alertdialog')).toBeVisible();
	},
);

// Measuring

/** Waits for any opening animation, then gives the dialog. */
async function settled(ctx: Ctx) {
	const dialog = dialogOf(ctx);
	await expect(dialog).toBeVisible();
	await dialog.evaluate((el) =>
		Promise.all(el.getAnimations({ subtree: true }).map((animation) => animation.finished)),
	);
	return dialog;
}

/**
 * The height the dialog's parts need: each at its own height, not stretched to its row, with the
 * gaps, padding and border around them.
 */
const heights = (dialog: Locator) =>
	dialog.evaluate((el: HTMLElement) => {
		const parts = [...el.children].filter((child): child is HTMLElement => {
			const { display, position } = getComputedStyle(child);
			return display !== 'none' && position !== 'absolute' && position !== 'fixed';
		});
		const style = getComputedStyle(el);
		const px = (value: string) => Number.parseFloat(value) || 0;
		let content =
			px(style.paddingTop) +
			px(style.paddingBottom) +
			px(style.borderTopWidth) +
			px(style.borderBottomWidth) +
			px(style.rowGap) * (parts.length - 1);
		for (const part of parts) {
			const before = part.style.alignSelf;
			part.style.alignSelf = 'start';
			const own = getComputedStyle(part);
			content += part.offsetHeight + px(own.marginTop) + px(own.marginBottom);
			part.style.alignSelf = before;
		}
		return { dialog: el.offsetHeight, content };
	});

Then(
	'the dialog is no taller than its title, its text and its buttons with their spacing',
	async ({ ctx }) => {
		const measured = await heights(await settled(ctx));
		// Rounding: each part's height is a whole number of pixels.
		expect(measured.dialog).toBeLessThanOrEqual(measured.content + 3);
	},
);

/** A button's height, and that of the same button on the page, outside any dialog's layout. */
const besideElsewhere = (button: Locator) =>
	button.evaluate((el: HTMLElement) => {
		const copy = el.cloneNode(true) as HTMLElement;
		copy.style.position = 'absolute';
		document.body.append(copy);
		const elsewhere = copy.offsetHeight;
		copy.remove();
		return { here: el.offsetHeight, elsewhere };
	});

async function expectUsualHeight(button: Locator) {
	const { here, elsewhere } = await besideElsewhere(button);
	expect(Math.abs(here - elsewhere), `${here} px, elsewhere ${elsewhere} px`).toBeLessThanOrEqual(
		1,
	);
}

Then(
	'{string} and {string} are as tall as a button elsewhere',
	async ({ ctx }, cancel: string, confirm: string) => {
		const dialog = await settled(ctx);
		for (const name of [cancel, confirm]) {
			await expectUsualHeight(dialog.getByRole('button', { name, exact: true }));
		}
	},
);

Then('its buttons are as tall as a button elsewhere', async ({ ctx }) => {
	const buttons = (await settled(ctx)).getByRole('button');
	await expect(buttons.first()).toBeVisible();
	for (const button of await buttons.all()) {
		await expectUsualHeight(button);
	}
});

const boxOf = async (locator: Locator) => {
	const box = await locator.boundingBox();
	expect(box, 'expected a visible element').not.toBeNull();
	return box!;
};

Then('the dialog is in the middle of the screen, across and down', async ({ ctx }) => {
	const box = await boxOf(await settled(ctx));
	const view = shownIn(ctx).viewportSize()!;
	expect(Math.abs(box.x + box.width / 2 - view.width / 2)).toBeLessThanOrEqual(2);
	expect(Math.abs(box.y + box.height / 2 - view.height / 2)).toBeLessThanOrEqual(2);
});

// REQ-1065-2

Then('the dialog keeps a margin above and below', async ({ ctx }) => {
	const box = await boxOf(await settled(ctx));
	const { height } = shownIn(ctx).viewportSize()!;
	expect(box.y).toBeGreaterThanOrEqual(8);
	expect(height - (box.y + box.height)).toBeGreaterThanOrEqual(8);
});

Then(
	'I can scroll inside it from the start of the title to {string}',
	async ({ ctx }, confirm: string) => {
		const page = shownIn(ctx);
		const dialog = await settled(ctx);
		const box = await boxOf(dialog);
		const wheel = (by: number) => page.mouse.wheel(0, by);
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
		const within = async (part: Locator) => {
			const inner = await boxOf(part);
			return inner.y >= box.y - 1 && inner.y <= box.y + box.height - 1;
		};
		await wheel(-10_000);
		// The top of the title, its start, is inside the dialog, and the button below it is not.
		const title = dialog.getByRole('heading');
		const button = dialog.getByRole('button', { name: confirm, exact: true });
		await expect.poll(() => within(title)).toBe(true);
		await expect(button).not.toBeInViewport({ ratio: 1 });
		await wheel(10_000);
		await expect(button).toBeInViewport({ ratio: 1 });
		await expect.poll(() => within(button)).toBe(true);
	},
);
