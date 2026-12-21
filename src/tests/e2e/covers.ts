// The cover on the stage, as several areas set it up: opened, given a landscape version,
// or removed in part or whole, through the workspace as a user does.
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { ImageVariant } from '#lib/types/comic.ts';
import type { Ctx } from './bdd';
import { activate } from './keyboard';
import { openComic, stored, VARIANT_TABS } from './panelImages';
import { outsideBox, WorkspacePage } from './workspace/pages/workspacePage';

export const coverOf = async (page: Page, ctx: Ctx) => (await stored(page, ctx)).cover;

/** A button on the stage, by its name, and not the Redraw box's of the same name (#802). */
export const stageButton = (page: Page, name: string) =>
	new WorkspacePage(page).stage.getByRole('button', { name, exact: true }).and(outsideBox(page));

/** A button of the Redraw box, by its name, which opens it first (#803). */
export async function boxButton(page: Page, name: string) {
	const box = await new WorkspacePage(page).openBox();
	return box.getByRole('button', { name, exact: true });
}

/** The focused element has this name: the stage's button, or the box's of the same name. */
export async function expectFocusNamed(page: Page, name: string) {
	await expect(page.locator('*:focus')).toHaveAccessibleName(name);
}

/** The cover's heading: "Cover", or from 48em "Cover and settings", the right panel it is (#806). */
export const coverHeading = () =>
	new RegExp(`^(${escapeRegExp(m.cover())}|${escapeRegExp(m.coverAndSettings())})$`);

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The comic's cover on the stage, opened from the storyboard when the page is elsewhere. */
export async function openCover(page: Page, ctx: Ctx) {
	const workspace = await openComic(page, ctx);
	if (new URL(page.url()).pathname !== new URL(ctx.comicUrl!, page.url()).pathname) {
		await workspace.open(workspace.cover);
	}
	await expect(workspace.stage.getByRole('heading', { name: coverHeading() })).toBeVisible();
	return workspace;
}

/** Removes the whole cover from its Redraw box, confirming in the dialog (#803). */
export async function deleteCover(page: Page, ctx: Ctx) {
	const workspace = await openCover(page, ctx);
	await activate(page, await boxButton(page, m.removeImage()));
	await expect(workspace.removeDialog).toBeVisible();
	await activate(
		page,
		workspace.removeDialog.getByRole('button', { name: m.removeImage(), exact: true }),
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
	await activate(page, await boxButton(page, m.createLandscapeCover()));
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
