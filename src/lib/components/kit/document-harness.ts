// Test support for the Kit proofs that need a real document (#630): mounts, focus moves
// and Escape run in `BrowserHost`, which a `TestHost` Play resolves by hand. Modelled on
// Effect's own kit tests (repos/effect/packages/effect/test/ui/kit/utils/document.ts),
// which run in happy-dom the same way. Files that use it start with
// `// @vitest-environment happy-dom`.
import { Effect } from 'effect';

const wait = (millis: number) => new Promise<void>((resolve) => setTimeout(resolve, millis));

/** Waits until the document and focus have been still for a few turns. */
export const settle = Effect.promise(async () => {
	await wait(60);
	let changed: boolean;
	const observer = new MutationObserver(() => {
		changed = true;
	});
	observer.observe(document, {
		subtree: true,
		childList: true,
		attributes: true,
		characterData: true,
	});
	for (let turns = 0, still = 0; still < 5 && turns < 200; turns++) {
		const focused = document.activeElement;
		changed = false;
		await wait(0);
		still = changed || document.activeElement !== focused ? 0 : still + 1;
	}
	observer.disconnect();
});

/** An element to mount in, removed as the scope closes. */
export const container = Effect.acquireRelease(
	Effect.sync(() => document.body.appendChild(document.createElement('div'))),
	(element) => Effect.sync(() => element.remove()),
);

/** happy-dom has no popover API, which the Kit's portals use; this stands in for it. */
export const popovers = Effect.acquireRelease(
	Effect.sync(() => {
		const showing = new Set<Element>();
		const proto = window.HTMLElement.prototype as unknown as Record<string, unknown>;
		const elementProto = window.Element.prototype as unknown as {
			matches: (this: Element, selector: string) => boolean;
		};
		const matches = elementProto.matches;
		proto.showPopover = function (this: HTMLElement) {
			this.dispatchEvent(Object.assign(new Event('beforetoggle'), { newState: 'open' }));
			showing.add(this);
		};
		proto.hidePopover = function (this: HTMLElement) {
			showing.delete(this);
		};
		elementProto.matches = function (this: Element, selector: string) {
			return selector === ':popover-open' ? showing.has(this) : matches.call(this, selector);
		};
		return () => {
			delete proto.showPopover;
			delete proto.hidePopover;
			elementProto.matches = matches;
		};
	}),
	(restore) => Effect.sync(restore),
);

/** The one element `selector` matches; a missing one fails the test. */
export function query(selector: string): HTMLElement {
	const element = document.querySelector<HTMLElement>(selector);
	if (!element) {
		throw new Error(`nothing matches ${selector}`);
	}
	return element;
}

/** The button whose text is `name`. */
export function button(name: string): HTMLButtonElement {
	const found = [...document.querySelectorAll('button')].find((b) => b.textContent === name);
	if (!found) {
		throw new Error(`no button "${name}"`);
	}
	return found;
}

/** A `keydown` of `key` on the focused element, as a keyboard sends it. */
export function pressKey(key: string) {
	const target = document.activeElement ?? document.body;
	target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

/** Enter or Space on a focused button: the browser turns it into a `click` with no pointer. */
export function activate(target: HTMLElement) {
	target.focus();
	target.dispatchEvent(
		new PointerEvent('click', { bubbles: true, cancelable: true, detail: 0, pointerType: '' }),
	);
}
