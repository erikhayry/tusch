import type { Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';

/** What each request's card is named while it runs and once it failed. */
const CARD_NAMES = {
	comic: { running: m.creatingComicProgress, failed: m.generationFailedComicTitle },
	key: { running: m.checkingKeyProgress, failed: m.generationFailedKeyTitle },
} as const;
export type CardRequest = keyof typeof CARD_NAMES;

/** The AI activity card for a request, a region named for what it is doing. */
export function activityCard(page: Page, request: CardRequest, state: 'running' | 'failed') {
	return page.getByRole('region', { name: CARD_NAMES[request][state](), exact: true });
}

/** The card for a request in either state. */
export function anyActivityCard(page: Page, request: CardRequest) {
	return activityCard(page, request, 'running').or(activityCard(page, request, 'failed'));
}
