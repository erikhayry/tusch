import type { Locator, Page } from '@playwright/test';

export type Insets = { top: number; right: number; bottom: number; left: number };

/** An iPhone held upright and on its side: a notch and a home bar, then the same in landscape. */
export const UPRIGHT = {
	viewport: { width: 390, height: 844 },
	insets: { top: 47, right: 0, bottom: 34, left: 0 },
};
export const SIDEWAYS = {
	viewport: { width: 844, height: 390 },
	insets: { top: 0, right: 47, bottom: 21, left: 47 },
};

export type Orientation = typeof UPRIGHT;

/** Emulates the device's notch and home bar: `env(safe-area-inset-*)` reads these. */
export async function setSafeArea(page: Page, { viewport, insets }: Orientation) {
	await page.setViewportSize(viewport);
	const session = await page.context().newCDPSession(page);
	await session.send('Emulation.setSafeAreaInsetsOverride', { insets });
}

export type Clearance = { checked: number; offenders: string[] };

const CONTENT = 'a, button, h1, h2, h3, input, textarea, select, label, p';

/**
 * Looks at what a person reads and presses inside `scope` and lists what sits in the inset
 * area. The top is read at the top of the page and the bottom after scrolling to the
 * end, where pinned bars sit; visually hidden text is skipped.
 */
export async function clearance(
	page: Page,
	scope: string,
	insets: Insets,
	edges: ('top' | 'right' | 'bottom' | 'left')[],
	only: string = CONTENT,
): Promise<Clearance> {
	return page.evaluate(
		async ({ scope, insets, edges, only }) => {
			const atBottom = edges.includes('bottom');
			window.scrollTo(0, atBottom ? document.documentElement.scrollHeight : 0);
			await new Promise((frame) => requestAnimationFrame(() => frame(null)));
			const width = window.innerWidth;
			const height = window.innerHeight;
			const offenders: string[] = [];
			let checked = 0;
			for (const root of document.querySelectorAll(scope)) {
				const elements = root.matches(only) ? [root] : [...root.querySelectorAll(only)];
				for (const element of elements) {
					if (element.closest('.sr-only')) {
						continue;
					}
					const box = element.getBoundingClientRect();
					if (box.width <= 1 || box.height <= 1) {
						continue;
					}
					checked++;
					const label = `${element.tagName.toLowerCase()} "${(element.textContent ?? '').trim().slice(0, 30) || element.getAttribute('aria-label') || ''}"`;
					const outside =
						(edges.includes('left') && box.left < insets.left - 0.5) ||
						(edges.includes('right') && box.right > width - insets.right + 0.5) ||
						(edges.includes('top') && box.top < insets.top - 0.5) ||
						(edges.includes('bottom') && box.bottom > height - insets.bottom + 0.5);
					if (outside) {
						offenders.push(`${label} at ${Math.round(box.left)},${Math.round(box.top)}`);
					}
				}
			}
			return { checked, offenders };
		},
		{ scope, insets, edges, only },
	);
}

/** The bottom edge of a pinned control, once the page is scrolled to its end. */
export async function bottomGap(page: Page, control: Locator) {
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	const box = await control.boundingBox();
	if (!box) {
		throw new Error('The control has no box: it is not shown');
	}
	// Positive: the space left between the control and the screen's bottom edge.
	const viewport = page.viewportSize();
	if (!viewport) {
		throw new Error('No viewport');
	}
	return viewport.height - (box.y + box.height);
}
