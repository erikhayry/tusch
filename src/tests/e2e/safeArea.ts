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
			// What a person sees of an element: its box cut to every scroll container that
			// clips it. A panel scrolled out of a strip is not under the notch.
			const shown = (element: Element) => {
				const box = element.getBoundingClientRect();
				let left = box.left;
				let top = box.top;
				let right = box.right;
				let bottom = box.bottom;
				for (let node = element.parentElement; node; node = node.parentElement) {
					const style = getComputedStyle(node);
					if (style.overflowX !== 'visible' || style.overflowY !== 'visible') {
						const clip = node.getBoundingClientRect();
						left = Math.max(left, clip.left);
						top = Math.max(top, clip.top);
						right = Math.min(right, clip.right);
						bottom = Math.min(bottom, clip.bottom);
					}
				}
				return { left, top, right, bottom };
			};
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
					const seen = shown(element);
					if (seen.right - seen.left <= 1 || seen.bottom - seen.top <= 1) {
						continue;
					}
					checked++;
					const label = `${element.tagName.toLowerCase()} "${(element.textContent ?? '').trim().slice(0, 30) || element.getAttribute('aria-label') || ''}"`;
					const outside =
						(edges.includes('left') && seen.left < insets.left - 0.5) ||
						(edges.includes('right') && seen.right > width - insets.right + 0.5) ||
						(edges.includes('top') && seen.top < insets.top - 0.5) ||
						(edges.includes('bottom') && seen.bottom > height - insets.bottom + 0.5);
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

/**
 * Waits until a box stops moving. A Sheet or Dialog slides in over a few hundred
 * milliseconds, and a box read mid-slide sits off the screen's edge.
 */
export async function settle(locator: Locator) {
	await locator.evaluate(async (element) => {
		let last = '';
		for (let frame = 0; frame < 120; frame++) {
			const box = JSON.stringify(element.getBoundingClientRect());
			if (box === last) {
				return;
			}
			last = box;
			await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
		}
		throw new Error('The box keeps moving');
	});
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
