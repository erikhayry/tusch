import { chromium, type Locator, type Page } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createBdd, test as base } from 'playwright-bdd';
import type { Locale } from '#lib/features/settings/contracts/language.ts';
import type { Comic } from '#lib/types/comic.ts';
import type { CardRequest } from './activityCard';
import type { Controlled } from './requests';

/** What one step leaves for the next within a scenario; issues add fields as steps need them. */
export type Ctx = {
	/** The panel ids as they were before the first page change, for "the panel that was n". */
	panelsAsMade?: string[];
	/** The sketch each panel showed, to see that it keeps it (#830). */
	sketches?: string[];
	/** The stored pages before a drag, to see that it changed nothing (#829). */
	dragBefore?: { pages: string };
	/** The views "I open each view" opened, by their name in the views registry. */
	views?: string[];
	/** What a check over every view found, by view: an empty list is a pass. */
	findings?: Record<string, string[]>;
	/** What each Tab walk found, by view (REQ-037, REQ-038). */
	walk?: { unreached: Record<string, string[]>; unmarked: Record<string, string[]> };
	/** What a Tab walk through the canvas reached, in order, and what it found amiss (#796). */
	canvasWalk?: { reached: string[]; issues: string[] };
	/** Page 1's place and width on the canvas before a drag or a zoom (#797). */
	canvasBefore?: { x: number; width: number };
	/** The answers a scenario got from the API, by path. */
	answers?: { path: string; method: string; status: number; json: boolean; listed: boolean }[];
	/** The key a scenario typed on Settings. */
	key?: string;
	/** Whether the models dialog opened after a key was saved in the first run (REQ-234-3). */
	modelsDialogOpened?: boolean;
	/** The Settings group a scenario last chose in, for "I choose … there". */
	group?: 'Language' | 'Appearance' | 'Provider';
	/** The comic "a script made a comic through the generation API" made. */
	comic?: Comic;
	/** Lets the app's code through, held back while the first frame shows (#834). */
	releaseCode?: () => void;
	/** The place a drag is held over, for "that slot is outlined". */
	hovered?: string;
	/** How many images a screen reader reached on a page of the canvas (#902). */
	heard?: number;
	/** Set once "this browser can't save any more": the steps then don't wait for a write (#1077). */
	cannotSave?: boolean;
	/** The comics as stored when this browser stopped saving, and the image files then (#1077). */
	keptStored?: { comics: string; files: string[] };
	/** The address of the comic "I made a comic …" made through the UI. */
	comicUrl?: string;
	emptyPage?: number;
	/** Where a tile's cover was in the Library before its comic was opened (#832). */
	coverBefore?: { left: number; top: number; width: number; height: number };
	/** The characters a scenario started a kids comic with (#754). */
	kidsCharacters?: ReadonlyArray<{ name: string; look: string }>;
	/** Every POST the app sent to the comics API, by path (#756). */
	comicRequests?: string[];
	/** The kids picture a scenario drew first, by its stored file (#757). */
	firstPicture?: string | undefined;
	/** The addresses of the comics "I made two comics …" made, in order. */
	comicUrls?: string[];
	/** Their titles as stored, kept before a step deletes one (REQ-533-4). */
	titles?: string[];
	/** Where the header was after scrolling to the bottom, at each width (REQ-539-1). */
	headers?: { width: number; top: number; scrolled: number }[];
	/** A panel's captions and line texts before a scenario edited them (REQ-019, REQ-020). */
	panelText?: { captions: ReadonlyArray<string>; lines: ReadonlyArray<string> };
	/** The page a scenario was on before it added a panel (REQ-237-1). */
	openedAt?: string;
	/** A deleted panel's id and its image files (REQ-323-5). */
	deleted?: string;
	pictureFiles?: string[];
	/** The title a comic had before a scenario changed it. */
	originalTitle?: string;
	/** A box look a scenario checked on the canvas, to check again in the Reader (#806). */
	boxLook?: { which: string; word: string; rest: string };
	/** The language a scenario chose, when not English. */
	locale?: Locale;
	/** The widths "… on a 320 px wide screen, then on a … px wide screen" names. */
	widths?: number[];
	/** The kind New comic was opened on, for the style cards (#1090). */
	styleKind?: string;
	/** The source field's example in each language, and whether it fit (REQ-470-1). */
	examples?: { placeholder: string; fits: boolean }[];
	/** The requests a scenario sent to make a comic. */
	sent?: string[];
	/** The field "I submit … on …" submitted. */
	field?: 'story' | 'key';
	/** The API request a scenario holds or fails, and what the browser sent through it. */
	requests?: Controlled;
	/** The requests for a long comic's later parts, after the first 20 panels (#1074). */
	partRequests?: Controlled;
	/** The requests that ask the AI what it would ask before a drawing (#880). */
	questionRequests?: Controlled;
	/** The requests that ask the AI about a story before it writes the comic (#884). */
	storyRequests?: Controlled;
	/** The requests that ask the AI for a comic's outline (#885). */
	outlineRequests?: Controlled;
	/** The requests that ask the AI to check a written comic's story (#886). */
	checkRequests?: Controlled;
	/** The requests that ask the AI to check an image it drew (#881). */
	reviewRequests?: Controlled;
	/** A panel's image files before it is redrawn (#802). */
	panelFilesBefore?: string[];
	/** The photo requests sent ahead of the panel image request. */
	photoRequests?: Controlled;
	/** How many comics the library held before a request that should make none. */
	comicsBefore?: number;
	/** The number of the panel a quick strip made without an image (REQ-583-4). */
	missingPanel?: number;
	/** Whose activity card a scenario watches: making a comic, or checking a key. */
	card?: CardRequest;
	/** What the exploring robot ended with: its exit code, its output and its trace (REQ-383-1). */
	exploration?: { code: number | null; output: string; trace: string };
	/** What a scenario typed into the request it started: a source, a key or instructions. */
	typed?: string;
	/** The answer to an AI's question a scenario pressed last (#1020). */
	answer?: string;
	/** Each description a scenario tried, and what the composer said to it (REQ-97-2, REQ-602-2). */
	tries?: { text: string; message: string; sent: number; onComposer: boolean }[];
	/** Whether "Describe your style" still showed after a preset was chosen again (REQ-97-1). */
	customStyleShown?: boolean;
	/** The saved style's description, as stored. */
	savedStyle?: { name: string; description: string };
	/** What was stored before a step changed it, for "… is as it was" and "… the same". */
	before?: unknown;
	/** The button a scenario pressed to ask for a removal, which Cancel gives focus back to (REQ-1079-3). */
	asked?: Locator;
	/** The address a dialog was opened from, to come back to (#807). */
	openedFrom?: string;
	/** The character a scenario chose in the Cast tab, by name (#807). */
	character?: string;
	/** The panel a scenario asked an image for, as it was stored before. */
	panelBefore?: Comic['panels'][number];
	/** The image files in this browser before a step, and those of each image panel 1 had. */
	filesBefore?: string[];
	/** A picture file nothing refers to, written by a scenario (#1100). */
	loose?: string;
	imageFiles?: string[][];
	/** The reference a scenario chose: whose, and the base64 of its full-body crop (REQ-100-2). */
	reference?: { characterId: string; name: string; full: string };
	/** The size of the picture a scenario chose, in bytes (REQ-354-6). */
	pictureBytes?: number;
	/** The API requests the browser sent since a step started listening (REQ-584-5). */
	apiCalls?: string[];
	/** The cover the comic was made with, and the first one a scenario made. */
	covers?: { original?: Comic['cover']; firstMade?: Comic['cover'] };
	/** The comic file a scenario exported, or the one it will import. */
	exported?: ComicFile;
	/** The comic left whole in a backup that has a damaged one (#1081). */
	survivor?: Comic;
	importFile?: { name: string; mimeType: string; buffer: Buffer };
	/** The id of the character image whose file a scenario lost (REQ-90-3). */
	lost?: string;
	/** "Another browser": its own context, with none of this one's storage (REQ-493-1). */
	another?: Page;
	/** Where a failure shows, when it isn't the activity card of `card` (#1056). */
	failure?: Locator;
	/** The addresses the page went to since a new key was sent from a failure (#1056). */
	visited?: string[];
};

/** A saved comic file: its name, and the envelope it holds. */
export type ComicFile = {
	readonly name: string;
	readonly json: { format: string; version: number; comic: Comic };
};

/** The `test` every scenario runs with; playwright-bdd's generated tests import it. */
export const test = base.extend<{ ctx: Ctx; installed: Page }>({
	// Playwright reads the fixtures a fixture needs from this pattern; `ctx` needs none.
	// eslint-disable-next-line no-empty-pattern
	ctx: async ({}, use) => {
		await use({});
	},
	/**
	 * Tusch installed: a page in a real app window, on a phone's screen. Only the full Chromium
	 * opens one, and its pages match `display-mode: standalone`, which can't be emulated.
	 */
	installed: async ({ baseURL }, use) => {
		const profile = await mkdtemp(path.join(tmpdir(), 'tusch-installed-'));
		const context = await chromium.launchPersistentContext(profile, {
			channel: 'chromium',
			...(baseURL === undefined ? {} : { baseURL }),
			viewport: { width: 402, height: 874 },
			// As sharp as the phone's own launch picture, to compare with it (#834).
			deviceScaleFactor: 3,
			// A file of the app's address with none of its code, for a scenario to start from.
			args: [`--app=${baseURL}/robots.txt`],
		});
		const page = context.pages()[0] ?? (await context.newPage());
		await use(page);
		await context.close();
		await rm(profile, { recursive: true, force: true });
	},
});

// Steps import these, never playwright-bdd itself, so they get the fixtures above.
export const { Given, When, Then } = createBdd(test);
