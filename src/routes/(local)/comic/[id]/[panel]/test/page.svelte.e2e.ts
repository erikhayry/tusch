import { m } from '#lib/paraglide/messages.js';
import { expect, test } from '@playwright/test';
import {
	createComic,
	currentImagePreview,
	expectValidPreviewSize,
	generatePanelImage,
	storedComic,
} from '../../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { activate, typeInto } from '../../../../../../tests/e2e/keyboard';
import { panelImageSrc } from '../../../../../../tests/e2e/storage';
import { PanelPage } from './utils/panelPage';
import { confirmDeletion } from '../../../../../../tests/e2e/confirm';

test('panel image preview has valid size attributes', { tag: '@REQ-172-1' }, async ({ page }) => {
	const comicId = await createComic(page);
	const [panel] = (await storedComic(page, comicId)).panels;
	await generatePanelImage(page, comicId, panel.id);
	await gotoHydrated(page, `/comic/${comicId}/${panel.id}`);

	await expectValidPreviewSize(currentImagePreview(page));
});

test('creates image', { tag: '@REQ-015' }, async ({ page }) => {
	const { panelPage } = await PanelPage.openWithoutImage(page);
	await expect(panelPage.newImage).toBeHidden();

	await activate(page, panelPage.createImageButton);

	await expect(panelPage.newImage).toBeVisible();
});

test('replace image', { tag: '@REQ-016' }, async ({ page }) => {
	const { panelPage, comicId, panelId } = await PanelPage.openWithImage(page, 'both');
	const before = await panelImageSrc(page, comicId, panelId);
	expect(before).toBeTruthy();

	await activate(page, panelPage.replaceImageButton);

	await expect.poll(() => panelImageSrc(page, comicId, panelId)).not.toBe(before);
	await expect(panelPage.newImage).toBeVisible();
});

test('removes image', { tag: '@REQ-017' }, async ({ page }) => {
	const { panelPage, comicId, panelId } = await PanelPage.openWithImage(page, 'portrait');

	await activate(page, panelPage.deleteImageButton);
	await confirmDeletion(page);

	await expect(panelPage.newImage).toBeHidden();
	await expect(panelPage.createImageButton).toBeVisible();
	await expect.poll(() => panelImageSrc(page, comicId, panelId)).toBeUndefined();
});

test('edit caption', { tag: '@REQ-019' }, async ({ page }) => {
	const { panelPage } = await PanelPage.openWithoutImage(page);

	await panelPage.editCaption('NEW CAPTION');

	await expect(page.getByText('NEW CAPTION', { exact: true })).toBeVisible();
});

test('remove caption', { tag: '@REQ-019' }, async ({ page }) => {
	const { panelPage, panel } = await PanelPage.openWithoutImage(page, 1);

	await panelPage.removeCaption();

	await expect(page.getByText(panel.captions[0])).toBeHidden();
});

test('edit dialogue', { tag: '@REQ-020' }, async ({ page }) => {
	const { panelPage } = await PanelPage.openWithoutImage(page);

	await panelPage.editDialogue('NEW DIALOGUE');

	await expect(page.getByText('NEW DIALOGUE')).toBeVisible();
});

test('remove dialogue', { tag: '@REQ-020' }, async ({ page }) => {
	const { panelPage, panel } = await PanelPage.openWithoutImage(page, 1);

	await panelPage.removeDialogue();

	await expect(page.getByText(panel.dialogue[0].text)).toBeHidden();
});

test(
	'shows character crops next to dialogue after generating a panel image',
	{ tag: '@REQ-018' },
	async ({ page }) => {
		const { panelPage, panel } = await PanelPage.openWithoutImage(page);
		await expect(panelPage.dialogueCharacterImage).toHaveCount(0);

		await activate(page, panelPage.createImageButton);
		await expect(panelPage.newImage).toBeVisible();

		// One head crop per dialogue line whose character appears in the new image.
		await expect(panelPage.dialogueCharacterImage).toHaveCount(panel.dialogue.length);
		await page.reload();
		await expect(panelPage.dialogueCharacterImage).toHaveCount(panel.dialogue.length);
	},
);

test('add caption', { tag: ['@REQ-019', '@REQ-022'] }, async ({ page }) => {
	await PanelPage.openWithoutImage(page);
	const captions = page.getByRole('list', { name: m.captions() }).getByRole('listitem');
	const before = await captions.count();

	await typeInto(page, page.getByRole('textbox', { name: m.newCaption() }), 'A NEW CAPTION');
	await activate(page, page.getByRole('button', { name: m.addCaption() }));

	await expect(captions).toHaveCount(before + 1);
	await expect(captions.last()).toContainText('A NEW CAPTION');
	await expect(page.getByRole('textbox', { name: m.newCaption() })).toHaveValue('');

	await page.reload();
	await expect(captions.last()).toContainText('A NEW CAPTION');
});
