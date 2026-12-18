// A quick strip's workspace offers no cover (#723).
import { expect } from '@playwright/test';
import { Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { WorkspacePage } from '../pages/workspacePage';

When("I open the strip's own address again", async ({ page, ctx }) => {
	await gotoHydrated(page, ctx.comicUrl!);
});

Then('its workspace shows panel 1, and its storyboard has no "Cover"', async ({ page, ctx }) => {
	const workspace = new WorkspacePage(page);
	await expect(workspace.position(1)).toBeVisible();
	await expect(workspace.storyboard).toBeVisible();
	await expect(workspace.cover).toHaveCount(0);
	// The address is still the comic's own: it resolves, and links to it keep working.
	expect(page.url()).toBe(ctx.comicUrl);
});
