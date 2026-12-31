// Closing a phone's "Cover and settings" gives focus back to the cover (#1109).
import { expect } from '@playwright/test';
import { Given, Then } from '../../bdd';
import { createComicWithCover } from '../../coveredComic';
import { ARTICLE } from '../../createdComic';
import { gotoHydrated } from '../../gotoHydrated';
import { UPRIGHT } from '../../safeArea';
import { canvasCover } from '../canvas';
import { WorkspacePage } from '../pages/workspacePage';
import { focusWithin } from '../tabs';

Given('I am editing a comic on a phone', async ({ page, ctx }) => {
	await createComicWithCover(page, ctx, { source: ARTICLE });
	await page.setViewportSize(UPRIGHT.viewport);
	await gotoHydrated(page, ctx.comicUrl!);
});

Given('I opened "Cover and settings" from the list of panels', async ({ page }) => {
	const workspace = new WorkspacePage(page);
	await workspace.openDetails();
	await focusWithin(workspace.details);
});

Then('focus is on the cover on the canvas', async ({ page }) => {
	await expect(canvasCover(page)).toBeFocused();
});
