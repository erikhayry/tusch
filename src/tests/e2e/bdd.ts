import type { Comic } from '#lib/types/index.ts';
import type { Mark } from '../../routes/(local)/comic/[id]/test/utils/cropFix';
import { mergeTests, type Page } from '@playwright/test';
import { createBdd, test as base } from 'playwright-bdd';
import { test as viewsTest } from './views';

/** A finished Bombadil run (steps/explore.ts): its exit code, output and trace file. */
type Exploration = { code: number | null; output: string; trace: string };

/** What one step leaves for the next within a scenario. */
export type Ctx = {
	comic?: Comic;
	exploration?: Exploration;
	/** Bodies of the create-panel-image requests sent so far (steps/attachPhoto.ts). */
	requestBodies?: string[];
	/** Bodies of the create-panel requests sent so far (steps/addPanel.ts). */
	createPanelBodies?: string[];
	/** Size in bytes of the photo file the user attached. */
	photoSize?: number;
	/** The "Export comic data" file a step saved (steps/importComic.ts): its name and parsed JSON. */
	exported?: { fileName: string; json: unknown };
	/** The file "I import …" chooses; left out, it is the exported one. */
	importFile?: { name: string; mimeType: string; buffer: Buffer };
	/** A second browser (its own storage) the scenario imports into. */
	another?: Page;
	/** The page the last "I open it" step landed on, for the steps that read it. */
	opened?: Page;
	/** The body of the create-panel-image request the last step sent, and the crop it chose. */
	panelImageRequest?: { body: string; reference?: { characterId: string; full: string } };
	/** The text of the .html file the last download saved (steps/viewerContent.ts). */
	downloadedHtml?: string;
	/** A page other than the test's own, e.g. a downloaded comic opened offline. */
	reader?: Page;
	/** Each page a step landed on (language.ts): its path and `<html lang>`. */
	landed?: { path: string; lang: string | null }[];
	/** The crop files of a panel image, read before it is removed (panelImage.ts). */
	cropFiles?: string[];
	/** Whether each page of "the colour scheme follows my system" was dark in a light, then a dark scheme. */
	schemes?: { light: boolean; dark: boolean }[];
	/** Whether the page was dark when the theme menu opened. */
	darkBefore?: boolean;
	/** Whether a downloaded file had a "Theme" button. */
	hasThemeMenu?: boolean;
	/** The header's top edge and the scroll after a step scrolled a page at each width (steps/header.ts). */
	headers?: { width: number; top: number; bottom: number; scrolled: number }[];
	/** Each control Shift+Tab reached: its gap below the header and below it to the screen's end (steps/header.ts). */
	reached?: { label: string; headerTop: number; gap: number; below: number }[];
	/** Whether each page of "installed on a phone" (steps/pwa.ts) kept clear of the notch and home bar. */
	clearance?: { where: string; checked: number; offenders: string[] }[];
	/** Whether the page background reached the screen's edges on each page (steps/pwa.ts). */
	fills?: { where: string; fills: boolean }[];
	/** Each bottom bar's findings per orientation (steps/pwa.ts): what is not filled, what is not clear. */
	bottomBars?: { where: string; unfilled: string[]; hidden: string[]; checked: string[] }[];
	/** The theme-color meta's content and the header's background, each time a step read them. */
	bars?: { bar: string; page: string }[];
	/** Crops and files a step read before an action, to compare with after it (coverAndCharacters.ts). */
	cropsBefore?: unknown[];
	filesBefore?: string[];
	/** The crop dialog's marks before a crop fix (coverAndCharacters.ts). */
	marksBefore?: Mark[];
	/** The panel a step works on, and its texts before the step changed them (steps/panelText.ts). */
	panelId?: string;
	textsBefore?: { captions: string[]; lines: string[] };
	/** Uncaught page errors a step recorded (steps/coverVariants.ts). */
	errors?: Error[];
	/** The page a step started on (steps/panelList.ts). */
	url?: string;
	/** The number of the panel a step opened (steps/panelList.ts). */
	openedPanel?: number;
	/** The panel titles before a step changed the list (steps/panelList.ts). */
	panelTitles?: string[];
	/** The link names the panel list should show (steps/panelList.ts). */
	expectedLinks?: string[];
	/** The comic opened in print media, in the viewer or its downloaded file (steps/viewerChrome.ts). */
	printed?: Page;
	/** Lets a held AI request through (steps/cover.ts). */
	release?: () => void;
	/** The files of each image a panel had, and of the cover (steps/files.ts). */
	imageFiles?: string[][];
	coverFiles?: string[];
	/** Whether the models dialog opened after a key was saved (settings/test/steps/key.ts). */
	dialogOpened?: boolean;
	/** The size of the image the user uploaded, the panel image before it, and the files it added (steps/uploadImage.ts). */
	upload?: { width: number; height: number };
	panelImageBefore?: unknown;
	uploadedFiles?: string[];
	replacedHeads?: string[];
	/** Requests to the app that were not page navigations (steps/uploadImage.ts). */
	serverRequests?: string[];
	/** The views a step opened with `openView`, and what each requested (steps/headerChecks.ts). */
	views?: { name: string; page: Page; requests: { url: string; type: string }[] }[];
	/** How many comics were stored before a step started one (steps/creating.ts). */
	comicsBefore?: number;
	/** How many panel image requests a quick strip scenario made fail (steps/quickStrip.ts). */
	failedPanelRequests?: number;
	/** For each generation after a comic's instructions got a failing marker: did its error show? */
	generationErrors?: boolean[];
	/** The held requests the browser aborted, and the confirm prompts it showed. */
	aborted?: string[];
	prompts?: string[];
	/** The comic's stored cover, as stored, before the first generation and after each one. */
	covers?: unknown[];
	/** Body of the last create-cover-image request. */
	coverRequest?: string;
	/** Requests a step made fail (steps/progressErrors.ts): their bodies, and the error they show. */
	failed?: { bodies: string[]; message: string };
	/** The add panel, fix crop or check key run in progress: what it started from (quickGenerations.ts). */
	quick?: { kind: 'panel' | 'crop' | 'key'; before: string };
	/** What the user typed to start a generation, to see it sent again (steps/progressErrors.ts). */
	typedText?: string;
	/** A panel's stored image before a generation, to see it kept (steps/progressErrors.ts). */
	panelImage?: unknown;
	/** What the AI-failure scenarios asked for (steps/aiFailures.ts), e.g. "a panel image". */
	requested?: string;
	/** The page's URL, stored files and comic count before an AI request that must save nothing. */
	unusable?: { url: string; files: string[]; comics: number };
	/** The events the Sentry stub got, as JSON text. */
	sentryEvents?: string;
	/** Whether the create page's back link sat above its heading at each width (createForm.ts). */
	backLinkAbove?: boolean[];
	/** How many characters the last "I type and paste a story" step left in the story field. */
	storyLength?: number;
	/** The field the last "I submit … on …" step got rejected (createForm.ts). */
	rejectedField?: 'story' | 'key';
	/** The source URL field's placeholder in each language, and whether it fit (sourceUrl.ts). */
	sourceUrlExamples?: { placeholder: string; fits: boolean }[];
	/** The style cards' boxes and the form's edges at each width a step opened (styleCards.ts). */
	styleGrids?: {
		container: { x: number; right: number };
		cards: { x: number; right: number; y: number; width: number }[];
		/** Each card's picture and name, in card order; the Custom card has no picture. */
		swatches: SwatchBox[];
	}[];
	/** Whether "I choose the \"Custom\" comic style" ran (steps/stickyBar.ts). */
	customChosen?: boolean;
	/** The widths the last "I open … on a N px wide screen, then on a M px wide screen" step used. */
	screenWidths?: number[];
	/** Each control a Tab walk reached, its box and the sticky bar's, at each width (steps/stickyBar.ts). */
	tabStops?: {
		width: number;
		stops: {
			name: string;
			inBar: boolean;
			top: number;
			bottom: number;
			barTop: number;
			viewport: number;
		}[];
	}[];
	/** What a "Custom" style scenario typed, and the create-comic request body it sent (steps/customStyle.ts). */
	customStyle?: { typed: string; shownAfterAnime: boolean; body: string };
	/** What a generate-style scenario typed and the description it left in the form (steps/generateStyle.ts). */
	releaseGenerating?: () => void;
	generateRequests?: string[];
	pictureBefore?: string | null;
	generatedStyle?: { words: string; description: string };
	/** The label text of the card "Save style" added (steps/savedStyles.ts). */
	savedStyleCard?: string;
	/** One row per description "I try to make a comic …" sent: its length and what the form said. */
	descriptionTries?: { length: number; message: string; posted: boolean; onCreatePage: boolean }[];
	/** The image requests (cover, panel image) a step made: the action and its raw body. */
	imageRequests?: { action: string; body: string }[];
	/** The comic a "new comic with its characters" step made (steps/fromComic.ts). */
	newComic?: Comic;
	/** Every comic a group scenario made, in the order they were made (steps/comicGroups.ts). */
	madeComics?: Comic[];
	/** The body of the create-comic request the last such step sent. */
	createComicBody?: string;
	/** Whether each close of the add-character dialog shut it and gave focus back (steps/addCharacter.ts). */
	dialogRounds?: { closed: boolean; focusBack: boolean }[];
	/** The global instructions a step saved. */
	globalInstructions?: string;
};

/** A style card's picture and name as measured in the browser (steps/styleCards.ts). */
export type SwatchBox = {
	hasImage: boolean;
	src: string | null;
	alt: string | null;
	loading: string | null;
	width: string | null;
	height: string | null;
	fit: string;
	imageWidth: number;
	imageHeight: number;
	imageTop: number;
	nameTop: number;
	cardInnerWidth: number;
};

/**
 * The `test` every scenario runs with; playwright-bdd's generated tests import it. It has
 * `openView` from views.ts, so a scenario can check every view as the plain view checks do.
 */
export const test = mergeTests(
	base.extend<{ ctx: Ctx }>({
		// Playwright reads the fixtures a fixture needs from this pattern; `ctx` needs none.
		// eslint-disable-next-line no-empty-pattern
		ctx: async ({}, use) => {
			await use({});
		},
	}),
	viewsTest,
);

export const { Given, When, Then } = createBdd(test);

/** The comic an earlier step made; a step that needs it fails clearly without it. */
export function comicFrom(ctx: Ctx): Comic {
	if (!ctx.comic) {
		throw new Error('No comic yet: start the scenario with "Given I made a comic …"');
	}
	return ctx.comic;
}
