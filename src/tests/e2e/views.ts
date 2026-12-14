import { tooltipsClosed } from './axe';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import {
	test as base,
	expect,
	type Browser,
	type BrowserContext,
	type Page,
} from '@playwright/test';
import { NO_IMAGE } from './aiFailures';
import { openAddPanel } from './addPanel';
import {
	FIRST_SCENE,
	openAddCharacter,
	startChoice,
	titleField,
	writeComicWithPanels,
} from './writtenComic';
import { chooseRadio } from './keyboard';
import { KEY_COPY } from './keyCopy';
import { activate, typeInto } from './keyboard';
import { LandingPage } from '../../routes/(local)/test/utils/landingPage';
import { openThemeMenu } from './theme';
import { ARTICLE_URL, createComic, createCompleteComic, storedComic } from './createdComic';
import { makeQuickStrip } from './quickStrip';
import { COMIC_URL, startFrom } from './fromComic';
import { failedDialog, generatingDialog, holdImageRequestsForever } from './generatingOverlay';
import { gotoHydrated } from './gotoHydrated';
import { setImageFormat } from './imageFormat';

const MISSING_ID = '00000000-0000-4000-8000-000000000000';

/** Views whose path needs no comic. */
export const PATHS = {
	landing: '/',
	create: '/comic/create',
	'not-found': `/comic/${MISSING_ID}`,
	settings: '/settings',
	// The home page with the Theme menu open (REQ-419).
	'theme-menu': '/',
	// The home page after a key is saved, with the models dialog open (REQ-480-1).
	'models-dialog': '/',
	// The create page with "Write it yourself" chosen (REQ-494-1).
	'create-written': '/comic/create',
	// The create page with "Quick strip" chosen (REQ-583-1).
	'create-quick': '/comic/create',
} as const;

type StaticViewName = keyof typeof PATHS;
type ComicRef = Pick<Comic, 'id' | 'panels'>;

function firstPanel({ id, panels }: ComicRef): string {
	const [panel] = panels;
	if (!panel) {
		throw new Error(`comic ${id} has no panel`);
	}
	return `/comic/${id}/${panel.id}`;
}

/**
 * Views of a comic made through the UI (`openView`). Every panel of that comic has an
 * image, so "Generate new image" opens the generating dialog.
 */
const COMIC_PATHS = {
	comic: ({ id }: ComicRef) => `/comic/${id}`,
	panel: firstPanel,
	'mobile-panel': firstPanel,
	// The same panel on a portrait-only comic: the Portrait/Landscape switch (REQ-279-1).
	'panel-single-format': firstPanel,
	view: ({ id }: ComicRef) => `/comic/${id}/view`,
	// The viewer of a Noir comic: the captions and bubbles take Noir's look (REQ-482-1).
	'view-noir': ({ id }: ComicRef) => `/comic/${id}/view`,
	// The viewer of a quick strip: its panels side by side in one row (REQ-585-1).
	'viewer-strip': ({ id }: ComicRef) => `/comic/${id}/view`,
	raw: ({ id }: ComicRef) => `/comic/${id}/raw`,
	'panel-generating': firstPanel,
	'mobile-panel-generating': firstPanel,
	// The panel page with the add-panel popup open (REQ-445-1).
	'add-panel': firstPanel,
	// The create form started from a comic: its characters carry over (REQ-499-1).
	'create-from': ({ id }: ComicRef) => `/comic/create?from=${id}`,
	'panel-failed': firstPanel,
	// A comic the user wrote, with its "Add character" popup open (REQ-494-4).
	'add-character': ({ id }: ComicRef) => `/comic/${id}`,
	// The library with a group of two comics made from each other, and a single one (REQ-533).
	'library-group': () => '/',
	// A panel of a comic the user wrote: its scene, and the speech bubble form (REQ-524-4).
	'written-panel': firstPanel,
	// A comic the user wrote with no panels yet, and its "Add panel" popup (REQ-524-1).
	'add-written-panel': ({ id }: ComicRef) => `/comic/${id}`,
} satisfies Record<string, (comic: ComicRef) => string>;

type ComicViewName = keyof typeof COMIC_PATHS;

/**
 * Every view of the app, by its screenshot name. The screenshot and accessibility
 * tests both visit these; a new view goes here and in `PATHS` or `COMIC_PATHS`.
 */
export const VIEW_NAMES = [
	'landing',
	'theme-menu',
	'models-dialog',
	'create',
	'comic',
	'panel',
	'mobile-panel',
	'panel-single-format',
	'view',
	'view-noir',
	'viewer-strip',
	'raw',
	'not-found',
	'settings',
	'panel-generating',
	'mobile-panel-generating',
	'add-panel',
	'create-from',
	'panel-failed',
	'create-written',
	'create-quick',
	'add-character',
	'library-group',
	'written-panel',
	'add-written-panel',
] as const satisfies readonly (StaticViewName | ComicViewName)[];

export type ViewName = (typeof VIEW_NAMES)[number];

function isStaticView(name: ViewName): name is StaticViewName {
	return Object.hasOwn(PATHS, name);
}

/** Whether the view shows a comic, which has to be made before it opens. */
export function showsComic(name: ViewName): boolean {
	return !isStaticView(name);
}

/** The view's path; a view of a comic shows `comic`, which it then needs. */
export function viewPath(name: ViewName, comic?: ComicRef): string {
	if (isStaticView(name)) {
		return PATHS[name];
	}
	if (!comic) {
		throw new Error(`the ${name} view shows a comic: make one first`);
	}
	return COMIC_PATHS[name](comic);
}

async function openGeneratingDialog(page: Page) {
	// Held open for good: the request never returns, so the dialog stays up for the capture.
	await holdImageRequestsForever(page);
	await activate(page, page.getByRole('button', { name: m.generateNewImage(), exact: true }));
	await expect(generatingDialog(page)).toBeVisible();
	await tooltipsClosed(page);
}

async function openModelsDialog(page: Page) {
	await new LandingPage(page).saveKey();
	await expect(page.getByRole('dialog', { name: KEY_COPY.modelsDialogTitle })).toBeVisible();
	await tooltipsClosed(page);
}

async function chooseWrittenStart(page: Page) {
	await chooseRadio(page, startChoice(page), m.createComicWriteYourself());
	await expect(titleField(page)).toBeVisible();
	await tooltipsClosed(page);
}

async function chooseQuickStart(page: Page) {
	await chooseRadio(page, startChoice(page), m.createComicQuickStrip());
	await expect(
		startChoice(page).getByRole('radio', { name: m.createComicQuickStrip() }),
	).toBeChecked();
	await tooltipsClosed(page);
}

async function openAddCharacterPopup(page: Page) {
	// The trigger stays in the page behind the open popup, so only the popup's own wait is checked.
	await openAddCharacter(page);
	// The popup and its overlay fade in (`fade-in-0`); axe would read the colours half-faded
	// and report contrast that the settled popup doesn't have.
	await page
		.locator('[data-slot="dialog-content"], [data-slot="dialog-overlay"]')
		.evaluateAll((elements) =>
			Promise.all(
				elements.flatMap((element) =>
					element.getAnimations({ subtree: true }).map((animation) => animation.finished),
				),
			),
		);
	await tooltipsClosed(page);
}

/** The "Add panel" popup of a written comic with no panels: its scene field (REQ-524-1). */
async function openAddWrittenPanelPopup(page: Page) {
	await openAddPanel(page, page.getByRole('button', { name: m.addPanel(), exact: true }));
	await tooltipsClosed(page);
}

async function openAddPanelPopup(page: Page) {
	await openAddPanel(
		page,
		page.getByRole('button', { name: m.addPanelAfter({ number: 1 }), exact: true }),
	);
	await tooltipsClosed(page);
}

/** The progress dialog after a generation failed: the AI returned no image on every attempt. */
async function openFailedImageDialog(page: Page) {
	await typeInto(page, page.getByRole('textbox', { name: m.instructions() }), NO_IMAGE);
	await activate(page, page.getByRole('button', { name: m.generateNewImage(), exact: true }));
	await expect(failedDialog(page, m.generationFailedImageTitle())).toBeVisible();
}

/**
 * What a view shows beyond its path, run after the page has loaded and settled. A view
 * that needs an action (an open dialog) is listed here; plain views need nothing.
 */
export const VIEW_ACTIONS: Partial<Record<ViewName, (page: Page) => Promise<void>>> = {
	'theme-menu': openThemeMenu,
	'models-dialog': openModelsDialog,
	'panel-generating': openGeneratingDialog,
	'mobile-panel-generating': openGeneratingDialog,
	'add-panel': openAddPanelPopup,
	'panel-failed': openFailedImageDialog,
	'create-written': chooseWrittenStart,
	'create-quick': chooseQuickStart,
	'add-character': openAddCharacterPopup,
	'add-written-panel': openAddWrittenPanelPopup,
};

/**
 * The views that need no action. A check that doesn't run `VIEW_ACTIONS` loops over
 * these: without its dialog, a `*-generating` view is the same page as its plain one.
 */
export const PLAIN_VIEWS = VIEW_NAMES.filter((name) => !VIEW_ACTIONS[name]);

/** Views shown at the narrow width only; the desktop screenshot loop skips them. */
export const NARROW_VIEWS: readonly ViewName[] = ['mobile-panel', 'mobile-panel-generating'];

/** The phone-sized viewport the narrow views open at, unless the test's is narrower. */
const NARROW_VIEWPORT = { width: 390, height: 844 };

/**
 * The views' comics: one in the default image format, one switched to portrait only, and
 * one in the Noir style.
 */
type ComicKind =
	'default' | 'portrait' | 'noir' | 'strip' | 'written' | 'written-with-panel' | 'library';

/** The comic a view of a comic shows, when it isn't the default one. */
const COMIC_KIND_OF_VIEW: Partial<Record<ViewName, ComicKind>> = {
	'panel-single-format': 'portrait',
	'view-noir': 'noir',
	'viewer-strip': 'strip',
	'add-character': 'written',
	'library-group': 'library',
	'add-written-panel': 'written',
	'written-panel': 'written-with-panel',
};

type MadeComic = { context: BrowserContext; comic: ComicRef };

/**
 * A library of three comics made through the UI: two made from each other (a group) and one
 * made on its own. Returns the first, which is the group's first comic (REQ-533).
 */
async function makeGroupedLibrary(page: Page): Promise<ComicRef> {
	const first = await storedComic(page, await createComic(page));
	const createPage = await startFrom(page, first);
	await createPage.submit();
	await expect(page).toHaveURL(COMIC_URL);
	await createComic(page);
	return first;
}

/** Make a complete comic through the UI, in a context of its own that later pages share. */
async function makeComic(
	browser: Browser,
	baseURL: string | undefined,
	kind: ComicKind,
): Promise<MadeComic> {
	const context = await browser.newContext({ baseURL });
	const page = await context.newPage();
	if (kind === 'library') {
		const comic = await makeGroupedLibrary(page);
		await page.close();
		return { context, comic };
	}
	// A comic the user wrote has no images: only its title, characters and the panels they wrote.
	if (kind === 'written' || kind === 'written-with-panel') {
		const scenes = kind === 'written-with-panel' ? [FIRST_SCENE] : [];
		const written = await writeComicWithPanels(page, { scenes });
		await page.close();
		return { context, comic: written };
	}
	if (kind === 'strip') {
		const strip = await makeQuickStrip(page, { url: ARTICLE_URL });
		await page.close();
		return { context, comic: strip };
	}
	const comic = await createCompleteComic(page, kind === 'noir' ? { style: m.styleNoir() } : {});
	if (kind === 'portrait') {
		// The Portrait/Landscape switch on a portrait-only comic (REQ-279-1).
		await setImageFormat(page, comic.id, 'portrait');
	}
	await page.close();
	return { context, comic };
}

/** What making a comic through the UI may take on a slow runner, on top of a test's own time. */
const MAKE_COMIC_TIMEOUT = 30_000;

type OpenViewOptions = {
	/** Runs on the view's page before it navigates, e.g. to record its requests. */
	beforeGoto?: (page: Page) => Promise<void> | void;
};

/**
 * `test` with `openView(name)`: open a view as a user gets there and return its page.
 *
 * A static view opens on the test's own `page`, in a fresh context. A view of a comic
 * opens on a new page in a context the worker shares, where the comic was made through
 * the UI the first time a test needed it (no seeded example). Views only read it, so
 * making it again for every test only repeats ~5 s of the same clicks. The test that
 * makes it gets that time on top of its own. The page gets
 * the test's viewport and colour scheme, and a narrow view a phone-sized viewport.
 */
export const test = base.extend<
	{ openView: (name: ViewName, options?: OpenViewOptions) => Promise<Page> },
	{ madeComic: (kind: ComicKind, onMake?: () => void) => Promise<MadeComic> }
>({
	madeComic: [
		async ({ browser }, use, workerInfo) => {
			const made = new Map<ComicKind, Promise<MadeComic>>();
			await use((kind, onMake) => {
				let comic = made.get(kind);
				if (!comic) {
					onMake?.();
					comic = makeComic(browser, workerInfo.project.use.baseURL, kind);
					// A failed attempt must not fail every later test in the worker.
					comic.catch(() => made.delete(kind));
					made.set(kind, comic);
				}
				return comic;
			});
			await Promise.all(
				[...made.values()].map(async (comic) =>
					(await comic.catch(() => undefined))?.context.close(),
				),
			);
		},
		{ scope: 'worker' },
	],
	openView: async ({ page, madeComic, viewport, colorScheme }, use, testInfo) => {
		const opened: Page[] = [];
		await use(async (name, { beforeGoto } = {}) => {
			let target = page;
			let path: string;
			if (isStaticView(name)) {
				path = PATHS[name];
			} else {
				const kind = COMIC_KIND_OF_VIEW[name] ?? 'default';
				// The test that makes the comic also pays for its clicks: give it their time, so the
				// view's own checks keep the usual budget (a slow runner timed out here).
				const { context, comic } = await madeComic(kind, () =>
					testInfo.setTimeout(testInfo.timeout + MAKE_COMIC_TIMEOUT),
				);
				target = await context.newPage();
				opened.push(target);
				if (viewport) {
					await target.setViewportSize(viewport);
				}
				await target.emulateMedia({ colorScheme: colorScheme ?? 'light' });
				path = COMIC_PATHS[name](comic);
			}
			if (NARROW_VIEWS.includes(name) && (viewport?.width ?? Infinity) > NARROW_VIEWPORT.width) {
				await target.setViewportSize(NARROW_VIEWPORT);
			}
			await beforeGoto?.(target);
			await gotoHydrated(target, path);
			return target;
		});
		await Promise.all(opened.map((view) => view.close()));
	},
});
