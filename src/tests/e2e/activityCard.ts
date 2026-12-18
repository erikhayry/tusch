import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';

/** A pattern for a message with inputs: each input's place matches anything. */
function anyInputs(message: (inputs: Partial<Record<string, string>>) => string, inputs: string[]) {
	const marked = message(Object.fromEntries(inputs.map((name) => [name, `@@${name}@@`])));
	const escaped = marked.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	return new RegExp(`^${escaped.replace(/@@\w+@@/g, '.*')}$`);
}

/** What each request's card is named while it runs and once it failed. */
const CARD_NAMES = {
	comic: { running: m.creatingComicProgress, failed: m.generationFailedComicTitle },
	key: { running: m.checkingKeyProgress, failed: m.generationFailedKeyTitle },
	panel: {
		running: () =>
			anyInputs(
				({ number = '', title = '', variants = '' }) =>
					m.drawingPanelImage({ number, title, variants }),
				['number', 'title', 'variants'],
			),
		failed: m.generationFailedImageTitle,
	},
	newPanel: { running: m.addingPanel, failed: m.generationFailedPanelTitle },
	cover: {
		running: () => anyInputs(({ variants = '' }) => m.generatingCover({ variants }), ['variants']),
		failed: m.generationFailedCoverTitle,
	},
	cropFix: {
		running: () => anyInputs(({ name = '' }) => m.fixingCrop({ name }), ['name']),
		failed: m.cropFixFailedTitle,
	},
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

/** The live regions a screen reader reads out as they change. */
const LIVE =
	'[role="status"], [role="alert"], [role="log"], [role="timer"], [aria-live]:not([aria-live="off"])';

/** Text a status region holds exactly, so "once" means one region and one change. */
export const announcements = (page: Page, text: string) =>
	page.locator('[role="status"], [aria-live="polite"]').filter({
		hasText: new RegExp(`^\\s*${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`),
	});

/** No elapsed time sits in a live region, or a screen reader would read every tick. */
export async function expectTimerSilent(page: Page) {
	const times = page.getByText(/\d+:\d\d so far/);
	for (const time of await times.all()) {
		expect(await time.evaluate((el, live) => el.closest(live) === null, LIVE)).toBe(true);
	}
}
