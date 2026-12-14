import { expect, type Locator } from '@playwright/test';

export type Box = { x: number; y: number; width: number; height: number };

/** The element's box once it is visible. */
export async function boxOf(locator: Locator): Promise<Box> {
	await expect(locator).toBeVisible();
	const box = await locator.boundingBox();
	if (!box) {
		throw new Error('element has no bounding box');
	}
	return box;
}

/** `inner` lies inside `outer`, give or take a rounding pixel. */
export function expectInside(inner: Box, outer: Box) {
	expect(inner.x).toBeGreaterThanOrEqual(outer.x - 1);
	expect(inner.y).toBeGreaterThanOrEqual(outer.y - 1);
	expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width + 1);
	expect(inner.y + inner.height).toBeLessThanOrEqual(outer.y + outer.height + 1);
}
