// @vitest-environment node
// The focus helpers' failure report (#743): a failed focus check brings the last focus
// events with it, so a flaky run in CI explains itself. Runs in a real page: focus and
// `document.hasFocus()` are what is under test.
import { chromium, expect as pwExpect, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { tabTo } from './keyboard';

let browser: Browser;
let page: Page;

beforeAll(async () => {
	browser = await chromium.launch();
});
afterAll(async () => {
	await browser.close();
});

const open = async (html: string) => {
	page = await browser.newPage();
	await page.setContent(html);
	await page.bringToFront();
};

describe('tabTo failure report (#743)', () => {
	it('names where focus went, whether the target is connected and hasFocus', async () => {
		await open(`
			<button>First</button>
			<button>Second</button>
			<button tabindex="-1" id="out">Unreachable</button>`);
		const error = await tabTo(page, page.getByRole('button', { name: 'Unreachable' })).then(
			() => undefined,
			(e: Error) => e,
		);
		expect(error).toBeDefined();
		const message = error?.message ?? '';
		// The element focus left, and the one it went to
		expect(message).toMatch(/focusout[\s\S]*First[\s\S]*Second/);
		// The key presses
		expect(message).toContain('Tab');
		expect(message).toMatch(/connected/i);
		expect(message).toContain('hasFocus');
		await page.close();
	}, 60_000);

	it('prints nothing when focus is reached', async () => {
		await open(`<button>First</button><button>Second</button>`);
		const target = page.getByRole('button', { name: 'Second' });
		await tabTo(page, target);
		await pwExpect(target).toBeFocused();
		await page.close();
	});
});
