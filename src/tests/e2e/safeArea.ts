import type { Page } from '@playwright/test';

/** An iPhone held upright: a notch at the top and a home bar at the bottom. */
export const UPRIGHT = {
	viewport: { width: 390, height: 844 },
	insets: { top: 47, right: 0, bottom: 34, left: 0 },
};

/** Emulates the device's notch and home bar: `env(safe-area-inset-*)` reads these. */
export async function setSafeArea(page: Page, { viewport, insets }: typeof UPRIGHT) {
	await page.setViewportSize(viewport);
	const session = await page.context().newCDPSession(page);
	await session.send('Emulation.setSafeAreaInsetsOverride', { insets });
}
