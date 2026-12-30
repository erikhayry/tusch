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
	// The target may be out of view in a panel that scrolls (#794's left panel): scroll it with
	// the wheel, as a user does mid-drag, so the box under the pointer moves and the drag goes on.
	const shown = () =>
		target.evaluate((el) => {
			const box = el.getBoundingClientRect();
			return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
		});
	for (let turns = 0; turns < 20 && !(await shown()); turns++) {
		const box = (await target.boundingBox())!;
		// The canvas lays its pages out in rows, so the target can also be a row or a page
		// away sideways: scroll each way it is off by more than the pointer's own wobble.
		const [across, down] = [box.x + box.width / 2 - from.x, box.y + box.height / 2 - from.y];
		await page.mouse.wheel(
			Math.abs(across) > 40 ? Math.sign(across) * 150 : 0,
			Math.abs(down) > 40 ? Math.sign(down) * 150 : down < 0 ? -150 : 150,
		);
		await page.waitForTimeout(50);
	}
	const box = (await target.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 });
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

/** Presses a spot of the page itself, such as the dimmed area under a box, which Escape closes too. */
export const pressAt = (page: Page, { x, y }: { x: number; y: number }) => page.mouse.click(x, y);
