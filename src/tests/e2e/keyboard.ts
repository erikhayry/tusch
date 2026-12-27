import type { ElementHandle, Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';

/**
 * Pages whose controls `tabTo` focuses without Tab: Safari's engine (`safari.ts`), where what Tab
 * reaches follows the computer's settings, so the walk would differ between a Mac and CI. The
 * keyboard path itself is proven in Chromium (REQ-037).
 */
export const focusedDirectly = new WeakSet<Page>();

/** Enough for the busiest view; a bound turns an unreachable control into a clear failure. */
const MAX_TABS = 80;

/** Focus events kept per page: a failure needs the last few, not the whole run. */
const HISTORY_SIZE = 20;

/** The focused element, for failure messages. */
function describeFocused(page: Page): Promise<string> {
	return page.evaluate(() => {
		const el = document.activeElement;
		if (!el || el === document.body) {
			return 'nothing (document body)';
		}
		const label = el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 40) ?? '';
		return `<${el.tagName.toLowerCase()}> "${label}"`;
	});
}

/**
 * Records focus moves and key presses in the page, so a failed focus check can say how focus
 * got where it is (#743). The capture listeners only append to an array, and a pass prints
 * nothing. Installed on first use, once per page.
 */
async function recordFocus(page: Page): Promise<void> {
	await page.evaluate((size) => {
		const recorder = window as unknown as { __tuschFocusHistory?: string[] };
		if (recorder.__tuschFocusHistory) {
			return;
		}
		const history: string[] = [];
		recorder.__tuschFocusHistory = history;
		const describe = (node: EventTarget | null) => {
			if (!(node instanceof Element)) {
				return 'the document';
			}
			const label = node.getAttribute('aria-label') ?? node.textContent?.trim().slice(0, 40) ?? '';
			return `<${node.tagName.toLowerCase()}> "${label}"`;
		};
		const add = (entry: string) => {
			history.push(entry);
			history.splice(0, Math.max(0, history.length - size));
		};
		// Capture, so a handler that stops propagation can't hide the event.
		document.addEventListener(
			'focusout',
			(event) => {
				const connected = event.target instanceof Element && event.target.isConnected;
				const to = event.relatedTarget ? describe(event.relatedTarget) : 'nothing';
				add(
					`focusout from ${describe(event.target)} (${connected ? 'connected' : 'removed'}) to ${to}`,
				);
			},
			true,
		);
		document.addEventListener(
			'keydown',
			(event) => add(`keydown ${event.key} on ${describe(event.target)}`),
			true,
		);
	}, HISTORY_SIZE);
}

/** The focus history, where focus is now, and the target's state, for a failure message. */
async function focusReport(page: Page, target: Locator): Promise<string> {
	const history = await page.evaluate(() => {
		const recorder = window as unknown as { __tuschFocusHistory?: string[] };
		return recorder.__tuschFocusHistory?.slice() ?? [];
	});
	const connected = await target
		.evaluate((el) => el.isConnected, undefined, { timeout: 1_000 })
		.catch(() => 'not found');
	const hasFocus = await page.evaluate(() => document.hasFocus());
	return [
		'Focus history, oldest first:',
		...(history.length > 0 ? history : ['(none recorded)']).map((entry) => `  ${entry}`),
		`Focused now: ${await describeFocused(page)}`,
		`Target connected: ${connected}`,
		`document.hasFocus(): ${hasFocus}`,
	].join('\n');
}

async function withFocusReport(page: Page, target: Locator, error: unknown): Promise<Error> {
	const message = error instanceof Error ? error.message : String(error);
	return new Error(`${message}\n${await focusReport(page, target)}`, { cause: error });
}

/**
 * Whether `target` has focus, for a loop of presses. Finding a role locator walks the page's
 * accessibility tree, the slowest part of each press on a big view under CI load (#924), so
 * the target is found once and the focused element compared with that node. It is found
 * again only when a redraw replaced it. The caller still checks focus through the locator.
 */
function focusCheck(target: Locator): () => Promise<boolean> {
	let node: ElementHandle | null = null;
	return async () => {
		const onNode = node
			? await node.evaluate((el) => (el.isConnected ? el === document.activeElement : null))
			: null;
		if (onNode !== null) {
			return onNode;
		}
		await node?.dispose();
		node = await target.elementHandle().catch(() => null);
		return node ? node.evaluate((el) => el === document.activeElement) : false;
	};
}

/** Checks that `target` has focus. A failure throws the focus report instead of the bare check. */
export async function expectFocus(page: Page, target: Locator): Promise<void> {
	await expect(target)
		.toBeFocused()
		.catch(async (error: unknown) => {
			throw await withFocusReport(page, target, error);
		});
}

/**
 * Presses `key` (an arrow, say) and checks that `target` has focus then. The keyboard path of
 * a control that moves focus on a key, such as the narrow tabs (#743).
 */
export async function pressAndExpectFocus(page: Page, key: string, target: Locator): Promise<void> {
	await recordFocus(page);
	await page.keyboard.press(key);
	await expectFocus(page, target);
}

/** What has focus, by its name, to tell one item of a group from the next. */
const focusedItem = (page: Page) =>
	page.evaluate(() => {
		const el = document.activeElement;
		return el?.getAttribute('aria-label') ?? el?.textContent ?? '';
	});

/**
 * Moves focus along a group with one Tab stop to `target`, pressing `ArrowRight` until it has
 * focus. The app moves focus with a Command, a moment after the press: each press waits for it
 * to land, as a person does, so none goes past the target.
 */
export async function arrowTo(page: Page, target: Locator, max = 10): Promise<void> {
	await recordFocus(page);
	const focused = focusCheck(target);
	for (let presses = 0; presses < max && !(await focused()); presses++) {
		const from = await focusedItem(page);
		await page.keyboard.press('ArrowRight');
		await expect.poll(() => focusedItem(page)).not.toBe(from);
	}
	await expectFocus(page, target);
}

/**
 * Moves focus to `target` the way a keyboard user does: Tab from wherever focus is until
 * the target has it (REQ-037). Fails, naming the focused element, if it never does. A long
 * comic's lists take more than `MAX_TABS` presses: such a step passes its own `max`.
 */
export async function tabTo(page: Page, target: Locator, max = MAX_TABS): Promise<void> {
	await recordFocus(page);
	if (focusedDirectly.has(page)) {
		await target.focus();
		await expectFocus(page, target);
		return;
	}
	const focused = focusCheck(target);
	for (let presses = 0; presses <= max; presses++) {
		if (await focused()) {
			await expectFocus(page, target);
			return;
		}
		if (presses < max) {
			await page.keyboard.press('Tab');
		}
	}
	throw await withFocusReport(
		page,
		target,
		new Error(`Could not reach ${target} with Tab in ${max} presses`),
	);
}

/**
 * Moves focus to `target` by Tab, or by Shift+Tab when it comes before the focused control, as
 * a keyboard user goes back up to what they passed (#794's tabs, above a long Pages list).
 */
export async function tabToward(page: Page, target: Locator): Promise<void> {
	const before = await target
		.evaluate((el) => {
			const focused = document.activeElement;
			return (
				focused !== null &&
				focused !== document.body &&
				(el.compareDocumentPosition(focused) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
			);
		})
		.catch(() => false);
	if (!before) {
		await tabTo(page, target);
		return;
	}
	await recordFocus(page);
	const focused = focusCheck(target);
	for (let presses = 0; presses < MAX_TABS && !(await focused()); presses++) {
		await page.keyboard.press('Shift+Tab');
	}
	await expectFocus(page, target);
}

/** Tabs to a control and presses Enter (links, buttons) or Space. */
export async function activate(page: Page, target: Locator, key: 'Enter' | 'Space' = 'Enter') {
	await tabTo(page, target);
	await page.keyboard.press(key);
}

/** Tabs to a text field and types `text` in place of what it holds. */
export async function typeInto(page: Page, field: Locator, text: string) {
	await tabTo(page, field);
	await page.keyboard.press('ControlOrMeta+A');
	await page.keyboard.press('Backspace');
	if (text !== '') {
		await page.keyboard.type(text);
	}
}

/**
 * Picks an option from a Kit select by keyboard: Enter opens it, the arrows move to the
 * option, and Enter picks it.
 */
export async function chooseOption(page: Page, trigger: Locator, option: string) {
	await tabTo(page, trigger);
	await page.keyboard.press('Enter');
	const target = page.getByRole('option', { name: option, exact: true });
	await expect(target).toBeVisible();
	// The Kit moves focus into the list after it draws: a press before that is lost (#856).
	const list = await target.evaluateHandle((el) => el.closest('[role="listbox"]') ?? el);
	await page.waitForFunction((box) => box.contains(document.activeElement), list);
	// The list opens on the chosen item, which may come after the option: go toward it, and
	// stop at once if focus passes it or stops moving, rather than pressing on until the test
	// times out.
	const side = () =>
		target.evaluate((el) => {
			const focused = document.activeElement;
			if (focused === el) {
				return 'on';
			}
			return focused !== null &&
				(el.compareDocumentPosition(focused) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
				? 'after'
				: 'before';
		});
	const start = await side();
	const key = start === 'after' ? 'ArrowUp' : 'ArrowDown';
	for (let presses = 0; presses <= MAX_TABS; presses++) {
		const now = await side();
		if (now === 'on') {
			await page.keyboard.press('Enter');
			await expect(target).toBeHidden();
			return;
		}
		if (now !== start) {
			throw new Error(`Passed the option "${option}"; focus is on ${await describeFocused(page)}`);
		}
		const before = await page.evaluateHandle(() => document.activeElement);
		await page.keyboard.press(key);
		const moved = await page
			.waitForFunction((previous) => document.activeElement !== previous, before, {
				timeout: 2_000,
			})
			.then(() => true)
			.catch(() => false);
		if (!moved) {
			throw new Error(
				`Focus stopped moving before the option "${option}"; it is on ${await describeFocused(page)}`,
			);
		}
	}
	throw new Error(
		`Could not reach the option "${option}"; focus ended on ${await describeFocused(page)}`,
	);
}
