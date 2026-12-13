import { m } from '#lib/paraglide/messages.js';
import { expect, type Locator, type Page } from '@playwright/test';
import { activate, typeInto } from './keyboard';

/** Mock markers that make the gateway return an unusable response (`docs/rules/testing.md`). */
export const NO_IMAGE = 'mock-error:no-image';
export const NO_IMAGE_ONCE = 'mock-error:no-image-once';
export const INVALID_TEXT = 'mock-error:invalid-text';
export const NO_PANELS = 'mock-error:no-panels';

export const TECHNICAL_MESSAGE = /Invalid AI response/;

export const errorRegion = (page: Page) => page.getByTestId('error-test-id');

/** Where a failed generation (create comic, cover, panel image) shows its error (REQ-447-1). */
export const failedGeneration = (page: Page) => page.getByRole('dialog');

/** Close a failed generation's dialog, if one is open, so the form behind it can be used again. */
export async function closeFailedGeneration(page: Page) {
	const close = failedGeneration(page).getByRole('button', { name: m.closeDialog(), exact: true });
	if (await close.isVisible()) {
		await activate(page, close);
		await expect(failedGeneration(page)).toBeHidden();
	}
}

/** No error anywhere: no failed-generation dialog and an empty error region. */
export async function expectNoAiError(page: Page) {
	await expect(failedGeneration(page)).toBeHidden();
	await expect(errorRegion(page)).toBeEmpty();
}

/** Replace the form's instructions (empty clears them) and press its submit button. */
export async function submitWithInstructions(page: Page, button: Locator, instructions: string) {
	await closeFailedGeneration(page);
	await typeInto(page, page.getByRole('textbox', { name: m.instructions() }), instructions);
	await activate(page, button);
}

/**
 * The failed generation's dialog (or `error`, e.g. the error region) shows `message`, none of the raw provider output is visible
 * (REQ-009), and the technical message is collapsed behind "Show details".
 */
export async function expectFriendlyAiError(
	page: Page,
	message: string,
	error: Locator = failedGeneration(page),
) {
	await expect(error).toContainText(message);
	// innerText: the collapsed technical message is in the DOM but not rendered.
	for (const raw of ['[', '{', 'invalid_type', 'Internal Error']) {
		await expect(error).not.toContainText(raw, { useInnerText: true });
	}
	await expect(error.getByText(m.showDetails(), { exact: true })).toBeVisible();
	await expect(error.getByText(TECHNICAL_MESSAGE)).toBeHidden();
}

/** Tab to "Show details" and open it; the technical message becomes visible. */
export async function openDetails(page: Page, error: Locator = failedGeneration(page)) {
	await activate(page, error.getByText(m.showDetails(), { exact: true }));
	await expect(error.getByText(TECHNICAL_MESSAGE)).toBeVisible();
}
