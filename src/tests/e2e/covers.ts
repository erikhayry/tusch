// The cover on the stage, as several areas set it up: opened, given a landscape version,
// or removed in part or whole, through the workspace as a user does.
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { ImageVariant } from '#lib/types/comic.ts';
import type { Ctx } from './bdd';
import { activate } from './keyboard';
import { openComic, stored, VARIANT_TABS } from './panelImages';
import { WorkspacePage } from './workspace/pages/workspacePage';

export const coverOf = async (page: Page, ctx: Ctx) => (await stored(page, ctx)).cover;

/** A button on the stage, by its name. */
export const stageButton = (page: Page, name: string) =>
	new WorkspacePage(page).stage.getByRole('button', { name, exact: true });

/** The comic's cover on the stage, opened from the storyboard when the page is elsewhere. */
export async function openCover(page: Page, ctx: Ctx) {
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
export async function deleteCover(page: Page, ctx: Ctx) {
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
export async function removeCoverVariant(page: Page, ctx: Ctx, variant: ImageVariant) {
	const workspace = await openCover(page, ctx);
	await workspace.pickVariant(VARIANT_TABS[variant]());
	await workspace.removeShownVersion();
	await expect.poll(async () => (await coverOf(page, ctx))?.[variant]).toBeUndefined();
}

/** Makes the comic "Portrait and landscape" and gives its cover a landscape version. */
export async function addLandscapeCover(page: Page, ctx: Ctx) {
	const workspace = await openCover(page, ctx);
	await workspace.setImageFormat('both');
	await workspace.pickVariant(VARIANT_TABS.landscape());
	await activate(page, stageButton(page, m.createLandscapeCover()));
	await expect.poll(async () => (await coverOf(page, ctx))?.landscape).toBeDefined();
}

/**
 * Deletes the cover whatever versions it has: with both, the stage removes one version at a
 * time, and once one is left its button deletes the cover.
 */
export async function removeWholeCover(page: Page, ctx: Ctx) {
	const cover = await coverOf(page, ctx);
	if (cover?.portrait !== undefined && cover.landscape !== undefined) {
		await removeCoverVariant(page, ctx, 'landscape');
	}
	await deleteCover(page, ctx);
}
