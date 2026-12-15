import { m } from '#lib/paraglide/messages.js';
import { expect } from '@playwright/test';
import { CreatePage as SettingsPage } from '../../../routes/settings/test/utils/createPage';
import { cropOf, fixButton } from '../../../routes/(local)/comic/[id]/test/utils/cropFix';
import { addPanelDialog, addPanelField } from '../addPanel';
import { errorRegion } from '../aiFailures';
import { comicFrom, Then, When } from '../bdd';
import { cancelGenerationButton, tryAgainButton } from '../generatingOverlay';
import { KEY_COPY } from '../keyCopy';
import {
	announcementOf,
	expectUnchanged,
	failedTitleOf,
	kindOf,
	progressName,
	progressTitle,
	quickDialog,
	START_PATTERN,
	startQuick,
	type Answer,
} from '../quickGenerations';

const ANSWERS: [string, Answer][] = [
	['while the AI is still working', 'hold'],
	['and it fails', 'fail'],
	['and it fails the first time', 'failFirst'],
];

// "I <start> while the AI is still working", "… and it fails", "… and it fails the first time".
for (const [ending, answer] of ANSWERS) {
	When(new RegExp(`^I (${START_PATTERN}) ${ending}$`), async ({ page, ctx }, start: string) => {
		await startQuick(page, ctx, start, answer);
	});
}

// REQ-449-1

Then(
	'a {string} dialog has a timer counting up from 0:00, a {string} progress bar, the note {string} and a {string} button, and no other loader shows',
	async ({ page, ctx }, title: string, progress: string, note: string, cancel: string) => {
		const kind = kindOf(ctx);
		expect([title, progress, note, cancel]).toEqual([
			progressTitle(kind),
			progressName(kind),
			m.quickGenerationNote(),
			m.cancelGeneration(),
		]);
		const dialog = quickDialog(page, ctx);
		await expect(dialog).toBeVisible();
		const timer = dialog.getByRole('timer');
		await expect(timer).toHaveText('0:00');
		await expect(timer).toHaveText(/^0:0[1-9]$/);
		await expect(dialog.getByRole('progressbar', { name: progress })).toBeVisible();
		await expect(dialog.getByText(note)).toBeVisible();
		await expect(cancelGenerationButton(page)).toBeVisible();
		// Screen readers hear it once; the ticking timer stays out of the live regions.
		await expect(dialog.getByRole('status').filter({ hasText: announcementOf(kind) })).toHaveCount(
			1,
		);
		// The dialog replaces the loader bar: no second bar, label or seconds timer.
		await expect(page.getByRole('progressbar')).toHaveCount(1);
		await expect(page.getByTestId('loader-test-id').getByRole('progressbar')).toHaveCount(0);
		await expect(page.getByText(m.elapsedSeconds({ seconds: 0 }), { exact: true })).toBeHidden();
		for (const old of [
			m.loadingCreatePanel(),
			m.loadingFixCharacterCrop(),
			m.loadingValidateKey(),
		]) {
			await expect(page.getByText(old)).toBeHidden();
		}
	},
);

// REQ-449-2

Then(
	/^the dialog closes, the browser aborted the request and (?:the comic still has the same panels|both crops are unchanged|no key is saved), with no error on the page$/,
	async ({ page, ctx }) => {
		await expect(quickDialog(page, ctx)).toBeHidden();
		await expect.poll(() => ctx.aborted?.length ?? 0).toBe(1);
		await expectUnchanged(page, ctx);
		await expect(errorRegion(page)).toBeEmpty();
	},
);

// REQ-449-3

Then(
	'the {string} popup is open again with {string} in its field, and focus is in that field',
	async ({ page }, popup: string, instruction: string) => {
		await expect(addPanelDialog(page, popup)).toBeVisible();
		await expect(addPanelField(page)).toHaveValue(instruction);
		await expect(addPanelField(page)).toBeFocused();
	},
);

Then('the comic still has the same panels and the page shows no error', async ({ page, ctx }) => {
	await expectUnchanged(page, ctx);
	await expect(errorRegion(page)).toBeEmpty();
});

// REQ-449-4

Then(
	/^the dialog closes, focus is back on "(Fix crop|Save key)" and (both crops are unchanged|the key field still holds "[^"]*")$/,
	async ({ page, ctx }, button: string, kept: string) => {
		const kind = kindOf(ctx);
		await expect(page.getByRole('dialog', { name: failedTitleOf(kind) })).toBeHidden();
		if (kind === 'crop') {
			expect(m.fixCharacterCrop(cropOf(comicFrom(ctx)).params)).toContain(button);
			await expect(fixButton(page, cropOf(comicFrom(ctx)))).toBeFocused();
			await expectUnchanged(page, ctx);
		} else {
			expect(KEY_COPY.saveKey).toBe(button);
			await expect(page.getByRole('button', { name: button, exact: true })).toBeFocused();
			await expect(new SettingsPage(page).keyInput).toHaveValue(kept.split('"')[1] ?? '');
		}
	},
);

// REQ-449-5

When(/^I save (an invalid key|an empty key) on Settings$/, async ({ page }, which: string) => {
	const settings = await new SettingsPage(page).goto();
	if (which === 'an empty key') {
		await settings.keyInput.focus();
		await page.keyboard.press('Enter');
	} else {
		await settings.submit('an invalid key');
	}
});

Then(
	'the dialog closes by itself, and {string} shows under the key field with no {string}',
	async ({ page }, message: string, retry: string) => {
		expect([KEY_COPY.invalidKey, m.byokRequired()]).toContain(message);
		expect(retry).toBe(m.tryAgain());
		const settings = new SettingsPage(page);
		const shown = page.getByText(message).first();
		await expect(shown).toBeVisible();
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(tryAgainButton(page)).toHaveCount(0);
		const [shownBox, inputBox] = [await shown.boundingBox(), await settings.keyInput.boundingBox()];
		expect(shownBox?.y).toBeGreaterThan(inputBox?.y ?? Infinity);
	},
);
