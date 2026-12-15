import { m } from '#lib/paraglide/messages.js';
import { KEY_COOKIE_NAME } from '#lib/utils/cookies.ts';
import { expect, type Page } from '@playwright/test';
import { CreatePage as SettingsPage } from '../../routes/settings/test/utils/createPage';
import {
	activateVisible,
	cropOf,
	fixButton,
	openCropDialog,
	storedCrops,
} from '../../routes/(local)/comic/[id]/test/utils/cropFix';
import { addPanelThroughPopup } from './addPanel';
import { comicFrom, type Ctx } from './bdd';
import { generatePanelImage, storedComic } from './createdComic';
import { holdImageRequestsForever } from './generatingOverlay';
import { gotoHydrated } from './gotoHydrated';
import { failRequests } from './stubbedFailure';

// Not CREATE_IMAGE_REQUEST: that matches `create-panel-image` and this one is `create-panel`.
const CREATE_PANEL_REQUEST = /\?\/create-panel$/;
const FIX_CROP_REQUEST = /\?\/fix-character-crop/;
const SAVE_KEY_REQUEST = /\?\/byok/;

/** The three generations that run in a progress dialog and fit "under a minute" (#449). */
const KINDS = {
	panel: {
		request: CREATE_PANEL_REQUEST,
		title: () => m.addingPanelTitle(),
		progress: () => m.addingPanelProgress(),
		announcement: () => m.addingPanelAnnouncement(),
		failedTitle: () => m.generationFailedPanelTitle(),
	},
	crop: {
		request: FIX_CROP_REQUEST,
		title: () => m.fixingCropTitle(),
		progress: () => m.fixingCropProgress(),
		announcement: () => m.fixingCropAnnouncement(),
		failedTitle: () => m.generationFailedCropTitle(),
	},
	key: {
		request: SAVE_KEY_REQUEST,
		title: () => m.checkingKeyTitle(),
		progress: () => m.checkingKeyProgress(),
		announcement: () => m.checkingKeyAnnouncement(),
		failedTitle: () => m.generationFailedKeyTitle(),
	},
};

type Kind = keyof typeof KINDS;

/** The starts the scenarios name, as one step pattern (`When I <start> while …`). */
export const START_PATTERN =
	String.raw`add a panel after panel 1(?: with the instruction "[^"]*")?` +
	String.raw`|fix the first character's crop for panel 1` +
	String.raw`|save the key "[^"]*" on Settings`;

/** How the AI answers: not at all (until the browser aborts), with an error, or an error once. */
export type Answer = 'hold' | 'fail' | 'failFirst';

export const kindOf = (ctx: Ctx): Kind => ctx.quick?.kind ?? 'panel';
export const progressTitle = (kind: Kind) => KINDS[kind].title();
export const progressName = (kind: Kind) => KINDS[kind].progress();
export const announcementOf = (kind: Kind) => KINDS[kind].announcement();
export const failedTitleOf = (kind: Kind) => KINDS[kind].failedTitle();

/** The progress dialog of the run in `ctx` (or the failure dialog it turns into). */
export const quickDialog = (page: Page, ctx: Ctx) =>
	page.getByRole('dialog', { name: progressTitle(kindOf(ctx)) });

/** What the run changes if it succeeds, as text: compared before and after to see "nothing changed". */
async function snapshot(page: Page, ctx: Ctx, kind: Kind): Promise<string> {
	if (kind === 'key') {
		const cookie = (await page.context().cookies()).find(({ name }) => name === KEY_COOKIE_NAME);
		return cookie?.value ?? '';
	}
	const comic = comicFrom(ctx);
	if (kind === 'panel') {
		return JSON.stringify((await storedComic(page, comic.id)).panels.map(({ id }) => id));
	}
	return JSON.stringify(await storedCrops(page, cropOf(comic)));
}

export async function expectUnchanged(page: Page, ctx: Ctx) {
	const run = ctx.quick;
	expect(run).toBeDefined();
	expect(await snapshot(page, ctx, run?.kind ?? 'panel')).toBe(run?.before);
}

async function prepare(page: Page, ctx: Ctx, kind: Kind, answer: Answer) {
	const { request } = KINDS[kind];
	if (answer === 'hold') {
		ctx.aborted = await holdImageRequestsForever(page, request);
	} else if (answer === 'fail') {
		await failRequests(page, ctx, request);
	} else {
		await failRequests(page, ctx, request, { failTimes: 1, holdRest: true });
	}
}

/** Press the button that starts the generation, as a user does, once the AI is set up to answer. */
export async function startQuick(page: Page, ctx: Ctx, start: string, answer: Answer) {
	const quoted = [...start.matchAll(/"([^"]*)"/g)].map((found) => found[1] ?? '');
	const comic = comicFrom(ctx);
	const [panel] = comic.panels;
	if (!panel) {
		throw new Error(`comic ${comic.id} has no panel`);
	}
	if (start.startsWith('add a panel')) {
		const [instruction] = quoted;
		ctx.typedText = instruction;
		await gotoHydrated(page, `/comic/${comic.id}/${panel.id}`);
		ctx.quick = { kind: 'panel', before: await snapshot(page, ctx, 'panel') };
		await prepare(page, ctx, 'panel', answer);
		await addPanelThroughPopup(
			page,
			page.getByRole('button', { name: m.addPanelAfter({ number: 1 }), exact: true }),
			instruction,
		);
	} else if (start.startsWith('fix the first')) {
		const crop = cropOf(comic);
		// A real user fixes a crop of a panel that has an image; the comic they made has none yet.
		if (!(await storedComic(page, comic.id)).panels[0]?.image) {
			await generatePanelImage(page, comic.id, panel.id);
		}
		await gotoHydrated(page, `/comic/${comic.id}`);
		ctx.quick = { kind: 'crop', before: await snapshot(page, ctx, 'crop') };
		await prepare(page, ctx, 'crop', answer);
		await openCropDialog(page, crop);
		await activateVisible(page, fixButton(page, crop));
	} else {
		const [key] = quoted;
		ctx.typedText = key;
		const settings = await new SettingsPage(page).goto();
		ctx.quick = { kind: 'key', before: await snapshot(page, ctx, 'key') };
		await prepare(page, ctx, 'key', answer);
		await settings.submit(key);
	}
	const kind = kindOf(ctx);
	await expect(
		page.getByRole('dialog', {
			name: answer === 'hold' ? progressTitle(kind) : failedTitleOf(kind),
		}),
	).toBeVisible();
}
