// The removal confirmation's size (REQ-914-1, REQ-914-2).
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When, type Ctx } from '../../bdd';
import { activate } from '../../keyboard';
import { LibraryPage } from '../../library/pages/libraryPage';
import { openPanel, stored } from '../../panelImages';

const HEIGHT = 900;

const buttonNames: Record<string, () => string> = {
	Cancel: m.cancel,
	'Delete panel': m.deletePanel,
	'Delete comic': m.deleteComicConfirm,
};

const dialogOf = (page: Page) => page.getByRole('alertdialog');

async function boxOf(locator: Locator) {
	const box = await locator.boundingBox();
	expect(box, 'expected a visible element').not.toBeNull();
	return box as NonNullable<typeof box>;
}

async function deletePanelOne(page: Page, ctx: Ctx, width: number) {
	await page.setViewportSize({ width, height: HEIGHT });
	const workspace = await openPanel(page, ctx, 1);
	await activate(
		page,
		workspace.inspector.getByRole('button', { name: m.deletePanel(), exact: true }),
	);
	await expect(dialogOf(page)).toBeVisible();
}

When(
	'I open the comic page at {int} px and press "Delete panel" for panel 1',
	async ({ page, ctx }, width: number) => {
		await deletePanelOne(page, ctx, width);
	},
);

When(
	'I open my library at 1280 px and choose "Delete" from its tile\'s menu',
	async ({ page, ctx }) => {
		await page.setViewportSize({ width: 1280, height: HEIGHT });
		const library = new LibraryPage(page);
		await library.goto();
		const { title } = await stored(page, ctx);
		await library.chooseDelete(library.tile(title));
	},
);

Then(
	'a dialog in the middle of the screen asks {string}, no wider than {int} px',
	async ({ page, ctx }, question: string, max: number) => {
		await expectSmallCentred(page, ctx, question, max);
	},
);

Then(
	"a dialog in the middle of the screen asks the comic's title, no wider than {int} px",
	async ({ page, ctx }, max: number) => {
		const { title } = await stored(page, ctx);
		await expectSmallCentred(page, ctx, m.deleteComicTitle({ title }), max);
	},
);

async function expectSmallCentred(page: Page, _ctx: Ctx, question: string, max: number) {
	const dialog = dialogOf(page);
	await expect(dialog).toHaveAccessibleName(question);
	const box = await boxOf(dialog);
	expect(box.width).toBeLessThanOrEqual(max);
	const view = page.viewportSize() as NonNullable<ReturnType<Page['viewportSize']>>;
	expect(Math.abs(box.x + box.width / 2 - view.width / 2)).toBeLessThanOrEqual(2);
	expect(Math.abs(box.y + box.height / 2 - view.height / 2)).toBeLessThanOrEqual(2);
}

// The dialog's rounded corners let what is behind it show through, so the picture would depend
// on the comic drawn there (#1102). Hide everything but the dialog and give the page one colour.
async function isolate(page: Page) {
	await page.addStyleTag({
		content: `html, body { background: #fff !important; }
			body * { visibility: hidden !important; }
			[role='alertdialog'], [role='alertdialog'] * { visibility: visible !important; }`,
	});
}

// One baseline per removal: the outline runs both, and each names its file by its confirm
// button (the last button in the dialog, after Cancel), not by the question, which carries the
// comic's title.
Then('the dialog looks as its baseline screenshot', async ({ page, $test }) => {
	$test.skip(
		process.env.PLAYWRIGHT_SCREENSHOTS !== '1',
		'Screenshots run in CI (Linux container); see pnpm screenshots:update',
	);
	const dialog = dialogOf(page);
	const confirm = (await dialog.getByRole('button').last().textContent()) ?? '';
	const slug = confirm
		.normalize('NFKD')
		.replace(/[^a-zA-Z0-9]+/g, '-')
		.replace(/^-|-$/g, '')
		.toLowerCase();
	await page.evaluate(() => document.fonts.ready);
	await isolate(page);
	await expect(dialog, slug).toHaveScreenshot(`removal-confirmation-${slug}.png`);
});

Then('its title is {int} px text', async ({ page }, size: number) => {
	const fontSize = await dialogOf(page).evaluate((dialog) => {
		const id = dialog.getAttribute('aria-labelledby') ?? '';
		const title = document.getElementById(id);
		return title ? getComputedStyle(title).fontSize : '';
	});
	expect(fontSize).toBe(`${size}px`);
});

Then(
	'{string} and {string} sit side by side at its bottom right',
	async ({ page }, first: string, second: string) => {
		const dialog = dialogOf(page);
		const cancel = await boxOf(dialog.getByRole('button', { name: buttonNames[first]() }));
		const confirm = await boxOf(
			dialog.getByRole('button', { name: buttonNames[second](), exact: true }),
		);
		const box = await boxOf(dialog);
		// Same row, Cancel first, and the pair hugging the bottom right corner.
		expect(Math.abs(cancel.y - confirm.y)).toBeLessThanOrEqual(2);
		expect(cancel.x + cancel.width).toBeLessThanOrEqual(confirm.x);
		expect(box.x + box.width - (confirm.x + confirm.width)).toBeLessThanOrEqual(40);
		expect(box.y + box.height - (confirm.y + confirm.height)).toBeLessThanOrEqual(40);
		expect(confirm.x - box.x).toBeGreaterThan(box.width / 3);
	},
);

Then(
	'the dialog keeps a margin on both sides, and "Cancel" and "Delete panel" are fully visible without scrolling sideways',
	async ({ page }) => {
		const dialog = dialogOf(page);
		const box = await boxOf(dialog);
		const width = page.viewportSize()?.width ?? 0;
		expect(box.x).toBeGreaterThan(0);
		expect(width - (box.x + box.width)).toBeGreaterThan(0);
		for (const name of [m.cancel(), m.deletePanel()]) {
			const button = await boxOf(dialog.getByRole('button', { name, exact: true }));
			expect(button.x).toBeGreaterThanOrEqual(0);
			expect(button.x + button.width).toBeLessThanOrEqual(width);
		}
		const { scrollWidth, clientWidth } = await page.evaluate(() => ({
			scrollWidth: document.documentElement.scrollWidth,
			clientWidth: document.documentElement.clientWidth,
		}));
		expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
	},
);
