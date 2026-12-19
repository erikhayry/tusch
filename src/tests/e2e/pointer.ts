import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';

// Pointer drag is the one exception to keyboard-only driving besides `setInputFiles`
// (testing.md, "Driving the UI"): a drag is pointer-only, and "Move to…" is its keyboard path.

/** The middle of `locator`'s box, once it is on screen. */
async function centerOf(locator: Locator) {
	await locator.scrollIntoViewIfNeeded();
	const box = await locator.boundingBox();
	expect(box, 'the element has a box to point at').not.toBeNull();
	return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
}

/**
 * Presses on `source` and moves over `target`, leaving the button down. The moves come in steps
 * and a short move first, since a drag layer starts only after the pointer has travelled.
 */
export async function dragOver(page: Page, source: Locator, target: Locator) {
	const from = await centerOf(source);
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(from.x + 8, from.y + 8, { steps: 4 });
	const to = await centerOf(target);
	await page.mouse.move(to.x, to.y, { steps: 12 });
}

/** Releases the button where the pointer is. */
export async function drop(page: Page) {
	await page.mouse.up();
}

/** Drags `source` onto `target` and drops it there. */
export async function dragAndDrop(page: Page, source: Locator, target: Locator) {
	await dragOver(page, source, target);
	await drop(page);
}
