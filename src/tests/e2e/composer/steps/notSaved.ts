// A new comic this browser can't keep leaves the form as it was (#1077).
import { expect } from '@playwright/test';
import { activityCard } from '../../activityCard';
import { Then } from '../../bdd';
import { STORY } from '../../steps/comics';
import { allStoredFiles } from '../../storage';
import { ComposerPage } from '../pages/composerPage';

Then(
	'the activity card says {string} and {string}',
	async ({ page }, reason: string, next: string) => {
		const alert = activityCard(page, 'comic', 'failed').getByRole('alert');
		await expect(alert).toContainText(reason);
		await expect(alert).toContainText(next);
	},
);

Then('my story is still in the form, and no image file is left behind', async ({ page, ctx }) => {
	await expect(new ComposerPage(page).source).toHaveValue(STORY);
	expect(await allStoredFiles(page)).toEqual(ctx.keptStored?.files);
});
