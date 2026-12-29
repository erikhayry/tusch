import { expect, type Locator, type Page } from '@playwright/test';
import type { Locale } from '#lib/features/settings/contracts/language.ts';
import { m } from '#lib/paraglide/messages.js';
import { type ComicMode, type ImageFormat, type ImageVariant, modeOf } from '#lib/types/comic.ts';
import { activate, tabTo, typeInto } from '../../keyboard';
import { showPages } from '../tabs';
import { gotoHydrated } from '../../gotoHydrated';
import { storeComics, storedComics } from '../../storage';
import type { FilePayload } from '../../pictures';

/**
 * The image formats by the names scenarios give them. Cover and settings and the composer offer
 * only the two modes (#898); "Landscape only" is a comic stored that way.
 */
export const FORMAT_NAMES: Readonly<Record<string, ImageFormat>> = {
	'Portrait and landscape': 'both',
	Pages: 'both',
	'Portrait only': 'portrait',
	Panels: 'portrait',
	'Landscape only': 'landscape',
};

/** The modes by the names Cover and settings gives them. */
const MODE_LABELS: Record<ComicMode, () => string> = {
	portrait: m.comicModePanels,
	both: m.comicModePages,
};

/** What is not in the Redraw box, which is drawn inside the stage, in the top layer. */
export const outsideBox = (page: Page) =>
	page.locator('xpath=//*[not(ancestor-or-self::*[@role="dialog"])]');

/** A name written for photo number 0, as a pattern for any number. */
const pattern = (zero: string) => zero.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('0', '\\d+');
const numbered = (zero: string) => new RegExp(`^${pattern(zero)}$`);

const CREATE_VARIANT: Record<ImageVariant, () => string> = {
	portrait: m.createPortraitImage,
	landscape: m.createLandscapeImage,
};

type Message = (inputs: object, options: { locale: Locale }) => string;

/** A comic's workspace, found by its regions' names in the language it is shown in. */
/** 48em, where the workspace shows its side panels (docs/rules/styling.md, "Layout"). */
const WIDE_FROM = 768;

export class WorkspacePage {
	readonly title: Locator;
	readonly storyboard: Locator;
	/** The storyboard's panel slots, in reading order. */
	readonly panels: Locator;
	readonly cover: Locator;
	/** The storyboard's cast strip. */
	readonly stage: Locator;
	readonly inspector: Locator;
	readonly titleField: Locator;
	readonly read: Locator;
	readonly previous: Locator;
	readonly next: Locator;
	/** "Redraw", or "Draw" on a panel without an image; it opens the Redraw box (#802). */
	readonly generate: Locator;
	/** The Redraw box: "Redraw panel 2", "Draw panel 2", or the cover's (#802). */
	readonly box: Locator;
	readonly instructions: Locator;
	readonly useCurrentImage: Locator;
	/** The box's own Redraw or Draw, which sends the request. */
	readonly send: Locator;
	/** Draw or Redraw in "Before I draw panel 2", which approves what the AI will draw (#980). */
	readonly approve: Locator;
	/** The image on the stage, and the frame that takes focus when a new one comes. */
	readonly image: Locator;
	readonly imageFrame: Locator;
	/** The variant tabs, when the format asks for both (REQ-103-4). */
	readonly variantTabs: Locator;
	/** "Create portrait image" and "Create landscape image" (REQ-279-1). */
	readonly createVariant: Locator;
	readonly removeVersion: Locator;
	/** The dialog that asks before a version goes, and its confirm button. */
	readonly removeDialog: Locator;
	/** The Pages list's "Cover and settings": a link to the cover from 48em, a phone's sheet's button. */
	readonly detailsButton: Locator;
	/** Upload on the stage, and "Attach a photo" with its preview in the box (REQ-584, REQ-354). */
	readonly upload: Locator;
	readonly attachPhoto: Locator;
	/** Every attached photo's preview and Remove button, and the first of each. */
	readonly photoPreviews: Locator;
	readonly photoPreview: Locator;
	readonly removePhotos: Locator;
	readonly removePhoto: Locator;
	/** The line that says no more photos fit (REQ-551). */
	readonly photoLimit: Locator;
	/** What a refused upload or photo says. */
	readonly chooseImage: Locator;
	/** Remove image, and Restore previous on the stage, not in its toast (REQ-017, REQ-048). */
	readonly removeImage: Locator;
	readonly restore: Locator;
	/** The toast that offers Restore previous after a replacement. */
	readonly toasts: Locator;

	constructor(
		readonly page: Page,
		readonly locale: Locale = 'en',
	) {
		const t = (message: Message, inputs: object = {}) => message(inputs, { locale });
		this.title = page.getByRole('heading', { level: 1 });
		this.storyboard = page.getByRole('navigation', { name: t(m.storyboard) });
		const panelName = m.panelNumber({ number: 0 }, { locale }).replace('0', '\\d+');
		// A panel's slot is named by its number, then its title (REQ-238-1).
		this.panels = this.storyboard.getByRole('link', { name: new RegExp(`^${panelName}\\b`) });
		this.cover = this.storyboard.getByRole('link', { name: t(m.coverAndSettings), exact: true });
		// What is selected, with its image's controls: the stage on a phone, and beside the
		// canvas (a group, not a region), the right panel (#796).
		this.stage = page.getByRole('main').getByRole('region').first();
		this.inspector = page.getByRole('region', { name: t(m.inspector) });
		this.titleField = page.getByLabel(t(m.titleLabel), { exact: true });
		this.read = page.getByRole('main').getByRole('link', { name: t(m.read), exact: true });
		this.previous = page.getByRole('link', { name: t(m.previousPanel), exact: true });
		this.next = page.getByRole('link', { name: t(m.nextPanel), exact: true });
		// The box's own Draw or Redraw shares the name; only the one that opens it has a state.
		const opens = new RegExp(`^(${t(m.redraw)}|${t(m.draw)})$`);
		this.generate = this.stage
			.getByRole('button', { name: opens, expanded: false })
			.or(this.stage.getByRole('button', { name: opens, expanded: true }));
		// The box is drawn in the top layer, out of the stage (#802).
		this.box = page.getByRole('dialog', {
			name: new RegExp(
				`^(${pattern(m.redrawPanel({ number: 0 }, { locale }))}|${pattern(m.drawPanel({ number: 0 }, { locale }))}|${t(m.redrawCover)}|${t(m.drawCover)})$`,
			),
		});
		// "Anything to add?" while there is no image to change (#983).
		this.instructions = this.box
			.getByLabel(t(m.whatShouldChange), { exact: true })
			.or(this.box.getByLabel(t(m.anythingToAdd), { exact: true }));
		this.useCurrentImage = this.box.getByRole('switch', { name: t(m.redrawCurrent) });
		// "Next" while the AI asks before it draws (#880).
		this.send = this.box.getByRole('button', {
			name: new RegExp(`^(${t(m.redraw)}|${t(m.draw)}|${t(m.next)})$`),
		});
		this.approve = page
			.getByRole('dialog', {
				name: new RegExp(`^${pattern(m.beforeIDrawPanel({ number: 0 }, { locale }))}$`),
			})
			.getByRole('button', { name: opens });
		this.image = this.stage.locator('img').first();
		this.imageFrame = this.stage.locator('[tabindex="-1"]').filter({ has: page.locator('img') });
		this.variantTabs = this.stage
			.getByRole('tablist', { name: t(m.imageVersions) })
			.getByRole('tab');
		// The image's versions, removing and Restore previous are in the Redraw box (#803).
		this.createVariant = this.box.getByRole('button', {
			name: new RegExp(`^(${t(m.createPortraitImage)}|${t(m.createLandscapeImage)})$`),
		});
		this.removeVersion = this.box.getByRole('button', {
			name: t(m.removeThisVersion),
			exact: true,
		});
		this.removeDialog = page.getByRole('alertdialog');
		const main = page.getByRole('main');
		const name = { name: t(m.coverAndSettings), exact: true };
		this.detailsButton = main.getByRole('button', name).or(main.getByRole('link', name));
		this.upload = this.stage
			.getByRole('button', { name: t(m.uploadImage), exact: true })
			.and(outsideBox(page));
		this.attachPhoto = this.box.getByRole('button', { name: t(m.attachPhoto), exact: true });
		// Each photo is numbered: "Attached photo 2", "Remove photo 2" (REQ-551).
		this.photoPreviews = this.box.getByRole('img', {
			name: numbered(m.attachedPhoto({ n: 0 }, { locale })),
		});
		this.photoPreview = this.photoPreviews.first();
		this.removePhotos = this.box.getByRole('button', {
			name: numbered(m.removePhoto({ n: 0 }, { locale })),
		});
		this.removePhoto = this.removePhotos.first();
		this.photoLimit = this.box.getByText(t(m.photoLimit), { exact: true });
		this.chooseImage = page.getByRole('alert').filter({ hasText: t(m.chooseImageFile) });
		this.removeImage = this.box.getByRole('button', { name: t(m.removeImage), exact: true });
		this.toasts = page.getByRole('region', { name: t(m.notifications), exact: true });
		// The box's own, not the toast's of the same name.
		this.restore = this.box.getByRole('button', { name: t(m.restorePrevious), exact: true });
	}

	/** The Remove button of photo `n`, whose name carries its number (REQ-551). */
	removePhotoNumber(n: number) {
		return this.box.getByRole('button', {
			name: m.removePhoto({ n }, { locale: this.locale }),
			exact: true,
		});
	}

	/** Activates `trigger` and gives the file chooser it opens `file` (testing.md: file inputs). */
	async chooseFile(trigger: Locator, file: FilePayload | FilePayload[]) {
		const chooser = this.page.waitForEvent('filechooser');
		await activate(this.page, trigger);
		await (await chooser).setFiles(file);
	}

	/** A variant tab on the stage, by its name. */
	variantTab(name: string) {
		return this.stage.getByRole('tab', { name, exact: true });
	}

	/**
	 * Cover and settings (#806): a phone's sheet, or from 48em the right panel while it shows them,
	 * with the cover selected.
	 */
	get details() {
		const name = m.coverAndSettings({}, { locale: this.locale });
		return this.page
			.getByRole('dialog', { name })
			.or(this.inspector.filter({ has: this.page.getByRole('heading', { name, exact: true }) }));
	}

	get formatGroup() {
		return this.details.getByRole('radiogroup', {
			name: m.comicMode({}, { locale: this.locale }),
		});
	}

	/** The radio for an image format's mode in Cover and settings: "Landscape only" is Pages. */
	formatRadio(format: ImageFormat) {
		return this.formatGroup.getByRole('radio', {
			name: MODE_LABELS[modeOf(format)](),
			exact: true,
		});
	}

	/** Opens Cover and settings, unless an earlier step left it open. */
	async openDetails() {
		const phone = (this.page.viewportSize()?.width ?? 0) < WIDE_FROM;
		// The workspace loads lazily: wait for the settings, or the way to them, before looking.
		// On a phone that way is in the Pages list, which opens from the bottom bar (#810).
		if (phone && !(await this.details.isVisible())) {
			await showPages(this.page);
		}
		await expect(this.details.or(this.detailsButton).first()).toBeVisible();
		// The first paint may come before the width is known, with a phone's sheet button: from
		// 48em, wait for the zoom buttons, which only the wide layout draws, before choosing.
		if (!phone) {
			await expect(
				this.page.getByRole('button', { name: m.zoomIn({}, { locale: this.locale }) }),
			).toBeVisible();
		}
		if (await this.details.isVisible()) {
			return;
		}
		if (!phone) {
			await showPages(this.page);
		}
		await activate(this.page, this.detailsButton);
		await expect(this.details).toBeVisible();
	}

	/**
	 * Picks an image format in the open Comic details and waits until it is saved: Tab reaches
	 * the chosen one, and the arrows move and pick, each pick saved at once.
	 */
	/** `kept` is false when nothing can be saved: the choice is pressed once and not waited for. */
	async chooseFormat(format: ImageFormat, kept = true) {
		if (await this.outsideModes(format)) {
			await this.storeFormat(format);
			return;
		}
		const target = this.formatRadio(format);
		if ((await target.getAttribute('aria-checked')) === 'true') {
			return;
		}
		await tabTo(this.page, this.formatGroup.locator('[role="radio"][aria-checked="true"]'));
		for (
			let step = 0;
			step < (kept ? 3 : 1) && (await target.getAttribute('aria-checked')) !== 'true';
			step++
		) {
			await this.page.keyboard.press('ArrowRight');
		}
		if (!kept) {
			return;
		}
		await expect(target).toHaveAttribute('aria-checked', 'true');
		// The looks form has a status line of its own.
		await expect(
			this.details.getByRole('status').filter({ hasText: m.imageFormatSaved() }),
		).toBeVisible();
	}

	/** The comic's stored format, as an earlier step left it. */
	private async storedFormat() {
		const id = new URL(this.page.url()).pathname.split('/')[2];
		return (await storedComics(this.page)).find((comic) => comic.id === id)?.imageFormat;
	}

	/**
	 * Whether `format` can't be picked in Cover and settings: "Landscape only" is no longer
	 * offered (#898), and from it, Pages is already chosen, so "Portrait and landscape" can't be.
	 */
	private async outsideModes(format: ImageFormat) {
		return format === 'landscape' || (await this.storedFormat()) === 'landscape';
	}

	/**
	 * Gives the open comic a format as a comic saved before #898 could have it: it is written to
	 * storage, and the page loads again with it.
	 */
	private async storeFormat(format: ImageFormat) {
		const id = new URL(this.page.url()).pathname.split('/')[2];
		const comics = await storedComics(this.page);
		await storeComics(
			this.page,
			comics.map((comic) => (comic.id === id ? { ...comic, imageFormat: format } : comic)),
		);
		await gotoHydrated(this.page, this.page.url());
	}

	/** Sets the comic's image format in Cover and settings, then closes a phone's sheet. */
	async setImageFormat(format: ImageFormat) {
		if (await this.outsideModes(format)) {
			await this.storeFormat(format);
			return;
		}
		await this.openDetails();
		await this.chooseFormat(format);
		const close = this.page
			.getByRole('dialog', { name: m.coverAndSettings() })
			.getByRole('button', { name: m.close(), exact: true });
		if (await close.isVisible()) {
			await activate(this.page, close);
			await expect(close).toHaveCount(0);
		}
	}

	/**
	 * Picks a variant tab: Tab reaches the selected one, the arrows move to the other, and
	 * Enter picks it.
	 */
	async pickVariant(name: string) {
		const tab = this.variantTab(name);
		if ((await tab.getAttribute('aria-selected')) !== 'true') {
			await tabTo(this.page, this.stage.locator('[role="tab"][aria-selected="true"]'));
			await this.page.keyboard.press('ArrowRight');
			await expect(tab).toBeFocused();
			await this.page.keyboard.press('Enter');
		}
		await expect(tab).toHaveAttribute('aria-selected', 'true');
	}

	/** Opens the Redraw box from the stage's Draw or Redraw, unless it is open (#802). */
	async openBox() {
		const id = await this.generate.getAttribute('aria-controls');
		// One read, as the box may be closing: open (not inert), and whether focus is inside it.
		const state = () =>
			this.page.evaluate((boxId) => {
				const box = document.getElementById(boxId ?? '');
				return {
					present: box !== null,
					open: box !== null && !box.closest('[inert]'),
					focused: box?.contains(document.activeElement) ?? false,
				};
			}, id);
		// A box opening or closing passes through states that settle within a few frames, so
		// the loop acts only on a state seen twice in a row: closed, it opens the box; open with
		// focus elsewhere (on a version tab, say), it closes it first, so that focus starts
		// inside, where a keyboard user gets it.
		let last = '';
		await expect(async () => {
			const now = await state();
			const seen = JSON.stringify(now);
			if (now.open && now.focused) {
				return;
			}
			if (seen === last && (now.open || !now.present)) {
				await activate(this.page, this.generate);
			}
			last = seen;
			throw new Error('The Redraw box is not open with focus inside it yet');
		}).toPass({ intervals: [100], timeout: 8_000 });
		await expect(this.box).toBeVisible();
		return this.box;
	}

	/** Starts making the variant the image lacks, from the Redraw box; it doesn't wait. */
	async startVariant(variant: ImageVariant) {
		await this.openBox();
		await activate(
			this.page,
			this.box.getByRole('button', { name: CREATE_VARIANT[variant](), exact: true }),
		);
	}

	/** Removes the version the stage shows from the Redraw box, confirming in the dialog. */
	async removeShownVersion() {
		await this.openBox();
		await activate(this.page, this.removeVersion);
		await expect(this.removeDialog).toBeVisible();
		await activate(
			this.page,
			this.removeDialog.getByRole('button', { name: m.removeThisVersion(), exact: true }),
		);
		await expect(this.removeDialog).toHaveCount(0);
	}

	/** Presses Remove image in the Redraw box and confirms it (REQ-017). */
	async removeWholeImage() {
		await this.openBox();
		await activate(this.page, this.removeImage);
		await expect(this.removeDialog).toBeVisible();
		await activate(
			this.page,
			this.removeDialog.getByRole('button', { name: m.removeImage(), exact: true }),
		);
		await expect(this.removeDialog).toHaveCount(0);
	}

	/** Opens panel `number`'s page from the storyboard. */
	async openPanel(number: number) {
		await this.open(this.panels.nth(number - 1));
		await expect(this.page).toHaveURL(/\/panel\//);
		await expect(this.position(number)).toBeVisible();
	}

	/** The stage's "Panel 2 of 6" line, above the panel's title (REQ-298-1). */
	position(number: number) {
		return this.stage.getByText(positionOf(number, this.locale));
	}

	/** Opens the box, types any instructions and sends the request; it doesn't wait. */
	async startImage(instructions = '') {
		await this.openBox();
		if (instructions !== '') {
			await typeInto(this.page, this.instructions, instructions);
		}
		await this.draw();
	}

	/**
	 * Presses the box's button and, when that was "Next", Draw in "Before I draw" (#980), whose
	 * plan waits for approval; it doesn't wait for the image.
	 */
	async draw() {
		const asks = (await this.send.textContent()) === m.next({}, { locale: this.locale });
		await activate(this.page, this.send);
		if (asks) {
			await activate(this.page, this.approve);
		}
	}

	/** Makes the open panel's image and waits until it is on the stage. */
	async makeImage(instructions = '') {
		await this.startImage(instructions);
		await expect(this.generate).toHaveText(m.redraw());
		await expect(this.image).toBeVisible();
	}

	/** Changes "Title" in Cover and settings and saves it with Enter (REQ-398, #806). */
	async rename(title: string) {
		await this.openDetails();
		await tabTo(this.page, this.titleField);
		await this.page.keyboard.press('ControlOrMeta+A');
		await this.page.keyboard.press('Backspace');
		if (title !== '') {
			await this.page.keyboard.insertText(title);
		}
		await this.page.keyboard.press('Enter');
	}

	/** Opens a slot of the storyboard by keyboard, in the Pages tab (#794). */
	async open(slot: Locator) {
		await showPages(this.page);
		await activate(this.page, slot);
	}
}

/** "Panel 2 of …" whatever the total, in the language shown. */
export const positionOf = (number: number, locale: Locale = 'en') =>
	new RegExp(`^${m.panelOfTotal({ number, total: 0 }, { locale }).replace(/0$/, '\\d+')}$`);
