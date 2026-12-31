// What the stress test's robots do and check (docs/rules/testing.md, "Stress testing"). It adds
// to the exploring robot's checks (e2e/explore/spec.ts), which CI runs, so it finds what those
// two minutes don't. Bombadil loads this file itself; scripts/stress-test.mjs starts it.
import { always, eventually, next, now } from '@antithesishq/bombadil';
import {
	actions,
	extract,
	registerCustomAction,
	weighted,
	type State,
} from '@antithesishq/bombadil/browser';
import { defaultActions } from '@antithesishq/bombadil/browser/defaults';

// By name, not `export *`: that would also export its actions, which `robot` below weighs.
export {
	noConsoleErrors,
	noErrorPages,
	noUncaughtExceptions,
	noUnhandledRejections,
} from '../e2e/explore/spec.ts';

// ---------- What is checked ----------

const WIDE_ELEMENTS = 5;

// CI's robot keeps one size. These resize, and the state right after a resize can still have the
// layout of the size before, so that one state is left out; what stays too wide shows in the next.
const wide = extract((state: State) => {
	const { document, lastAction } = state;
	const root = document.documentElement;
	const resized =
		lastAction !== null && typeof lastAction === 'object' && 'SetViewport' in lastAction;
	if (resized || root.scrollWidth <= root.clientWidth) {
		return { fits: true, screen: root.clientWidth, page: root.scrollWidth, wide: [] };
	}
	return {
		fits: false,
		screen: root.clientWidth,
		page: root.scrollWidth,
		wide: [...document.querySelectorAll('body *')]
			.map((el) => ({ el, right: el.getBoundingClientRect().right + state.window.scrollX }))
			.filter(({ right }) => right > root.clientWidth + 1)
			.slice(0, WIDE_ELEMENTS)
			.map(({ el, right }) => ({
				tag: el.tagName.toLowerCase(),
				className: typeof el.className === 'string' ? el.className : '',
				right: Math.round(right),
				text: (el.textContent ?? '').trim().slice(0, 40),
			})),
	};
});

/** No page scrolls sideways, at any width from 320 px (REQ-040). */
export const noSidewaysScroll = always(() => wide.current.fits);

type StoredPage = { slots?: (string | null)[]; side?: string[] };
type StoredComic = { id: string; panels?: { id: string }[]; pages?: StoredPage[] };

const storage = extract((state: State) => {
	const { localStorage } = state.window;
	const problems: string[] = [];
	const raw = localStorage.getItem('comics_db');
	if (raw !== null) {
		const comics = (JSON.parse(raw) as { comics?: StoredComic[] }).comics ?? [];
		if (new Set(comics.map(({ id }) => id)).size !== comics.length) {
			problems.push('two comics share an id');
		}
		for (const { id, panels = [], pages } of comics) {
			const known = panels.map((panel) => panel.id);
			if (new Set(known).size !== known.length) {
				problems.push(`comic ${id} has a panel twice`);
			}
			if (!pages) {
				continue;
			}
			const placed = pages.flatMap(({ slots = [], side = [] }) => [
				...slots.filter((slot) => slot !== null),
				...side,
			]);
			if (new Set(placed).size !== placed.length) {
				problems.push(`comic ${id} has a panel in two places`);
			}
			if (placed.some((panel) => !known.includes(panel))) {
				problems.push(`comic ${id} has a place for a panel it lacks`);
			}
			if (known.some((panel) => !placed.includes(panel))) {
				problems.push(`comic ${id} has a panel on no page`);
			}
		}
	}
	return { invalid: localStorage.getItem('comics_db_invalid') !== null, problems };
});

/** The app never writes a snapshot it can't read back (REQ-026). */
export const savedComicsReadable = always(() => !storage.current.invalid);

/** Every panel is in one place, and every place's panel exists (ComicPageSchema). */
export const panelsInOnePlace = always(() => storage.current.problems.length === 0);

const page = extract((state: State) => {
	const { document, window } = state;
	const root = document.querySelector('#app');
	const seen = (el: Element) => {
		const box = el.getBoundingClientRect();
		return box.width > 0 && box.height > 0;
	};
	const text = document.body.innerText;
	return {
		// The seeding page and a page still loading have no #app content yet.
		blank: root !== null && root.textContent.trim() === '',
		busy: [...document.querySelectorAll('[aria-busy="true"]')].filter(seen).length > 0,
		leaked: ['[object Object]', 'undefined', 'NaN', 'Internal Error'].filter((word) =>
			new RegExp(String.raw`(^|\s)${word.replace(/[[\]]/g, String.raw`\$&`)}(\s|$)`, 'm').test(
				text,
			),
		),
		missingImages: [...document.querySelectorAll('img[src$="/missing-image.svg"]')].filter(seen)
			.length,
		mains: document.querySelectorAll('main').length,
		dialogsOutside: [...document.querySelectorAll('[role="dialog"], [role="alertdialog"], dialog')]
			.filter(seen)
			.map((el) => ({ name: el.getAttribute('aria-label') ?? '', box: el.getBoundingClientRect() }))
			.filter(
				({ box }) =>
					box.top < -1 ||
					box.left < -1 ||
					box.bottom > window.innerHeight + 1 ||
					box.right > window.innerWidth + 1,
			)
			.map(
				({ name, box }) =>
					`${name} ${Math.round(box.left)},${Math.round(box.top)} ${Math.round(box.width)}x${Math.round(box.height)} in ${window.innerWidth}x${window.innerHeight}`,
			),
	};
});

const isBlank = now(() => page.current.blank);
/** The app draws something, and never leaves an empty page behind. */
export const neverStaysBlank = always(
	isBlank.implies(eventually(() => !page.current.blank).within(15, 'seconds')),
);

const isBusy = now(() => page.current.busy);
/** Whatever says it is loading stops: the mocked AI answers at once. */
export const loadingEnds = always(
	isBusy.implies(eventually(() => !page.current.busy).within(60, 'seconds')),
);

/** No value is shown raw (docs/rules/code-style.md, "Errors"). */
export const noRawValues = always(() => page.current.leaked.length === 0);

const hasMissing = now(() => page.current.missingImages > 0);
/** No image loses its file: the robot can't delete one behind the app's back (REQ-025). */
export const imagesKeepTheirFile = always(
	hasMissing.implies(eventually(() => page.current.missingImages === 0).within(5, 'seconds')),
);

/** A view has one main landmark (docs/rules/architecture.md, "Routes"). */
export const oneMain = always(() => page.current.mains <= 1);

const isOutside = now(() => page.current.dialogsOutside.length > 0);
/** A dialog fits the screen once it has opened, so its buttons can be reached. */
export const dialogsFit = always(
	isOutside.implies(
		eventually(() => page.current.dialogsOutside.length === 0).within(10, 'seconds'),
	),
);

const names = extract((state: State) => {
	const { document } = state;
	const ids = [...document.querySelectorAll('[id]')].map((el) => el.id);
	const labelled = (el: Element) =>
		(el.textContent ?? '').trim() !== '' ||
		// A switch is a button with a <label for>.
		('labels' in el && (el.labels as NodeList).length > 0) ||
		['aria-label', 'aria-labelledby', 'title'].some(
			(name) => (el.getAttribute(name) ?? '') !== '',
		) ||
		[...el.querySelectorAll('img[alt]')].some((img) => img.getAttribute('alt') !== '');
	return {
		repeated: [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))].slice(0, 5),
		unnamed: [...document.querySelectorAll('button, a[href]')]
			.filter((el) => el.closest('[aria-hidden="true"], [inert]') === null)
			.filter((el) => el.getBoundingClientRect().width > 0 && !labelled(el))
			.map((el) => `${el.tagName.toLowerCase()} ${el.getAttribute('href') ?? ''} ${el.className}`)
			.slice(0, 5),
	};
});

/** An id is on one element, or a label and `aria-*` name the wrong one. */
export const idsAreUnique = always(() => names.current.repeated.length === 0);

/** Every button and link has a name a screen reader can say (testing.md, "Accessibility"). */
export const controlsHaveNames = always(() => names.current.unnamed.length === 0);

// How far a popup may sit from its button, in px, and how few letters a line may hold.
const POPUP_GAP = 24;
const CRUSHED_LETTERS = 3;

const layout = extract((state: State) => {
	const { document, window } = state;
	const strayed = [...document.querySelectorAll('[aria-expanded="true"][aria-controls]')]
		.map((button) => ({
			name: (button.getAttribute('aria-label') ?? button.textContent ?? '').trim().slice(0, 40),
			from: button.getBoundingClientRect(),
			popup: document.getElementById(button.getAttribute('aria-controls') ?? ''),
		}))
		.filter(({ popup }) => popup?.matches('[role="menu"], [role="listbox"]') ?? false)
		.map(({ name, from, popup }) => ({
			name,
			from,
			to: (popup as Element).getBoundingClientRect(),
		}))
		.filter(
			({ from, to }) =>
				to.width > 0 &&
				(to.left < -1 ||
					to.right > window.innerWidth + 1 ||
					to.left > from.right + POPUP_GAP ||
					to.right < from.left - POPUP_GAP ||
					to.top > from.bottom + POPUP_GAP ||
					to.bottom < from.top - POPUP_GAP),
		)
		.map(
			({ name, from, to }) =>
				`${name}: button at ${Math.round(from.left)},${Math.round(from.top)}, popup at ${Math.round(to.left)},${Math.round(to.top)} ${Math.round(to.width)} wide, in ${window.innerWidth}x${window.innerHeight}`,
		);
	const crushed: string[] = [];
	const texts = document.createTreeWalker(document.body, 4);
	while (texts.nextNode() && crushed.length < 5) {
		const node = texts.currentNode;
		const text = (node.textContent ?? '').trim();
		const holder = node.parentElement;
		if (
			text.length < 5 ||
			// The workspace keeps a hidden copy of a picture and its title, which no one sees.
			!holder?.checkVisibility({ visibilityProperty: true, opacityProperty: true }) ||
			holder.getBoundingClientRect().width < 4
		) {
			continue;
		}
		const range = document.createRange();
		range.selectNodeContents(node);
		const lines = new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size;
		if (lines >= 3 && text.length / lines <= CRUSHED_LETTERS) {
			crushed.push(`"${text.slice(0, 30)}" on ${lines} lines in ${window.innerWidth} px`);
		}
	}
	return { strayed, crushed };
});

const hasStrayed = now(() => layout.current.strayed.length > 0);
/** A menu or list opens on the screen, beside its button. */
export const popupsOpenByTheirButton = always(
	// Not in two states in a row: a robot leaves too soon for a time limit to run out.
	hasStrayed.implies(next(() => layout.current.strayed.length === 0)),
);

/** No column is so narrow that a word stands a few letters to the line. */
export const textIsNotCrushed = always(() => layout.current.crushed.length === 0);

// Whether something lies over every picture of the comic that is in the window. A dialog, a menu
// and the side panels opened over the canvas may.
const comicIsCovered = extract((state: State) => {
	const { document, window } = state;
	// A closed menu stays in the page, so only the ones that show count.
	const above = document.querySelectorAll(
		'[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-over]',
	);
	if ([...above].some((el) => el.checkVisibility())) {
		return false;
	}
	const shares = [0.2, 0.5, 0.8];
	const seen = [...document.querySelectorAll('main a[class*="_panel_"]')].flatMap((picture) => {
		const box = picture.getBoundingClientRect();
		// What the canvas has scrolled out of its box is out of sight, not covered. A canvas with no
		// width left (#1098) hides nothing: it is the fault this looks for.
		let canvas = picture.parentElement;
		while (canvas !== null && !/auto|scroll/.test(window.getComputedStyle(canvas).overflowX)) {
			canvas = canvas.parentElement;
		}
		const clip = canvas?.getBoundingClientRect();
		const view =
			clip !== undefined && clip.width > 0
				? clip
				: { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
		return shares.flatMap((x) =>
			shares.flatMap((y) => {
				const left = box.left + box.width * x;
				const top = box.top + box.height * y;
				if (
					left < Math.max(0, view.left) ||
					top < Math.max(0, view.top) ||
					left >= Math.min(window.innerWidth, view.right) ||
					top >= Math.min(window.innerHeight, view.bottom)
				) {
					return [];
				}
				return [picture.contains(document.elementFromPoint(left, top))];
			}),
		);
	});
	return seen.length >= 6 && !seen.includes(true);
});

const isCovered = now(() => comicIsCovered.current);
/** The comic's pictures can be seen and pressed. */
export const comicIsInSight = always(isCovered.implies(next(() => !comicIsCovered.current)));

const focus = extract((state: State) => {
	const { lastAction, document } = state;
	const key = lastAction !== null && typeof lastAction === 'object' && 'PressKey' in lastAction;
	return {
		held: document.activeElement !== null && document.activeElement !== document.body,
		escaped: key && lastAction.PressKey.code === 27,
	};
});

const isHeld = now(() => focus.current.held);
/** Escape gives focus back; it never drops it on the page (architecture.md, "Routes"). */
export const escapeKeepsFocus = always(
	isHeld.implies(
		next(
			now(() => focus.current.escaped && !focus.current.held).implies(
				eventually(() => focus.current.held).within(3, 'seconds'),
			),
		),
	),
);

const files = extract(
	(state: State) =>
		(state.window as unknown as { stressFiles?: { lost: string[]; orphans: string[] } })
			.stressFiles ?? { lost: [], orphans: [] },
);

/** Every image a comic or style names is still stored (REQ-025). */
export const noLostFiles = always(() => files.current.lost.length === 0);

/** No stored image is left that nothing names (REQ-025). */
export const noOrphanedFiles = always(() => files.current.orphans.length === 0);

const answers = extract((state: State) =>
	(state.window.performance.getEntriesByType('resource') as PerformanceResourceTiming[])
		.filter(({ name }) => new URL(name).pathname.startsWith('/api/'))
		.map(({ name, responseStatus }) => ({ path: new URL(name).pathname, status: responseStatus })),
);

/** The API answers every failure with a typed error, never a defect (code-style.md, "Errors"). */
export const noServerDefects = always(() =>
	answers.current.every(({ status }) => status !== 500 && status !== 504),
);

/** Input the server refuses is a field error, and no request is sent (architecture.md). */
export const noRefusedInput = always(() => answers.current.every(({ status }) => status !== 400));

// ---------- What the robot does, on top of Bombadil's defaults ----------

const field = extract((state: State) => {
	const el = state.document.activeElement;
	return el !== null && el.matches('input:not([type]), input[type="text"], textarea');
});

const dragging = extract((state: State) =>
	[...state.document.querySelectorAll('main [draggable="true"], main li, main article, main img')]
		.map((el) => el.getBoundingClientRect())
		.filter(
			({ x, y, width, height }) =>
				width > 0 &&
				height > 0 &&
				x >= 0 &&
				y >= 0 &&
				x + width / 2 < state.window.innerWidth &&
				y + height / 2 < state.window.innerHeight,
		)
		.slice(0, 12)
		.map(({ x, y, width, height }) => ({
			x: Math.round(x + width / 2),
			y: Math.round(y + height / 2),
		})),
);

// The mock gateway answers with a failure, questions, an outline or a review only when what is
// sent has its marker (src/lib/server/ai/mock/markers.ts): a gate generated text never passes.
const MARKERS =
	'mock-error:(auth|rate-limit|permission|upstream|refused|no-image|no-image-once|invalid-text|empty-title|no-characters|one-character|no-panels|no-portrait|no-landscape)|mock-(ask|story-check|outline|review|miss|frame|no-suggestions)';

/** Text that is hard to fit or to read: long words, right-to-left, emoji, markup, spaces. */
const hardText = actions(() =>
	field.current
		? [
				{ TypeText: { text: { Regexp: MARKERS } } },
				{ TypeText: { text: { Regexp: '[A-Za-zÅÄÖåäö]{40,160}' } } },
				{ TypeText: { text: { Regexp: '[\\u0590-\\u05FF\\u0600-\\u06FF ]{5,60}' } } },
				{ TypeText: { text: { Regexp: '[\\x{1F300}-\\x{1F64F}\\x{200D}]{1,20}' } } },
				{ TypeText: { text: { Regexp: '(<[a-z]{1,8}>|&[a-z]{2,5};|["\'\\\\{}$%]){1,12}' } } },
				{ TypeText: { text: { Regexp: ' {1,8}' } } },
				{ TypeText: { text: { Regexp: 'https?://[a-z]{1,30}\\.[a-z]{2,5}/[a-z/?=&%#]{0,60}' } } },
			]
		: [],
);

// The files scripts/stress-test.mjs wrote, by their whole path: Chromium kills a page that was
// given a relative one. The start page puts the list in the browser, since a spec reads no file.
const pickable = extract((state: State) =>
	state.document.querySelector('input[type="file"]') === null
		? []
		: (JSON.parse(state.window.localStorage.getItem('stress_files') ?? '[]') as string[]),
);

/** Picks a file wherever one can be picked: an import, or a photo. */
const picks = actions(() =>
	pickable.current.map((file) => ({
		SetFileInputFiles: { selector: 'input[type="file"]', files: [file] },
	})),
);

const key = (code: number, held: { ctrl?: boolean; meta?: boolean; shift?: boolean } = {}) => ({
	PressKey: { code, ...held },
});

/** The keyboard: Tab, Escape, Enter, Space, the arrows, Delete, and undo and redo. */
const keys = actions(() => [
	...[9, 27, 13, 32, 37, 38, 39, 40, 46].map((code) => key(code)),
	key(9, { shift: true }),
	key(90, { ctrl: true }),
	key(90, { ctrl: true, shift: true }),
	key(90, { meta: true }),
]);

/** Drags from one thing on the canvas to another (#799, #829). */
const drags = actions(() =>
	dragging.current.flatMap((from, index) =>
		dragging.current
			.filter((_, other) => other !== index)
			.slice(0, 4)
			.map((to) => ({ MouseDrag: { from, to, steps: [2, 12], delayMillis: [0, 30] } })),
	),
);

// Reading the stored files takes a promise, which no check can wait for: this looks twice, two
// seconds apart, and leaves what was amiss both times on the page for `noLostFiles`. A workflow
// still writing, or a removal that can still be undone, isn't amiss the second time.
const compareFiles = registerCustomAction('compareFiles', async (document, window) => {
	const look = async () => {
		const stored: string[] = [];
		const root = await window.navigator.storage.getDirectory();
		for await (const name of (root as unknown as { keys(): AsyncIterable<string> }).keys()) {
			stored.push(name);
		}
		const text = ['comics_db', 'saved_styles_db']
			.map((key) => window.localStorage.getItem(key) ?? '')
			.join('');
		const named = [...new Set(text.match(/[0-9a-f-]{36}\.webp/g) ?? [])];
		return {
			lost: named.filter((name) => !stored.includes(name)),
			orphans: stored.filter((name) => !named.includes(name.replace('.small.webp', '.webp'))),
		};
	};
	const first = await look();
	await new Promise((done) => {
		window.setTimeout(done, 2000);
	});
	const second = await look();
	const busy = document.querySelector('[aria-busy="true"], [role="status"] button') !== null;
	const both = (one: string[], two: string[]) => one.filter((name) => two.includes(name));
	(window as unknown as { stressFiles: unknown }).stressFiles = busy
		? { lost: [], orphans: [] }
		: { lost: both(first.lost, second.lost), orphans: both(first.orphans, second.orphans) };
});

/** Mostly Bombadil's own clicking and typing; a resize turns the phone or drags the window. */
export const robot = weighted([
	[60, defaultActions],
	[12, hardText],
	[10, keys],
	[8, drags],
	[2, picks],
	[1, compareFiles()],
	[1, { SetViewport: { width: [320, 1440], height: [480, 1000] } }],
]);
