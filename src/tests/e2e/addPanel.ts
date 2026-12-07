import { m } from '#lib/paraglide/messages.js';
import { expect, type Locator, type Page } from '@playwright/test';
import { CREATE_PANEL_ACTION } from '#lib/features/panels/contracts/createPanel.ts';
import { activate, typeInto } from './keyboard';

/** The popup every add-panel button opens (REQ-445-1). */
export const addPanelDialog = (page: Page, name?: string) => page.getByRole('dialog', { name });
export const addPanelField = (page: Page) =>
	addPanelDialog(page).getByRole('textbox', { name: m.addPanelInstruction() });
const submitButton = (page: Page) =>
	addPanelDialog(page).getByRole('button', { name: m.addPanel(), exact: true });

/** Press an add-panel button and wait for its popup. */
export async function openAddPanel(page: Page, button: Locator) {
	await activate(page, button);
	await expect(addPanelDialog(page)).toBeVisible();
}

/**
 * Add a panel the way a user does: press the button, optionally type what should happen,
 * and press "Add panel" in the popup. Callers wait for the result themselves.
 */
export async function addPanelThroughPopup(page: Page, button: Locator, instruction?: string) {
	await openAddPanel(page, button);
	if (instruction) {
		await typeInto(page, addPanelField(page), instruction);
	}
	await activate(page, submitButton(page));
}

/** The bodies of the create-panel requests the page sends from now on. */
export function recordCreatePanelBodies(page: Page): string[] {
	const bodies: string[] = [];
	page.on('request', (request) => {
		if (request.method() === 'POST' && request.url().includes(`?/${CREATE_PANEL_ACTION}`)) {
			bodies.push(request.postData() ?? '');
		}
	});
	return bodies;
}
