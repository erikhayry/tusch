// What a drawing asks for and what comes after it: the request the box, a variant or a kids comic
// makes, whether the AI asks first, and what it checks.
import { Struct } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Command } from 'effect/ui';
import { AskPanelQuestions } from '#lib/features/panels/client/ask-panel-questions.ts';
import type { PanelCheck } from '#lib/features/panels/contracts/panel-review.ts';
import { CreatePanelImage } from '#lib/features/panels/client/create-panel-image.ts';
import { AI_LOOP_DEFAULT, type AiLoop } from '#lib/features/settings/contracts/ai-loop.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	COVER_ID,
	type Comic,
	type ImageFormat,
	type ImageVariant,
	type ResponsivePanelImage,
} from '#lib/types/comic.ts';
import { sceneWithAnswers, withAnswers } from '../panel-answers';
import { panelPlace } from '../selection';
import { panelsNeedingLandscape } from '../needs-image';
import { slotOf } from './slot';
import {
	BRIEF,
	type Drawer,
	PanelImageEvents,
	PanelImageMessage,
	type PanelImageModel,
	type Request,
	type ReviewPart,
} from './model';

export const hasImage = (comic: Comic, panelId: string) =>
	slotOf(comic, panelId)?.image !== undefined;

export const EMPTY_DRAFT = { instructions: '', useCurrentImage: false, photos: [], references: [] };

/** The box, empty, for a panel or the cover: "Redraw current" starts on over an image (#781). */
export const openBox = (comic: Comic, panelId: string, opener: string) => ({
	panelId,
	opener,
	takeFocus: true,
	...EMPTY_DRAFT,
	useCurrentImage: hasImage(comic, panelId),
	photoState: 'none' as const,
	referenceMenu: null,
	step: BRIEF,
});

export type Loop = AsyncResult.AsyncResult<AiLoop, unknown>;

/**
 * Whether the AI reads the brief and asks before it draws (#880): for a panel, never the cover
 * or a kids comic, and only while "Ask before drawing" is on in Settings.
 */
export const asksFirst = (loop: Loop, comic: Comic, panelId: string) =>
	panelId !== COVER_ID &&
	!comic.kids &&
	(AsyncResult.isSuccess(loop) ? loop.value : AI_LOOP_DEFAULT).askBeforeDrawing;

/**
 * Whether the AI checks the image a request made (#881): a whole new image of a panel, never
 * the cover, a kids comic or a version added to an image, and only while "Check after
 * drawing" is on in Settings.
 */
const checksAfter = (loop: Loop, comic: Comic, request: Request) =>
	request.panelId !== COVER_ID &&
	!comic.kids &&
	request.variant === null &&
	(AsyncResult.isSuccess(loop) ? loop.value : AI_LOOP_DEFAULT).checkAfterDrawing;

/**
 * A comic in both formats draws the portrait alone while the AI checks (#882): the landscape
 * is drawn from it once the user approves it, so a portrait they turn down never costs one.
 * With "Check after drawing" off, both are drawn in one request, as before.
 */
export const portraitFirst = (loop: Loop, comic: Comic, request: Request): Request =>
	(comic.imageFormat ?? 'both') === 'both' && checksAfter(loop, comic, request)
		? { ...request, portraitOnly: true }
		: request;

/** What the check after a request is of, or `null` when the request gets none (#881, #882). */
export const reviewPart = (loop: Loop, comic: Comic, request: Request): ReviewPart | null => {
	if (request.variant === 'landscape') {
		// A landscape is drawn from the portrait, and checked against it.
		return checksAfter(loop, comic, { ...request, variant: null }) ? 'landscape' : null;
	}
	if (!checksAfter(loop, comic, request)) {
		return null;
	}
	return request.portraitOnly ? 'portrait' : 'image';
};

/** The landscape of an approved portrait, drawn from it; `brief` is what the portrait was asked with. */
export const landscapeRequest = (panelId: string, brief: string, instructions = ''): Request => ({
	...variantRequest(panelId, 'landscape'),
	instructions,
	...(brief !== '' && { brief }),
});

/** The panels whose portrait, drawn alone here, still waits for approval and its landscape. */
export const waitingPortraits = (model: typeof PanelImageModel.Type, comic: Comic) =>
	panelsNeedingLandscape(comic)
		.map(({ id }) => id)
		.filter((id) => model.waiting.includes(id));

/**
 * Whether a check still has its place: it says something, or is of a portrait that waits for
 * approval; its panel is the one selected and still has an image, and no box or drawing has
 * started meanwhile.
 */
export const showsReview = (
	model: typeof PanelImageModel.Type,
	{ comic, panelId }: { readonly comic: Comic; readonly panelId: string | null },
	review: {
		readonly panelId: string;
		readonly checks: ReadonlyArray<PanelCheck>;
		readonly part: ReviewPart;
	},
) =>
	(review.checks.length > 0 || review.part === 'portrait') &&
	review.panelId === panelId &&
	model.drawer === null &&
	model.request === null &&
	hasImage(comic, review.panelId);
export const VARIANT_ORDER: ReadonlyArray<ImageVariant> = ['portrait', 'landscape'];

export const other = (variant: ImageVariant): ImageVariant =>
	variant === 'portrait' ? 'landscape' : 'portrait';

/** Which variant the stage shows when there are no tabs: the format's, or the one there is. */
export const singleVariant = (format: ImageFormat, image: ResponsivePanelImage | undefined) => {
	const wanted: ImageVariant = format === 'landscape' ? 'landscape' : 'portrait';
	return image && !image[wanted] ? other(wanted) : wanted;
};

/** The variant the stage shows: the picked tab's while there are tabs, else the one there is. */
export const shownVariant = (
	comic: Comic,
	image: ResponsivePanelImage | undefined,
	tab: ImageVariant,
) => {
	const format = comic.imageFormat ?? 'both';
	return format === 'both' && image ? tab : singleVariant(format, image);
};

/**
 * Whether the picture the stage shows is there (#1059): its Redraw says so only then, and with
 * nothing there the same button says Draw. A cover has no tabs: it is there at all.
 */
export const hasShownPicture = (
	comic: Comic,
	image: ResponsivePanelImage | undefined,
	tab: ImageVariant,
) => image?.[shownVariant(comic, image, tab)] !== undefined;

/**
 * Whether the stage shows a panel's Landscape tab with a portrait and no landscape: its Draw
 * then draws the landscape from that portrait (#1057).
 */
export const drawsFromPortrait = (comic: Comic, panelId: string, tab: ImageVariant) => {
	const image = panelPlace(comic, panelId)?.panel.image;
	return (
		shownVariant(comic, image, tab) === 'landscape' &&
		image?.portrait !== undefined &&
		image.landscape === undefined
	);
};

/**
 * The tab a started request leaves shown (#1059): the variant it makes, the portrait when it
 * draws one alone, else the tab as it was. Each place that starts a request emits it, so the
 * bottom bar follows the tab; it mirrors what `startVariant` and `startDrawing` set.
 */
export const tabAfter = (tab: ImageVariant, request: Request): ImageVariant =>
	request.portraitOnly ? 'portrait' : (request.variant ?? tab);

/** What the App is told when a change moves the tab (#1059); nothing when it stays where it was. */
export const tabMoved = (from: ImageVariant, to: ImageVariant) =>
	from === to ? [] : [PanelImageEvents.ShowedTab({ tab: to })];

export const running = (request: Request | null) => request !== null && request.failure === null;

/**
 * What the box asks for: the brief, with the answers picked to the AI's questions written into
 * the instruction, and into the scene where they change it (#880).
 */
export const boxRequest = (comic: Comic, drawer: Drawer, picks: ReadonlyArray<number>): Request => {
	const questions = drawer.step._tag === 'Questions' ? drawer.step.questions : [];
	const scene = sceneWithAnswers(
		panelPlace(comic, drawer.panelId)?.panel.visualDescription ?? '',
		questions,
		picks,
	);
	return {
		...Struct.omit(drawer, ['photoState', 'referenceMenu', 'opener', 'takeFocus', 'step']),
		instructions: withAnswers(drawer.instructions, questions, picks),
		variant: null,
		replaces: hasImage(comic, drawer.panelId),
		failure: null,
		...(scene !== undefined && { scene }),
	};
};

/**
 * How the model starts the box's request: the box closes and the status bar takes over. A
 * portrait drawn alone shows its tab, not the Landscape tab it has nothing on (#1057).
 */
export const startDrawing = (request: Request) => ({
	request: () => request,
	...(request.portraitOnly && { tab: () => 'portrait' as const }),
	drawer: () => null,
	partial: () => null,
	runs: (n: number) => n + 1,
	ready: () => null,
	checked: () => null,
});

/** Ends the AI's reading of the brief, when the box is at that step. */
export const stopReading = (drawer: Drawer | null) =>
	drawer?.step._tag === 'Reading' ? [Command.interrupt(AskPanelQuestions)] : [];

/** A request that makes only the variant an image lacks, from it as it is. */
export const variantRequest = (panelId: string, variant: ImageVariant): Request => ({
	panelId,
	...EMPTY_DRAFT,
	variant,
	replaces: false,
	failure: null,
});

/** How the model starts a variant's request: the box closes and the tab shows the variant. */
export const startVariant = (request: Request) => ({
	request: () => request,
	drawer: () => null,
	partial: () => null,
	tab: () => request.variant ?? ('portrait' as const),
	runs: (n: number) => n + 1,
	ready: () => null,
	checked: () => null,
});

/** The request, with how it ends as this component's messages. */
export const requestImage = (comicId: string, request: Request) =>
	CreatePanelImage.make({
		request: {
			comicId,
			panelId: request.panelId,
			instructions: request.instructions,
			useCurrentImage: request.useCurrentImage,
			variant: request.variant,
			photos: request.photos,
			references: request.references,
			...(request.scene !== undefined && { scene: request.scene }),
			...(request.portraitOnly && { portraitOnly: true }),
		},
	}).pipe(
		Command.match({
			onSuccess: ({ failedVariant }) => PanelImageMessage.Drew({ failedVariant }),
			onFailure: ({ reason, details }) => PanelImageMessage.Failed({ reason, details }),
		}),
		// The new image is in the comic before the card goes, so focus can move to it.
		Command.afterRefetch('10 seconds'),
	);

/** A drawing's words, after "Landscape 2 of 5" while Draw all landscapes runs (#898). */
export const inLandscapes = (model: typeof PanelImageModel.Type, drawing: string) =>
	model.landscapes === null
		? drawing
		: m.drawingLandscapes({
				current: model.landscapes.total - model.landscapes.next.length,
				total: model.landscapes.total,
				drawing,
			});
