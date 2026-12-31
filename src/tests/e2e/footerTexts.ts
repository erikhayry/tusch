import type { Page } from '@playwright/test';

const KEY = 'e2e_footer_texts';
/** What the dialog's footer says while a comic is made (REQ-375-1, REQ-1074-1). */
const FOOTER_TEXT = /Writing panels \d+ to \d+ of \d+|Creating comic(?!\w)/;

/**
 * Records each text the footer shows, in order, so a step can tell the parts of a long comic
 * apart however fast the mock answers. Call it before the page opens; it lives in
 * `sessionStorage`, so it survives a reload and nothing the app stores.
 */
export async function watchFooter(page: Page) {
	await page.addInitScript(
		([key, source]) => {
			const pattern = new RegExp(source);
			const seen = (): string[] => JSON.parse(sessionStorage.getItem(key) ?? '[]');
			new MutationObserver(() => {
				const text = pattern.exec(document.body?.textContent ?? '')?.[0];
				const list = seen();
				if (text && list[list.length - 1] !== text) {
					sessionStorage.setItem(key, JSON.stringify([...list, text]));
				}
			}).observe(document, {
				childList: true,
				subtree: true,
				characterData: true,
			});
		},
		[KEY, FOOTER_TEXT.source] as const,
	);
}

/** The footer's texts so far, each once in a row. */
export const footerTexts = (page: Page): Promise<string[]> =>
	page.evaluate((key) => JSON.parse(sessionStorage.getItem(key) ?? '[]'), KEY);

/** Forgets them, to see what the footer says from now on. */
export async function forgetFooterTexts(page: Page) {
	await page.evaluate((key) => sessionStorage.removeItem(key), KEY);
}
