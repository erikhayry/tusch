import { m } from '#lib/paraglide/messages.js';
import type { Locator, Page } from '@playwright/test';
import { createComicWithoutImages } from '../../../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../../../tests/e2e/gotoHydrated';
import {
	comicWithImage,
	panelImages,
	type ImageFormat,
} from '../../../../../../../tests/e2e/imageFormat';
import { activate, typeInto } from '../../../../../../../tests/e2e/keyboard';
import { confirmDeletion } from '../../../../../../../tests/e2e/confirm';

export class PanelPage {
	readonly page: Page;
	readonly deleteImageButton: Locator;
	readonly newImage: Locator;
	readonly editCaptionButton: Locator;
	readonly editCaptionInput: Locator;
	readonly saveCaptionButton: Locator;
	readonly deleteCaptionButton: Locator;
	readonly editDialogueInput: Locator;
	readonly editDialogueButton: Locator;
	readonly saveDialogueButton: Locator;
	readonly deleteDialogueButton: Locator;
	readonly createImageButton: Locator;
	readonly replaceImageButton: Locator;
	readonly restoreImageButton: Locator;
	readonly dialogueCharacterImage: Locator;

	constructor(page: Page) {
		this.page = page;
		this.createImageButton = page.getByRole('button', { name: m.addImage() });
		this.deleteImageButton = page.getByRole('button', { name: m.removeImage() });
		this.replaceImageButton = page.getByRole('button', { name: m.generateNewImage() });
		this.restoreImageButton = page.getByRole('button', { name: m.restorePreviousImage() });
		// A generated image; every one has the mock's alt text, and a panel with both
		// variants shows two of them.
		this.newImage = panelImages(page).first();

		this.editCaptionButton = page.getByRole('button', { name: m.editCaption({ number: 1 }) });
		this.editCaptionInput = page.getByRole('textbox', { name: m.editCaption({ number: 1 }) });
		this.saveCaptionButton = page.getByRole('button', { name: m.saveCaption({ number: 1 }) });
		this.deleteCaptionButton = page.getByRole('button', { name: m.deleteCaption({ number: 1 }) });

		this.editDialogueButton = page.getByRole('button', { name: m.editDialogue({ number: 1 }) });
		this.editDialogueInput = page.getByRole('textbox', { name: m.editDialogue({ number: 1 }) });
		this.saveDialogueButton = page.getByRole('button', { name: m.saveDialogue({ number: 1 }) });
		this.deleteDialogueButton = page.getByRole('button', { name: m.deleteDialogue({ number: 1 }) });

		// Each head's alt is the character's name (REQ-298 copy: characterHead).
		this.dialogueCharacterImage = page.getByRole('list', { name: m.dialogues() }).getByRole('img');
	}

	/** Object URLs hide which OPFS file an <img> shows; record the file name behind each one. */
	static async recordImageFileNames(page: Page) {
		await page.addInitScript(() => {
			const names = new Map<string, string>();
			(window as unknown as { __urlNames: Map<string, string> }).__urlNames = names;
			const original = URL.createObjectURL.bind(URL);
			URL.createObjectURL = (obj: Blob | MediaSource) => {
				const url = original(obj);
				if (obj instanceof File) {
					names.set(url, obj.name);
				}
				return url;
			};
		});
	}

	/** OPFS file names behind the dialogue heads; needs `recordImageFileNames` before goto. */
	dialogueCharacterImageFileNames(): Promise<string[]> {
		return this.dialogueCharacterImage.evaluateAll((images) =>
			images.map(
				(image) =>
					(window as unknown as { __urlNames: Map<string, string> }).__urlNames.get(
						(image as HTMLImageElement).src,
					) ?? '',
			),
		);
	}

	async removeCaption() {
		await activate(this.page, this.deleteCaptionButton);
		await confirmDeletion(this.page);
	}

	async editCaption(newCaption: string) {
		await activate(this.page, this.editCaptionButton);
		await typeInto(this.page, this.editCaptionInput, newCaption);
		await activate(this.page, this.saveCaptionButton);
	}

	async removeDialogue() {
		await activate(this.page, this.deleteDialogueButton);
		await confirmDeletion(this.page);
	}

	async editDialogue(newDialogue: string) {
		await activate(this.page, this.editDialogueButton);
		await typeInto(this.page, this.editDialogueInput, newDialogue);
		await activate(this.page, this.saveDialogueButton);
	}

	/** A comic made through the UI, with the page of its panel at `index` open (no image). */
	static async openWithoutImage(page: Page, index = 0) {
		const comic = await createComicWithoutImages(page);
		const panel = comic.panels[index];
		if (!panel) {
			throw new Error(`comic ${comic.id} has no panel ${index}`);
		}
		await gotoHydrated(page, `/comic/${comic.id}/${panel.id}`);
		return { panelPage: new PanelPage(page), comic, panel };
	}

	/**
	 * A comic made through the UI with a generated image on its first panel, whose page is
	 * open. "portrait" (Portrait only) gives the image one variant, so the plain "Remove
	 * image" is offered (REQ-279-2); "both" gives it both variants.
	 */
	static async openWithImage(page: Page, format: Extract<ImageFormat, 'both' | 'portrait'>) {
		const { comicId, panelId } = await comicWithImage(page, format);
		return { panelPage: new PanelPage(page), comicId, panelId };
	}
}
