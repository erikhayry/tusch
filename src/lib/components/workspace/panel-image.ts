import { Effect, Layer, Schema, Struct } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, Mount, UiSchema, type View } from 'effect/ui';
import { Html, HtmlCommand, HtmlSubscription } from 'effect/ui/html';
import { FileDrop, makeTabs, Menu, Popover, Separator, Switch, Toaster } from 'effect/ui/kit';
import { Check, X } from 'lucide';
import {
	type GenerationFailureReason,
	GenerationFailureReasonSchema,
} from '#lib/features/comics/client/generation-failure.ts';
import { ApprovePanelImage } from '#lib/features/panels/client/approve-panel-image.ts';
import { AskPanelQuestions } from '#lib/features/panels/client/ask-panel-questions.ts';
import { ReviewPanelImage } from '#lib/features/panels/client/review-panel-image.ts';
import { type PanelCheck, PanelCheckSchema } from '#lib/features/panels/contracts/panel-review.ts';
import { CreatePanelImage } from '#lib/features/panels/client/create-panel-image.ts';
import {
	type PanelQuestion,
	PanelQuestionSchema,
	PanelQuestionsResultSchema,
} from '#lib/features/panels/contracts/panel-questions.ts';
import { GetAiLoop } from '#lib/features/settings/client/ai-loop.ts';
import { QuestionList } from '../questions/question-list';
import { AI_LOOP_DEFAULT, type AiLoop } from '#lib/features/settings/contracts/ai-loop.ts';
import { PANEL_PHOTO_MAX } from '#lib/features/panels/contracts/create-panel-image.ts';
import { PreparePhoto } from '#lib/features/panels/client/prepare-photo.ts';
import { RemovePanelImage } from '#lib/features/panels/client/remove-panel-image.ts';
import { KeepPanelImage } from '#lib/features/panels/client/keep-panel-image.ts';
import { RestorePanelImage } from '#lib/features/panels/client/restore-panel-image.ts';
import {
	UploadFailureReasonSchema,
	UploadPanelImage,
	type UploadFailureReason,
} from '#lib/features/panels/client/upload-panel-image.ts';
import { countWords, WORDS_TO_DRAW } from '#lib/features/comics/story-words.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	COVER_ID,
	type Comic,
	ComicSchema,
	type ImageFormat,
	type ImageVariant,
	type Panel,
	ImageVariantSchema,
	type ResponsivePanelImage,
} from '#lib/types/comic.ts';
import { ActivityCard } from '../activity-card/activity-card';
import { FAILURES } from '../activity-card/failures';
import { confirmDialog } from '../confirm-dialog/confirm-dialog';
import { PreferencesNoDeps } from '../preferences/preferences';
import { OfferRestore, withRestoreToast } from '../restore-toast/restore-toast';
import { StoredImage } from '../stored-image/stored-image';
import { referenceChoices } from './cast';
import { briefLabel, canvasAnchorId, DRAW_BUTTON_ID, panelPlace } from './selection';
import { hasOutOfDateLandscape, panelsNeedingLandscape } from './needs-image';
import { icon } from '../icon/icon';
import { STAGE_IMAGE, stageImage } from './stage-image';
import cardStyles from '../activity-card/activity-card.module.css';
import { RevealStage } from './reveal-stage';
import styles from './workspace.module.css';
import kit from '../kit/controls.module.css';

/** What the user asks for in the Generate drawer. */
const DraftFields = {
	instructions: Schema.String,
	useCurrentImage: Schema.Boolean,
	/** Photos attached for this request only, as data URLs, at most PANEL_PHOTO_MAX (REQ-354, REQ-551). */
	photos: Schema.Array(Schema.String),
	/** The crop chosen for each character's reference; a character left off has none (REQ-100-2). */
	references: Schema.Array(Schema.Struct({ characterId: Schema.String, imageId: Schema.String })),
};

/** The file types Upload and "Attach a photo" take (REQ-584-7, REQ-354-7). */
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

/**
 * What a check is of (#882): a whole image, the portrait a comic in both formats draws alone,
 * or the landscape drawn from that portrait once it is approved.
 */
const ReviewPartSchema = Schema.Literals(['image', 'portrait', 'landscape']);
type ReviewPart = typeof ReviewPartSchema.Type;

/**
 * Where the box is on its way to a drawing (#880): the brief, the AI reading it, or the
 * questions it asks, each with the answer picked. The first answer is its recommendation.
 * After a drawing it comes back as the AI's check of the new image (#881).
 */
const StepSchema = Schema.TaggedUnion({
	Brief: {},
	/** `framing`: it reads the approved portrait, for the one question before its landscape (#882). */
	Reading: { framing: Schema.Boolean },
	Questions: {
		plan: Schema.String,
		questions: Schema.Array(PanelQuestionSchema),
		picks: Schema.Array(Schema.Number),
		framing: Schema.Boolean,
	},
	Review: { checks: Schema.Array(PanelCheckSchema), part: ReviewPartSchema },
});
type Step = typeof StepSchema.Type;
const BRIEF: Step = { _tag: 'Brief' };

const FailureSchema = Schema.Struct({
	reason: GenerationFailureReasonSchema,
	details: Schema.NullOr(Schema.String),
});

/** The comic's panel image request: running, or why it failed, with what was asked. */
const RequestSchema = Schema.Struct({
	panelId: Schema.String,
	...DraftFields,
	/** Set when the request makes only the variant the image lacks (REQ-279-1). */
	variant: Schema.NullOr(ImageVariantSchema),
	/** Set when it replaces an image, which can then be restored (REQ-048). */
	replaces: Schema.Boolean,
	failure: Schema.NullOr(FailureSchema),
	/** The scene as the answers to the AI's questions left it, kept as the drawing starts (#880). */
	scene: Schema.optionalKey(Schema.String),
	/** A comic in both formats draws the portrait alone; its landscape waits for approval (#882). */
	portraitOnly: Schema.optionalKey(Schema.Boolean),
	/** What the portrait was asked with, for the check of the landscape drawn from it (#882). */
	brief: Schema.optionalKey(Schema.String),
});
type Request = typeof RequestSchema.Type;

/** The AI's check of a panel's new image, with the references the image was drawn with (#881). */
const ReviewFields = {
	panelId: Schema.String,
	references: DraftFields.references,
	checks: Schema.Array(PanelCheckSchema),
	/** What the image, or the portrait a landscape came from, was asked with (#882). */
	instructions: Schema.String,
	part: ReviewPartSchema,
};

export const PanelImageMessage = UiSchema.TaggedEnum({
	AskedFocusControls: {},
	ChangedWide: { wide: Schema.Boolean },
	ToggledDrawer: {},
	ClosedDrawer: {},
	ChangedInstructions: { text: Schema.String },
	ToggledCurrentImage: {},
	Submitted: {},
	/** The AI read the brief (#880): its plan and what it asks, or nothing to ask. */
	GotQuestions: PanelQuestionsResultSchema.fields,
	BoxClosed: {},
	PickedAnswer: { question: Schema.Number, answer: Schema.Number },
	SkippedQuestions: {},
	WentBackToBrief: {},
	/** The AI looked at the image a drawing made (#881); no checks is nothing to report. */
	GotReview: ReviewFields,
	/** The check opens; `still` says focus is where the drawing left it, so the check takes it. */
	SettledReview: { ...ReviewFields, still: Schema.Boolean },
	/** A press outside the box or the check: it goes, and focus stays where the press put it. */
	PressedOutside: {},
	PressedFix: {},
	PressedApprove: {},
	Approved: {},
	FailedApprove: { panelId: Schema.String },
	PressedRedrawInstead: {},
	/** Approve all, in the status bar: every portrait that waits gets its landscape (#882). */
	PressedApproveAll: {},
	DismissedWaiting: {},
	/** Draw my picture, in a kids comic: drawn from the child's words alone (#755). */
	RequestedDrawing: {},
	/** Talk to the AI, in a kids comic (#757): what the child types, a tip, Redraw my picture. */
	ChangedTalk: { text: Schema.String },
	PickedTip: { starter: Schema.String },
	RequestedRedraw: {},
	/** Keep the new one, after a kids redraw; Go back to the last one is PressedRestore. */
	PressedKeep: { panelId: Schema.String },
	Kept: {},
	FailedKeep: {},
	PickedPhoto: { files: Schema.Array(Schema.instanceOf(File)) },
	RejectedPhoto: {},
	PreparedPhotos: { dataUrls: Schema.Array(Schema.String) },
	FailedPhoto: {},
	RemovedPhoto: { index: Schema.Number },
	OpenedReferences: { characterId: Schema.String },
	ClosedReferences: {},
	/** `imageId` is a crop's id, or `NO_REFERENCE` to turn the chip off. */
	PickedReference: { characterId: Schema.String, imageId: Schema.String },
	PickedUpload: { file: Schema.instanceOf(File) },
	RejectedUpload: {},
	Uploaded: { variant: ImageVariantSchema },
	FailedUpload: { reason: UploadFailureReasonSchema },
	PickedVariant: { variant: ImageVariantSchema },
	CreatedVariant: { variant: ImageVariantSchema },
	/** Draw all landscapes, from Cover and settings (#898). */
	AskedLandscapes: {},
	Drew: { failedVariant: Schema.NullOr(ImageVariantSchema) },
	/** A drawing ended; `still` says focus is where the drawing left it (#804). */
	SettledDrawing: { panelId: Schema.String, still: Schema.Boolean },
	Failed: FailureSchema.fields,
	Cancelled: {},
	TriedAgain: {},
	ClosedFailure: {},
	AskedRemove: { variant: Schema.NullOr(ImageVariantSchema) },
	CancelledRemove: {},
	ConfirmedRemove: {},
	Removed: {},
	FailedRemove: {},
	PressedRestore: { panelId: Schema.String },
	Restored: {},
	FailedRestore: {},
	DismissedOffer: {},
});

type PanelImageMessage = typeof PanelImageMessage.Type;

/** Which panel is being drawn, for the storyboard (REQ-301-4); `null` once none is. */
export const PanelImageEvents = UiSchema.TaggedEnum({
	Drawing: { panelId: Schema.NullOr(Schema.String) },
});

const PanelImageModel = Schema.Struct({
	/** The drawer, open for one panel, with what is typed in it and how its photo is doing. */
	drawer: Schema.NullOr(
		Schema.Struct({
			panelId: Schema.String,
			/** The id of the button that opened it, which gets focus back (#802). */
			opener: Schema.String,
			/** Whether it takes focus as it opens; not when it comes back after a failure. */
			takeFocus: Schema.Boolean,
			...DraftFields,
			photoState: Schema.Literals(['none', 'preparing', 'refused']),
			/** The character whose reference menu is open. */
			referenceMenu: Schema.NullOr(Schema.String),
			step: StepSchema,
		}),
	),
	/** An upload running on a panel, and the last one that failed and why (REQ-584). */
	uploading: Schema.NullOr(Schema.Struct({ panelId: Schema.String, replaces: Schema.Boolean })),
	uploadError: Schema.NullOr(
		Schema.Struct({ panelId: Schema.String, reason: UploadFailureReasonSchema }),
	),
	request: Schema.NullOr(RequestSchema),
	/** How many requests have started: the activity card's key, so each starts at 0:00. */
	runs: Schema.Number,
	/** The variant tab picked, when the format asks for both (REQ-103-4). */
	tab: ImageVariantSchema,
	/** The variant the last request couldn't make, on its panel, until the next one (REQ-103-3). */
	partial: Schema.NullOr(Schema.Struct({ panelId: Schema.String, variant: ImageVariantSchema })),
	/** The variant, or with `null` the whole image, a removal asks about, then removes. */
	removing: Schema.NullOr(
		Schema.Struct({
			panelId: Schema.String,
			variant: Schema.NullOr(ImageVariantSchema),
			confirmed: Schema.Boolean,
		}),
	),
	/** The panel whose previous image is on its way back. */
	restoring: Schema.NullOr(Schema.String),
	/** The panel the toast offers to restore, while it shows. */
	offered: Schema.NullOr(Schema.String),
	/** The last removal or restore that failed; it says so until the next one (REQ-279-2). */
	changeFailed: Schema.NullOr(
		Schema.Struct({
			panelId: Schema.String,
			change: Schema.Literals(['version', 'image', 'restore', 'keep', 'approve']),
		}),
	),
	/** What a child is typing to the AI, and last asked, by panel (#757); never stored. */
	talk: Schema.Record(Schema.String, Schema.String),
	asked: Schema.Record(Schema.String, Schema.String),
	/** The kids panel whose new picture is being kept. */
	keeping: Schema.NullOr(Schema.String),
	/** From 48em the box opens beside the panel's page on the canvas; below, it is a sheet. */
	wide: Schema.Boolean,
	/** The panel whose new image came while focus was elsewhere, as a screen reader hears it. */
	ready: Schema.NullOr(Schema.Number),
	/** The panel whose check came while focus was elsewhere, said the same way (#881). */
	checked: Schema.NullOr(Schema.Number),
	/**
	 * Draw all landscapes (#898): the panels still to draw after the one drawing, and how many
	 * there were, for the status bar's "2 of 5". `null` when no such run is going.
	 */
	landscapes: Schema.NullOr(
		Schema.Struct({ next: Schema.Array(Schema.String), total: Schema.Number }),
	),
	/** The panels whose portrait was drawn alone here and isn't approved yet (#882). */
	waiting: Schema.Array(Schema.String),
});

const GenerateButton = Html.ref('PanelImage.generate', 'button');
/** The right panel's Redraw, and the box it opens (#802). */
const REDRAW_ID = 'panel-image-redraw';
const BOX_ID = 'panel-image-drawer';
const AttachButton = Html.ref('PanelImage.attach', 'button');
const focusAttach = HtmlCommand.focus(AttachButton, () => Component.noop);
const RemoveButton = Html.ref('PanelImage.remove', 'button');
/** The box's own Draw or Redraw, which focus goes to after a removal or a restore (#803). */
const SendButton = Html.ref('PanelImage.send', 'button');
const focusSend = HtmlCommand.focus(SendButton, () => Component.noop);
/** Cancel while the AI reads the brief, and the first answer of its first question (#880). */
const ReadingCancel = Html.ref('PanelImage.readingCancel', 'button');
const focusReadingCancel = HtmlCommand.focus(ReadingCancel, () => Component.noop);
const FirstAnswer = Html.ref('PanelImage.firstAnswer', 'button');
const focusFirstAnswer = HtmlCommand.focus(FirstAnswer, () => Component.noop);
/** The brief's field, which a check with nothing off can lead back to (#881). */
const Instructions = Html.ref('PanelImage.instructions', 'textarea');
const focusInstructions = HtmlCommand.focus(Instructions, () => Component.noop);
const ImageFrame = Html.ref('PanelImage.image', 'div');
const focusGenerate = HtmlCommand.focus(GenerateButton, () => Component.noop);
const focusRemove = HtmlCommand.focus(RemoveButton, () => Component.noop);
const focusImage = HtmlCommand.focus(ImageFrame, () => Component.noop);
const TalkField = Html.ref('PanelImage.talk', 'textarea');
const focusTalk = HtmlCommand.focus(TalkField, () => Component.noop);
/** The status bar above the bottom bar, where the editor shows a drawing (#804). */
const STATUS_ID = 'panel-image-status';

/** What has focus now, or nothing outside a browser. */
const focusedNow = () => (typeof document === 'undefined' ? null : document.activeElement);

/** Whether focus is where a drawing started it: on what opened the box, in the status bar, or gone. */
const stillWithDrawing = (now: Element | null) =>
	now === null ||
	!now.isConnected ||
	now === now.ownerDocument.body ||
	now.id === REDRAW_ID ||
	now.id === DRAW_BUTTON_ID ||
	now.closest(`#${STATUS_ID}`) !== null;

/**
 * Where a drawing leaves focus as it ends (#804). Focus stays with the user while it draws, and
 * moves to the new image only if it is still where the drawing started it: on the Redraw that
 * opened the box, in the status bar, or gone with what held it. Anywhere else, the user has
 * moved on, and hears that the panel is ready instead.
 */
export const SettleDrawing = Command.make(
	'PanelImage.settleDrawing',
	{ args: { panelId: Schema.String } },
	({ panelId }) =>
		Effect.sync(() =>
			PanelImageMessage.SettledDrawing({ panelId, still: stillWithDrawing(focusedNow()) }),
		),
);

/**
 * The check of a new image comes a few seconds after it (#881), unasked. It takes focus only
 * if focus is still where the drawing left it, which now includes the new image itself;
 * anywhere else the user is doing something, and hears that the check is ready instead.
 * Asked before the check opens: the box takes focus as it opens or not at all, since a box
 * opened without it puts focus back where it was.
 */
export const SettleReview = Command.make(
	'PanelImage.settleReview',
	{ args: ReviewFields },
	(review) =>
		Effect.sync(() => {
			const now = focusedNow();
			return PanelImageMessage.SettledReview({
				...review,
				still: stillWithDrawing(now) || now?.hasAttribute(STAGE_IMAGE) === true,
			});
		}),
);

/**
 * A beat between the box closing on its own, with nothing to ask about a landscape's framing
 * (#882), and the image request.
 * The box hands focus back to the button that opened it as it goes. A request that fails at
 * once, as when offline, would otherwise show its failure before that, and the failure's card
 * takes focus only from where it found it (#840).
 */
export const BoxClosing = Command.make('PanelImage.boxClosing', {}, () =>
	Effect.as(Effect.sleep('50 millis'), PanelImageMessage.BoxClosed()),
);

/**
 * Shows the status bar in the top layer, so it is fixed to the window whatever region holds it,
 * above the bottom bar on a wide screen and at the foot of the screen on a phone (#804).
 */
const TopLayer = Mount.make('PanelImage.topLayer', {}, (node: HTMLElement) =>
	Effect.callback<never>(() => {
		const show = () => {
			if (node.isConnected && !node.matches(':popover-open')) {
				node.showPopover();
			}
		};
		show();
		// Moving the image to another place, as a phone's sheet opens or closes (#810), takes the
		// bar out of the page for a moment, which closes it: it shows again where it lands.
		const observer = new MutationObserver(show);
		observer.observe(node.ownerDocument.body, { childList: true, subtree: true });
		return Effect.sync(() => observer.disconnect());
	}),
);

/** The tip chips, each with the start of a sentence the child finishes (#757). */
const TIPS = [
	{ label: m.kidsTipColours, starter: m.kidsStarterColours },
	{ label: m.kidsTipSize, starter: m.kidsStarterSize },
	{ label: m.kidsTipWhere, starter: m.kidsStarterWhere },
	{ label: m.kidsTipFeelings, starter: m.kidsStarterFeelings },
];

/** The field with a sentence starter added after what is already typed. */
export const withStarter = (text: string, starter: string) =>
	`${text}${text === '' || /\s$/.test(text) ? '' : ' '}${starter} `;

const VariantTabs = makeTabs({ value: ImageVariantSchema });

/** What went wrong with an upload, and what to do (REQ-584-7). */
const UPLOAD_ERRORS: Record<UploadFailureReason, () => string> = {
	unreadable: m.chooseImageFile,
	storage: m.uploadNotSaved,
};

/** What a removal or a restore that failed says. */
const CHANGE_ERRORS = {
	version: m.versionNotRemoved,
	image: m.imageNotRemoved,
	restore: m.imageNotRestored,
	keep: m.kidsKeepFailed,
	approve: m.approvalNotSaved,
};

/** The toast that offers to restore goes: the offer was taken, or no longer holds. */
const withdrawOffer = OfferRestore.make({ title: null }).pipe(Command.asNoop);

/** Offers to restore the image a new one has just replaced, on this panel or the cover. */
const offerRestore = (comic: Comic, panelId: string) =>
	OfferRestore.make({
		title:
			panelId === COVER_ID
				? m.coverReplaced()
				: m.imageReplaced({ number: panelPlace(comic, panelId)?.number ?? '' }),
	}).pipe(Command.asNoop);

const hasImage = (comic: Comic, panelId: string) => slotOf(comic, panelId)?.image !== undefined;

/** Built per draw, so the words follow the language. */
const SLOT_WORDS = {
	panel: {
		generate: m.redraw,
		add: m.draw,
		empty: m.noPanelImage,
		remove: m.removeImage,
		removeTitle: m.removeImageTitle,
		removeDescription: m.removeImageDescription,
		failedTitle: m.generationFailedImageTitle,
		announcement: m.generatingImageAnnouncement,
		useCurrent: m.redrawCurrent,
		create: { portrait: m.createPortraitImage, landscape: m.createLandscapeImage },
	},
	cover: {
		generate: m.redraw,
		add: m.draw,
		empty: m.noCoverImage,
		remove: m.removeImage,
		removeTitle: m.deleteCoverTitle,
		removeDescription: m.deleteCoverDescription,
		failedTitle: m.generationFailedCoverTitle,
		announcement: m.generatingCoverAnnouncement,
		useCurrent: m.redrawCurrent,
		create: { portrait: m.createPortraitCover, landscape: m.createLandscapeCover },
	},
};

/**
 * What the stage draws for its target: a panel's image, or the cover, which is made and
 * changed the same way (docs/v2/ux-proposal.md, "Cover"). `null` when the target is gone.
 */
const slotOf = (comic: Comic, target: string | null) => {
	if (target === COVER_ID) {
		return {
			id: COVER_ID,
			panel: null,
			image: comic.cover,
			hasPrevious: comic.previousCover !== undefined,
			words: SLOT_WORDS.cover,
		};
	}
	const place = target === null ? null : panelPlace(comic, target);
	return (
		place && {
			id: place.panel.id,
			panel: place,
			image: place.panel.image,
			hasPrevious: place.panel.previousImage !== undefined,
			words: SLOT_WORDS.panel,
		}
	);
};

const EMPTY_DRAFT = { instructions: '', useCurrentImage: false, photos: [], references: [] };

/** The box, empty, for a panel or the cover: "Redraw current" starts on over an image (#781). */
const openBox = (comic: Comic, panelId: string, opener: string) => ({
	panelId,
	opener,
	takeFocus: true,
	...EMPTY_DRAFT,
	useCurrentImage: hasImage(comic, panelId),
	photoState: 'none' as const,
	referenceMenu: null,
	step: BRIEF,
});

type Loop = AsyncResult.AsyncResult<AiLoop, unknown>;

/**
 * Whether the AI reads the brief and asks before it draws (#880): for a panel, never the cover
 * or a kids comic, and only while "Ask before drawing" is on in Settings.
 */
const asksFirst = (loop: Loop, comic: Comic, panelId: string) =>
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
const portraitFirst = (loop: Loop, comic: Comic, request: Request): Request =>
	(comic.imageFormat ?? 'both') === 'both' && checksAfter(loop, comic, request)
		? { ...request, portraitOnly: true }
		: request;

/** What the check after a request is of, or `null` when the request gets none (#881, #882). */
const reviewPart = (loop: Loop, comic: Comic, request: Request): ReviewPart | null => {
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
const landscapeRequest = (panelId: string, brief: string, instructions = ''): Request => ({
	...variantRequest(panelId, 'landscape'),
	instructions,
	...(brief !== '' && { brief }),
});

/** The panels whose portrait, drawn alone here, still waits for approval and its landscape. */
const waitingPortraits = (model: typeof PanelImageModel.Type, comic: Comic) =>
	panelsNeedingLandscape(comic)
		.map(({ id }) => id)
		.filter((id) => model.waiting.includes(id));

/**
 * Whether a check still has its place: it says something, or is of a portrait that waits for
 * approval; its panel is the one selected and still has an image, and no box or drawing has
 * started meanwhile.
 */
const showsReview = (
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

/** What a redraw is asked with after the check: each miss's fix, one a line. */
export const fixesOf = (checks: ReadonlyArray<PanelCheck>) =>
	checks.flatMap(({ ok, fix }) => (ok || fix === null ? [] : [fix])).join('\n');

/** The answer picked for each question; a pick out of range is the recommendation. */
const pickedAnswers = (questions: ReadonlyArray<PanelQuestion>, picks: ReadonlyArray<number>) =>
	questions.flatMap(({ question, answers }, index) => {
		const answer = answers[picks[index] ?? 0] ?? answers[0];
		return answer ? [{ question, answer }] : [];
	});

/** The instruction as it is sent: what the user typed, then each question with its answer. */
export const withAnswers = (
	instructions: string,
	questions: ReadonlyArray<PanelQuestion>,
	picks: ReadonlyArray<number>,
) =>
	questions.length === 0
		? instructions
		: [
				instructions.trim(),
				...pickedAnswers(questions, picks).map(
					({ question, answer }) => `${question} ${answer.text}`,
				),
			]
				.filter((line) => line !== '')
				.join('\n');

/** The scene with what the picked answers add to it; `undefined` when they change nothing. */
export const sceneWithAnswers = (
	scene: string,
	questions: ReadonlyArray<PanelQuestion>,
	picks: ReadonlyArray<number>,
) => {
	const added = pickedAnswers(questions, picks).flatMap(({ answer }) =>
		answer.scene === null || answer.scene.trim() === '' ? [] : [answer.scene.trim()],
	);
	return added.length === 0 ? undefined : [scene.trim(), ...added].join(' ').trim();
};

/** The reference menu's item that turns a chip off. */
const NO_REFERENCE = 'none';

/** Built per draw, so the words follow the language. */
const VARIANT_WORDS: Record<
	ImageVariant,
	{
		tab: () => string;
		missing: () => string;
		removeTitle: () => string;
		failed: () => string;
	}
> = {
	portrait: {
		tab: m.variantTabPortrait,
		missing: m.noPortraitImage,
		removeTitle: m.removePortraitTitle,
		failed: m.portraitImageFailed,
	},
	landscape: {
		tab: m.variantTabLandscape,
		missing: m.noLandscapeImage,
		removeTitle: m.removeLandscapeTitle,
		failed: m.landscapeImageFailed,
	},
};
const VARIANT_ORDER: ReadonlyArray<ImageVariant> = ['portrait', 'landscape'];

const other = (variant: ImageVariant): ImageVariant =>
	variant === 'portrait' ? 'landscape' : 'portrait';

/** Which variant the stage shows when there are no tabs: the format's, or the one there is. */
const singleVariant = (format: ImageFormat, image: ResponsivePanelImage | undefined) => {
	const wanted: ImageVariant = format === 'landscape' ? 'landscape' : 'portrait';
	return image && !image[wanted] ? other(wanted) : wanted;
};

const VARIANTS: Record<ImageFormat, () => string> = {
	both: m.variantBoth,
	portrait: m.variantPortrait,
	landscape: m.variantLandscape,
};

/** The card's words for a failure; a panel image that never came says so plainly (REQ-447-6). */
const failureText = (reason: GenerationFailureReason, cover: boolean) =>
	reason === 'noImage' && !cover
		? { message: m.failedNoPanelImage, next: m.failedInvalidAnswerNext }
		: FAILURES[reason];

/** A child is told kindly that a picture was refused, and to say it another way (#756). */
const KIDS_REFUSED = {
	title: m.kidsDrawFailedTitle,
	message: m.kidsDrawFailed,
	next: m.kidsDrawFailedNext,
};

const running = (request: Request | null) => request !== null && request.failure === null;

/**
 * What the box asks for: the brief, with the answers picked to the AI's questions written into
 * the instruction, and into the scene where they change it (#880).
 */
const boxRequest = (comic: Comic, drawer: Drawer, picks: ReadonlyArray<number>): Request => {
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

/** How the model starts the box's request: the box closes and the status bar takes over. */
const startDrawing = (request: Request) => ({
	request: () => request,
	drawer: () => null,
	partial: () => null,
	runs: (n: number) => n + 1,
	ready: () => null,
	checked: () => null,
});

/** Ends the AI's reading of the brief, when the box is at that step. */
const stopReading = (drawer: Drawer | null) =>
	drawer?.step._tag === 'Reading' ? [Command.interrupt(AskPanelQuestions)] : [];

/** A request that makes only the variant an image lacks, from it as it is (REQ-279-1). */
const variantRequest = (panelId: string, variant: ImageVariant): Request => ({
	panelId,
	...EMPTY_DRAFT,
	variant,
	replaces: false,
	failure: null,
});

/** How the model starts a variant's request: the box closes and the tab shows the variant. */
const startVariant = (request: Request) => ({
	request: () => request,
	drawer: () => null,
	partial: () => null,
	tab: () => request.variant ?? ('portrait' as const),
	runs: (n: number) => n + 1,
	ready: () => null,
	checked: () => null,
});

/** The request, with how it ends as this component's messages. */
const requestImage = (comicId: string, request: Request) =>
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
const inLandscapes = (model: typeof PanelImageModel.Type, drawing: string) =>
	model.landscapes === null
		? drawing
		: m.drawingLandscapes({
				current: model.landscapes.total - model.landscapes.next.length,
				total: model.landscapes.total,
				drawing,
			});

/** The activity card while the image is made, or why it wasn't. */
const requestCard = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	{ panel: place, words: slotWords }: NonNullable<ReturnType<typeof slotOf>>,
	request: Request,
	format: ImageFormat,
	kids = false,
	takeFocus = true,
) => {
	const failure = request.failure;
	const refusedChild = kids && failure?.reason === 'refused';
	const words =
		failure && (refusedChild ? KIDS_REFUSED : failureText(failure.reason, place === null));
	const variants = VARIANTS[request.variant ?? format]();
	return ActivityCard(h, {
		key: `panel-image-${model.runs}-${failure === null ? 'running' : 'failed'}`,
		props: {
			takeFocus,
			activity:
				failure === null || words === null
					? {
							_tag: 'Running',
							// A panel out of the comic has no number (#798); Draw all landscapes says how
							// far it has come (#898).
							description: inLandscapes(
								model,
								place
									? place.number === null
										? m.drawingOutPanelImage({ title: place.panel.editorialTitle, variants })
										: m.drawingPanelImage({
												number: place.number,
												title: place.panel.editorialTitle,
												variants,
											})
									: m.generatingCover({ variants }),
							),
							announcement: slotWords.announcement(),
							note: m.stayInComic(),
							notify: true,
						}
					: {
							_tag: 'Failed',
							title: refusedChild ? KIDS_REFUSED.title() : slotWords.failedTitle(),
							message: words.message(),
							nextStep: words.next(),
							details: failure.details,
						},
		},
		onEmit: {
			Cancelled: () => PanelImageMessage.Cancelled(),
			TriedAgain: () => PanelImageMessage.TriedAgain(),
			Closed: () => PanelImageMessage.ClosedFailure(),
		},
	});
};

/**
 * Several portraits drawn alone wait for approval (#882): "Approve all" approves them and draws
 * their landscapes one after another. Only while nothing draws and no box is open.
 */
const waitingBar = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	comic: Comic,
) => {
	const count = waitingPortraits(model, comic).length;
	if (count < 2 || model.drawer !== null) {
		return null;
	}
	return h.div
		.key('status-waiting')
		.class(styles.statusBar)
		.attrs({ id: STATUS_ID, popover: 'manual' })
		.onMount(TopLayer())
		.children(
			h.div
				.class(styles.waiting)
				.children(
					h.p.attr('role', 'status').children(m.portraitsWaiting({ count })),
					h.div
						.class(styles.drawerActions)
						.children(
							h.button
								.class(kit.button)
								.attr('type', 'button')
								.on('click', PanelImageMessage.DismissedWaiting())
								.children(m.notNow()),
							h.button
								.class(kit.primary)
								.attr('type', 'button')
								.on('click', PanelImageMessage.PressedApproveAll())
								.children(m.approveAll()),
						),
				),
		);
};

/**
 * The status bar above the bottom bar (#804): the drawing's activity card, for whichever panel
 * or the cover it is, so the rest of the comic stays usable and a failure stays until the user
 * tries again or closes it. It doesn't take focus while it draws; a failure's card does.
 */
const statusBar = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	comic: Comic,
) => {
	const request = model.request;
	const slot = request === null ? null : slotOf(comic, request.panelId);
	if (request === null || slot === null) {
		return waitingBar(h, model, comic);
	}
	return h.div
		.key(`status-${model.runs}`)
		.class(styles.statusBar)
		.attrs({ id: STATUS_ID, popover: 'manual' })
		.onMount(TopLayer())
		.children(requestCard(h, model, slot, request, comic.imageFormat ?? 'both', false, false));
};

/**
 * Each character in the panel's latest crop, sent with a kids comic's request so they keep
 * looking the same: the child never picks references (docs/v2/ux-proposal.md, "Kids mode").
 */
const kidsReferences = (comic: Comic, panel: Panel) =>
	(panel.characterIds ?? []).flatMap((characterId) => {
		const latest = comic.characters.find(({ id }) => id === characterId)?.images.at(-1);
		return latest ? [{ characterId, imageId: latest.id }] : [];
	});

/** What a kids redraw is for: the cover or a panel, whether it is drawn, and its references. */
const kidsTarget = (comic: Comic, panelId: string | null) => {
	if (panelId === COVER_ID) {
		return { id: COVER_ID, drawn: comic.cover !== undefined, references: [] };
	}
	const place = panelId === null ? null : panelPlace(comic, panelId);
	return (
		place && {
			id: place.panel.id,
			drawn: place.panel.image !== undefined,
			references: kidsReferences(comic, place.panel),
		}
	);
};

/**
 * A kids comic's picture (docs/v2/ux-proposal.md, "Writing a panel"): portrait, with Draw my
 * picture while it has none, available once the scene has enough words.
 */
const kidsStage = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	{ comic, panelId }: { readonly comic: Comic; readonly panelId: string | null },
) => {
	const slot = slotOf(comic, panelId);
	if (slot === null) {
		return h.div.attr('hidden', '');
	}
	const request = model.request?.panelId === slot.id ? model.request : null;
	if (request) {
		return requestCard(h, model, slot, request, 'portrait', true);
	}
	const busy = running(model.request);
	const previous = slot.panel ? slot.panel.panel.previousImage?.image : comic.previousCover;
	if (slot.image && previous) {
		return kidsChoice(h, model, slot.id, slot.image, previous, busy);
	}
	if (slot.image) {
		return kidsTalk(h, model, slot.id, slot.image, busy);
	}
	if (slot.panel === null) {
		return kidsCoverDraw(h, busy);
	}
	const missing = Math.max(0, WORDS_TO_DRAW - countWords(slot.panel.panel.visualDescription));
	return h.div.class(styles.stageBody).children(
		stageImage(h, slot.image, m.kidsPictureEmpty(), { ref: ImageFrame, variant: 'portrait' }),
		slot.image
			? null
			: h.div.class(styles.imageActions).children(
					h.button
						.class(kit.button)
						.ref(GenerateButton)
						.attrs({
							type: 'button',
							...(missing > 0 && { 'aria-describedby': 'kids-draw-hint' }),
						})
						.disabled(missing > 0 || busy)
						.on('click', PanelImageMessage.RequestedDrawing())
						.children(m.kidsDrawPicture()),
				),
		missing > 0
			? h.p
					.attr('id', 'kids-draw-hint')
					.children(
						missing === 1 ? m.kidsDrawNeedsWordOne() : m.kidsDrawNeedsWordsMany({ count: missing }),
					)
			: null,
		busy ? h.p.children(m.imageBusy()) : null,
	);
};

/** A kids cover with none drawn yet: Draw my cover, from everything the child wrote (#758). */
const kidsCoverDraw = (h: Html.H<PanelImageMessage>, busy: boolean) =>
	h.div.class(styles.stageBody).children(
		stageImage(h, undefined, m.kidsCoverEmpty(), { ref: ImageFrame, variant: 'portrait' }),
		h.div.class(styles.imageActions).children(
			h.button
				.class(kit.button)
				.ref(GenerateButton)
				.attrs({ type: 'button', ...(busy && { 'aria-describedby': 'kids-busy' }) })
				.disabled(busy)
				.on('click', PanelImageMessage.RequestedDrawing())
				.children(m.kidsDrawCover()),
		),
		busy ? h.p.attr('id', 'kids-busy').children(m.imageBusy()) : null,
	);

/** The change that failed on this panel, said until the next one. */
const changeError = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	id: string,
) =>
	model.changeFailed?.panelId === id
		? h.p
				.class(styles.error)
				.attr('role', 'alert')
				.children(CHANGE_ERRORS[model.changeFailed.change]())
		: null;

/** A drawn kids picture, with Talk to the AI under it (docs/v2/ux-proposal.md, "Talking to the AI"). */
const kidsTalk = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	panelId: string,
	image: NonNullable<Comic['cover']>,
	busy: boolean,
) => {
	const text = model.talk[panelId] ?? '';
	const asked = model.asked[panelId];
	const empty = text.trim() === '';
	return h.div.class(styles.stageBody).children(
		stageImage(h, image, null, { ref: ImageFrame, variant: 'portrait' }),
		h.div.class(styles.talk).children(
			h.label.attr('for', 'kids-talk').class(styles.talkLabel).children(m.kidsTalkLabel()),
			h.div
				.class(styles.imageActions)
				.attrs({ role: 'group', 'aria-label': m.kidsTips() })
				.children(
					...TIPS.map(({ label, starter }) =>
						h.button
							.class(kit.button)
							.attr('type', 'button')
							.on('click', PanelImageMessage.PickedTip({ starter: starter() }))
							.children(label()),
					),
				),
			h.textarea
				.ref(TalkField)
				.class(styles.talkField)
				.attrs({ id: 'kids-talk', rows: '3', 'aria-describedby': 'kids-talk-help' })
				.value(text)
				.on('input', ({ value }) => PanelImageMessage.ChangedTalk({ text: value })),
			h.p.attr('id', 'kids-talk-help').children(m.kidsTalkHelp()),
			asked ? h.p.class(styles.asked).children(m.kidsLastAsked({ text: asked })) : null,
			h.div.class(styles.imageActions).children(
				h.button
					.class(kit.button)
					.ref(GenerateButton)
					.attrs({ type: 'button', ...(busy && { 'aria-describedby': 'kids-busy' }) })
					.disabled(empty || busy)
					.on('click', PanelImageMessage.RequestedRedraw())
					.children(m.kidsRedraw()),
			),
			busy ? h.p.attr('id', 'kids-busy').children(m.imageBusy()) : null,
			changeError(h, model, panelId),
		),
	);
};

/** After a redraw, the last picture and the new one side by side, to keep one (#757). */
const kidsChoice = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	panelId: string,
	image: NonNullable<Comic['cover']>,
	previous: NonNullable<Comic['cover']>,
	busy: boolean,
) => {
	const deciding = busy || model.keeping !== null || model.restoring !== null;
	const figure = (shown: NonNullable<Comic['cover']>, caption: string, fresh: boolean) =>
		h.figure
			.class(styles.choice)
			.children(
				stageImage(h, shown, null, { ...(fresh && { ref: ImageFrame }), variant: 'portrait' }),
				h.figcaption.children(caption),
			);
	return h.div
		.class(styles.stageBody)
		.children(
			h.h2.class(styles.talkLabel).children(m.kidsWhichPicture()),
			h.div
				.class(styles.compare)
				.children(
					figure(previous, m.kidsLastPicture(), false),
					figure(image, m.kidsNewPicture(), true),
				),
			model.asked[panelId]
				? h.p.class(styles.asked).children(m.kidsLastAsked({ text: model.asked[panelId] ?? '' }))
				: null,
			h.div
				.class(styles.imageActions)
				.children(
					h.button
						.class(kit.button)
						.attr('type', 'button')
						.disabled(deciding)
						.on('click', PanelImageMessage.PressedKeep({ panelId }))
						.children(m.kidsKeepNew()),
					h.button
						.class(kit.button)
						.attr('type', 'button')
						.disabled(deciding)
						.on('click', PanelImageMessage.PressedRestore({ panelId }))
						.children(m.kidsGoBack()),
				),
			changeError(h, model, panelId),
		);
};

/** The panel's image with its actions and drawer, or the activity card while one is made. */
const stage = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	{ comic, panelId }: { readonly comic: Comic; readonly panelId: string | null },
	loop: Loop,
) => {
	const slot = slotOf(comic, panelId);
	if (slot === null) {
		return h.div.attr('hidden', '');
	}
	const { panel: place, words: slotWords } = slot;
	const format = comic.imageFormat ?? 'both';
	const drawer = model.drawer?.panelId === slot.id ? model.drawer : null;
	const busy = running(model.request);
	// A drawing shows in the status bar, not here (#804): another panel's says so beside Redraw.
	const elsewhere = busy && model.request?.panelId !== slot.id;
	const image = slot.image;
	const busyNote = elsewhere ? { 'aria-describedby': 'panel-image-busy' } : {};
	// Focusable while it draws: the box gives focus back here as the drawing starts (#804).
	const generate = h.button
		.class(kit.button)
		.ref(GenerateButton)
		.attrs({
			id: REDRAW_ID,
			type: 'button',
			'aria-haspopup': 'dialog',
			'aria-expanded': drawer ? 'true' : 'false',
			'aria-controls': BOX_ID,
			'aria-disabled': busy ? 'true' : undefined,
			...busyNote,
		})
		.on('click', PanelImageMessage.ToggledDrawer())
		.children(image ? slotWords.generate() : slotWords.add());

	const uploading = model.uploading !== null;
	const uploadError = model.uploadError?.panelId === slot.id ? model.uploadError.reason : null;
	// The cover carries the comic's title, as the Reader shows it (docs/v2/ux-proposal.md, "Cover").
	const title = place === null ? comic : null;

	// The user's own picture, by the button or a drop on the stage (REQ-584).
	return FileDrop(h, {
		props: { accept: IMAGE_TYPES, disabled: busy || uploading },
		onEmit: {
			Picked: ({ files: [file] }) =>
				file === undefined ? undefined : PanelImageMessage.PickedUpload({ file }),
			Rejected: () => PanelImageMessage.RejectedUpload(),
		},
		view: (drop) => {
			const upload = drop
				.trigger(h.button.class(kit.button))
				.attrs(uploadError ? { 'aria-describedby': 'panel-image-upload-error' } : busyNote)
				.children(m.uploadImage());
			// One variant on the stage, with the actions it has (docs/v2/ux-proposal.md, "Panel stage").
			// The image's versions, removing and Restore previous are in the Redraw box (#803).
			const variantBody = (variant: ImageVariant) =>
				stageImage(
					h,
					image,
					image && !image[variant] ? VARIANT_WORDS[variant].missing() : slotWords.empty(),
					{ ref: ImageFrame, variant, title },
				);

			// Tabs only when the format asks for both and there is an image to show (REQ-103-4).
			const body =
				format === 'both' && image
					? VariantTabs(h, {
							props: { value: model.tab, tabs: VARIANT_ORDER.map((value) => ({ value })) },
							onEmit: {
								Selected: ({ value }) => PanelImageMessage.PickedVariant({ variant: value }),
							},
							view: (parts) =>
								parts.root(h.div.class(styles.variants)).children(
									parts
										.list(h.div.class(styles.tabs).attr('aria-label', m.imageVersions()))
										.children(
											VARIANT_ORDER.map((value) =>
												parts
													.tab({ element: h.button.class(styles.tab), value })
													.children(VARIANT_WORDS[value].tab()),
											),
										),
									VARIANT_ORDER.map((value) =>
										parts
											.panel({ element: h.div.class(styles.tabPanel), value })
											?.children(variantBody(value)),
									),
								),
						})
					: variantBody(singleVariant(format, image));

			const partial = model.partial?.panelId === slot.id ? model.partial.variant : null;
			const removing = model.removing?.panelId === slot.id ? model.removing : null;

			return drop.root(h.div.class(styles.stageBody)).children(
				partial
					? ActivityCard(h, {
							key: `panel-image-${model.runs}-partial`,
							props: {
								activity: {
									_tag: 'Partial',
									note: VARIANT_WORDS[partial].failed(),
									retryLabel: slotWords.create[partial](),
								},
							},
							onEmit: {
								Cancelled: () => undefined,
								// Try again makes the variant that didn't come (REQ-103-3).
								TriedAgain: () => PanelImageMessage.CreatedVariant({ variant: partial }),
								Closed: () => undefined,
							},
						})
					: null,
				body,
				// Once, under the tabs: Redraw opens the box for the image as a whole.
				h.div.class(styles.imageActions).children(generate, upload),
				// The portrait was redrawn after the landscape was made (#883): said in words, with
				// the one way to make them match again.
				hasOutOfDateLandscape(
					comic,
					comic.panels.find(({ id }) => id === slot.id),
				)
					? h.div.class(styles.outOfDate).children(
							h.p.children(
								h.strong.children(m.landscapeOutOfDate()),
								' ',
								m.landscapeOutOfDateNote(),
							),
							h.button
								.class(kit.button)
								.attr('type', 'button')
								.disabled(busy || uploading)
								.on('click', PanelImageMessage.CreatedVariant({ variant: 'landscape' }))
								.children(m.redrawLandscapeToMatch()),
						)
					: null,
				elsewhere ? h.p.attr('id', 'panel-image-busy').children(m.imageBusy()) : null,
				uploading ? h.p.attr('role', 'status').children(m.uploadingImage()) : null,
				uploadError
					? h.p
							.class(styles.error)
							.attrs({ id: 'panel-image-upload-error', role: 'alert' })
							.children(UPLOAD_ERRORS[uploadError]())
					: null,
				changeError(h, model, slot.id),
				confirmDialog(h, {
					open: removing !== null && !removing.confirmed,
					title: removing?.variant
						? VARIANT_WORDS[removing.variant].removeTitle()
						: slotWords.removeTitle(),
					description: removing?.variant
						? m.removeVersionDescription()
						: slotWords.removeDescription(),
					confirm: removing?.variant ? m.removeThisVersion() : slotWords.remove(),
					onCancel: () => PanelImageMessage.CancelledRemove(),
					onConfirm: PanelImageMessage.ConfirmedRemove(),
				}),
				redrawBox(h, model, slot, comic, asksFirst(loop, comic, slot.id)),
			);
		},
	});
};

/**
 * A panel's image on the stage, with Generate and its drawer (docs/v2/ux-proposal.md, "Panel
 * stage" and "Generate drawer"). The request belongs to the comic: the workspace keeps this
 * one instance while the user moves between panels, the cover and the cast, so it runs on,
 * and leaving the comic ends it (REQ-301-4). While it runs, the activity card stands in for
 * that panel's image, and no other panel can start one (REQ-468-4).
 */
type Drawer = NonNullable<typeof PanelImageModel.Type.drawer>;

/** What a first image is drawn from, which describes the field under it (#983). */
const DRAWN_FROM_ID = 'panel-image-drawn-from';

/** What the AI will draw, which describes Draw when there is nothing to ask (#980). */
const PLAN_ID = 'panel-image-plan';

/** The box's name: what it draws, or "Before I draw" over the AI's questions (#880). */
const boxTitle = (step: Step, cover: boolean, drawn: boolean, number: number | string) => {
	if ((step._tag === 'Questions' || step._tag === 'Reading') && step.framing) {
		return m.landscapeForPanel({ number });
	}
	if (step._tag === 'Questions') {
		return m.beforeIDrawPanel({ number });
	}
	if (step._tag === 'Review') {
		const count = step.checks.filter(({ ok }) => !ok).length;
		if (count === 0) {
			// A portrait waits for approval whether or not the AI had anything to say (#882).
			return step.checks.length === 0 ? m.portraitDrawn() : m.reviewLooksRight();
		}
		return count === 1 ? m.reviewOneOff() : m.reviewSeveralOff({ count });
	}
	if (cover) {
		return drawn ? m.redrawCover() : m.drawCover();
	}
	return drawn ? m.redrawPanel({ number }) : m.drawPanel({ number });
};

/**
 * The Redraw box (#802, design spec "Redraw box"): what should change (or, with no
 * image yet, what it is drawn from and anything to add, #983), Redraw current, photos,
 * Upload and the character references, and one button that draws. From 48em it opens beside
 * the panel's page on the canvas, clear of the panel; below, it is a sheet along the bottom.
 * Focus goes back to the button that opened it, unless a request now owns it.
 */
const redrawBox = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	slot: NonNullable<ReturnType<typeof slotOf>>,
	comic: Comic,
	asks: boolean,
) => {
	const drawer = model.drawer?.panelId === slot.id ? model.drawer : null;
	const { panel: place, words: slotWords, image } = slot;
	const number = place?.number ?? '';
	const step = drawer?.step ?? BRIEF;
	const title = boxTitle(step, place === null, image !== undefined, number);
	// With no image there is nothing to change (#983): the box says what the AI draws from, and
	// the field is what the user may add to it.
	const source = place ? place.panel.visualDescription.trim() : m.coverDrawnFrom();
	const drawnFrom = image !== undefined || source === '' ? null : source;
	const describedBy = [
		...(drawnFrom === null ? [] : [DRAWN_FROM_ID]),
		...(place ? ['panel-image-look-note'] : []),
	].join(' ');
	return Popover(h, {
		props: {
			open: drawer !== null,
			id: BOX_ID,
			triggerId: drawer?.opener ?? null,
			initialFocus: drawer?.takeFocus ?? true,
			// Focus goes back to the opener, also as a drawing starts: it stays with the user (#804).
			finalFocus: true,
			side: 'inline-end',
			align: 'start',
			sideOffset: 16,
			// The page may start above the canvas's view: the box stays on screen all the same.
			sticky: true,
			positionMethod: 'fixed',
			...(model.wide ? { anchor: canvasAnchorId(comic, slot.id) } : {}),
		},
		onEmit: {
			RequestedOpen: () => undefined,
			// Focus leaving doesn't close it: a photo's file chooser takes focus from the page, and
			// the drawer it replaces stayed open too. Escape, Close or a press outside does.
			// Nor does a press in the dialog that asks before a removal, which is outside it.
			RequestedClose: ({ reason }) => {
				if (reason === 'focus-out' || (reason === 'outside-press' && model.removing !== null)) {
					return undefined;
				}
				return reason === 'outside-press'
					? PanelImageMessage.PressedOutside()
					: PanelImageMessage.ClosedDrawer();
			},
			Settled: () => undefined,
		},
		// A closed popover has no portal, so the view always has its wrapper.
		view: (parts) =>
			h.div.children(
				parts.portal(h.div)?.children(
					parts.positioner(h.div.class(styles.boxPositioner)).children(
						parts
							.popup(h.div.class(styles.drawer))
							.onMount(RevealStage())
							.children(
								drawer === null
									? null
									: h.form
											.class(styles.boxForm)
											.attr('novalidate', '')
											.on('submit', PanelImageMessage.Submitted())
											.children(
												h.div
													.class(styles.boxHead)
													.children(
														parts.title(h.h2.class(styles.boxTitle)).children(title),
														parts
															.close(h.button.class(kit.iconButton))
															.attrs({ type: 'button', 'aria-label': m.close() })
															.children(icon(h, X)),
													),
												...(step._tag === 'Reading'
													? readingStep(h, number, step.framing)
													: step._tag === 'Questions'
														? questionsStep(h, step, image !== undefined)
														: step._tag === 'Review'
															? reviewStep(
																	h,
																	step,
																	number,
																	parts.initialFocus,
																	slot.image?.landscape !== undefined,
																)
															: [
																	drawnFrom === null
																		? null
																		: h.p
																				.class(styles.drawnFrom)
																				.attr('id', DRAWN_FROM_ID)
																				.children(
																					place
																						? [h.strong.children(`${m.scene()}:`), ' ', drawnFrom]
																						: drawnFrom,
																				),
																	h.label
																		.class(styles.label)
																		.attr('for', 'panel-image-instructions')
																		.children(briefLabel(image)),
																	parts.initialFocus(
																		h.textarea
																			.class(kit.textarea)
																			.ref(Instructions)
																			.attrs({
																				id: 'panel-image-instructions',
																				rows: image === undefined ? '2' : '3',
																				...(describedBy !== '' && {
																					'aria-describedby': describedBy,
																				}),
																			})
																			.value(drawer.instructions)
																			.on('input', ({ value }) =>
																				PanelImageMessage.ChangedInstructions({ text: value }),
																			),
																	),
																	// A cover changes no one's look and takes no references or photo: it
																	// draws from the comic as a whole (docs/v2/ux-proposal.md, "Cover").
																	place
																		? h.p
																				.class(styles.hint)
																				.attr('id', 'panel-image-look-note')
																				.children(
																					comic.written ? m.writtenLookNote() : m.lookNote(),
																				)
																		: null,
																	// Hidden when there is no image to start from (#781).
																	image
																		? Switch(h, {
																				props: { checked: drawer.useCurrentImage },
																				onToggle: () => PanelImageMessage.ToggledCurrentImage(),
																				view: (switchParts) =>
																					h.div.children(
																						h.label.class(cardStyles.notify).children(
																							switchParts
																								.root(h.button.class(kit.switch))
																								.attr(
																									'aria-describedby',
																									'panel-image-current-hint',
																								)
																								.children(
																									switchParts.thumb(h.span.class(kit.thumb)),
																								),
																							slotWords.useCurrent(),
																						),
																						h.p
																							.class(styles.hint)
																							.attr('id', 'panel-image-current-hint')
																							.children(m.redrawCurrentHint()),
																					),
																			})
																		: null,
																	place ? referencesField(h, comic, drawer) : null,
																	place ? photoField(h, drawer) : null,
																	h.div.class(styles.drawerActions).children(
																		boxUpload(h, model),
																		h.button
																			.class(kit.primary)
																			.ref(SendButton)
																			.attr('type', 'submit')
																			.children(asks ? m.next() : image ? m.redraw() : m.draw()),
																	),
																	imageChanges(h, model, slot, comic),
																]),
											),
							),
					),
				),
			),
	});
};

/**
 * The AI's check of a new image (#881): what matches and what doesn't. With a miss it offers a
 * redraw asked with the fixes, or keeping the image; with none, Approve or a redraw of the
 * user's own. It never blocks: closing it keeps the image.
 */
const reviewStep = (
	h: Html.H<PanelImageMessage>,
	{ checks, part }: Extract<Step, { _tag: 'Review' }>,
	number: number | string,
	initialFocus: View.Part<string, [], never>,
	hasLandscape: boolean,
) => {
	const missed = checks.some(({ ok }) => !ok);
	// The safe answer has focus as the check opens: a stray Enter then costs no drawing.
	const answer = (look: string) => initialFocus(h.button.class(look).attr('type', 'button'));
	return [
		checks.length === 0
			? null
			: h.p
					.class(styles.hint)
					.children(
						part === 'landscape'
							? m.reviewLandscapeAgainst({ number })
							: m.reviewCheckedAgainst({ number }),
					),
		// A portrait drawn alone: what approving it starts (#882).
		// A panel that has a landscape keeps it, out of date: approving draws nothing (#883).
		part === 'portrait' && !missed
			? h.p
					.class(styles.hint)
					.children(hasLandscape ? m.landscapeNowOutOfDate() : m.landscapeAfterApproval())
			: null,
		h.ul.class(styles.checks).children(
			checks.map(({ text, ok }, index) =>
				h.li
					.class(styles.check)
					.key(String(index))
					.children(
						h.span
							.class(ok ? styles.checkOk : styles.checkOff)
							.attr('aria-hidden', 'true')
							.children(icon(h, ok ? Check : X)),
						h.span.children(
							h.span
								.class(cardStyles.visuallyHidden)
								.children(ok ? m.reviewMatches() : m.reviewOff(), ' '),
							text,
						),
					),
			),
		),
		// Its own key, as the other steps' buttons have: see readingStep.
		h.div
			.class(styles.drawerActions)
			.key('review-actions')
			.children(
				missed
					? [
							answer(kit.button).on('click', PanelImageMessage.ClosedDrawer()).children(m.keepIt()),
							h.button
								.class(kit.primary)
								.attr('type', 'button')
								.on('click', PanelImageMessage.PressedFix())
								.children(m.redrawWithThatFixed()),
						]
					: part === 'landscape'
						? // Its portrait is approved already: there is nothing more to decide.
							[answer(kit.primary).on('click', PanelImageMessage.ClosedDrawer()).children(m.done())]
						: [
								h.button
									.class(kit.button)
									.attr('type', 'button')
									.on('click', PanelImageMessage.PressedRedrawInstead())
									.children(m.redraw()),
								answer(kit.primary)
									.on('click', PanelImageMessage.PressedApprove())
									.children(part === 'portrait' ? m.approvePortrait() : m.approve()),
							],
			),
	];
};

/** While the AI reads the brief (#880): what it is doing, and Cancel, which goes back to it. */
const readingStep = (h: Html.H<PanelImageMessage>, number: number | string, framing: boolean) => [
	h.p.class(styles.reading).attr('role', 'status').children(m.readingPanel({ number })),
	h.p.class(styles.hint).children(framing ? m.readingFramingHint() : m.readingPanelHint()),
	// Its own key: drawn in place of the brief's buttons, Cancel would become "Next" while its
	// click is still being handled, and the browser would then submit the form with it.
	h.div
		.class(styles.drawerActions)
		.key('reading-actions')
		.children(
			h.button
				.class(kit.button)
				.ref(ReadingCancel)
				.attr('type', 'button')
				.on('click', PanelImageMessage.WentBackToBrief())
				.children(m.cancel()),
		),
];

/**
 * The AI's questions before it draws (#880): what it will draw in one line, then each question
 * as a radio group with its recommendation first and picked. Draw sends the picks, and Skip
 * questions the recommendations. With nothing to ask, the line is there to approve: Draw, or
 * back to the brief (#980). No line means the brief couldn't be read, and the box says so.
 */
const questionsStep = (
	h: Html.H<PanelImageMessage>,
	{ plan, questions, picks, framing }: Extract<Step, { _tag: 'Questions' }>,
	drawn: boolean,
) => [
	// Before a landscape (#882): only the framing is open, and "Not now" draws nothing.
	framing
		? h.p.class(styles.hint).children(m.landscapeFramingHint())
		: plan === ''
			? questions.length === 0
				? h.p.class(styles.hint).attr('id', PLAN_ID).children(m.planUnread())
				: null
			: h.p
					.class(styles.plan)
					.attr('id', PLAN_ID)
					.children(h.strong.children(m.drawPlan()), ' ', plan),
	...QuestionList(h, {
		id: 'panel-image-question',
		questions: questions.map(({ question, answers }) => ({
			question,
			answers: answers.map(({ text }) => text),
		})),
		picks,
		onPick: (question, answer) => PanelImageMessage.PickedAnswer({ question, answer }),
		first: FirstAnswer,
	}),
	h.div
		.class(styles.drawerActions)
		.key('questions-actions')
		.children(
			h.button
				.class(kit.button)
				.attr('type', 'button')
				.on(
					'click',
					framing
						? PanelImageMessage.ClosedDrawer()
						: questions.length === 0
							? PanelImageMessage.WentBackToBrief()
							: PanelImageMessage.SkippedQuestions(),
				)
				.children(
					framing ? m.notNow() : questions.length === 0 ? m.changeBrief() : m.skipQuestions(),
				),
			h.button
				.class(kit.primary)
				.ref(SendButton)
				.attrs({
					type: 'submit',
					// Focus lands here when there is nothing to ask, past the line it approves.
					...(questions.length === 0 && { 'aria-describedby': PLAN_ID }),
				})
				.children(framing ? m.drawLandscape() : drawn ? m.redraw() : m.draw()),
		),
];

/**
 * Below a separator in the box (#803): make a version the image lacks, remove the version the
 * stage shows or the whole image, and Restore previous. A removal asks first.
 */
const imageChanges = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	slot: NonNullable<ReturnType<typeof slotOf>>,
	comic: Comic,
) => {
	const { image, words: slotWords } = slot;
	if (!image && !slot.hasPrevious) {
		return null;
	}
	const busy = running(model.request) || model.restoring !== null;
	const tabbed = (comic.imageFormat ?? 'both') === 'both';
	const both = image?.portrait !== undefined && image.landscape !== undefined;
	const button = (message: PanelImageMessage, label: string) =>
		h.button
			.class(kit.button)
			.attr('type', 'button')
			.disabled(busy)
			.on('click', message)
			.children(label);
	return [
		Separator(h, { element: h.div.class(styles.boxSeparator) }),
		h.div.class(styles.drawerActions).children(
			tabbed && image
				? VARIANT_ORDER.filter((variant) => !image[variant]).map((variant) =>
						button(PanelImageMessage.CreatedVariant({ variant }), slotWords.create[variant]()),
					)
				: null,
			tabbed && both
				? button(PanelImageMessage.AskedRemove({ variant: model.tab }), m.removeThisVersion())
				: null,
			image
				? h.button
						.class(kit.button)
						.ref(RemoveButton)
						.attr('type', 'button')
						.disabled(busy)
						.on('click', PanelImageMessage.AskedRemove({ variant: null }))
						.children(slotWords.remove())
				: null,
			slot.hasPrevious
				? button(PanelImageMessage.PressedRestore({ panelId: slot.id }), m.restorePrevious())
				: null,
		),
	];
};

/** Upload in the box: the user's own picture instead of a drawn one (REQ-584). */
const boxUpload = (h: Html.H<PanelImageMessage>, model: typeof PanelImageModel.Type) =>
	FileDrop(h, {
		props: {
			accept: IMAGE_TYPES,
			disabled: running(model.request) || model.uploading !== null,
		},
		onEmit: {
			Picked: ({ files: [file] }) =>
				file === undefined ? undefined : PanelImageMessage.PickedUpload({ file }),
			Rejected: () => PanelImageMessage.RejectedUpload(),
		},
		view: (drop) =>
			drop
				.root(h.span)
				.children(drop.trigger(h.button.class(kit.button)).children(m.uploadImage())),
	});

/**
 * A reference chip per character the panel can show (docs/v2/ux-proposal.md, "Generate
 * drawer"): off until the user picks one of the character's crops from other panels in its
 * menu, and off again with "No reference" (REQ-100-1, REQ-323-4, REQ-439-1).
 */
const referencesField = (h: Html.H<PanelImageMessage>, comic: Comic, drawer: Drawer) => {
	const choices = referenceChoices(comic, drawer.panelId);
	if (choices.length === 0) {
		return null;
	}
	return h.fieldset.class(styles.references).children(
		h.legend.class(styles.label).children(m.characterReferences()),
		h.div.class(styles.chips).children(
			choices.map(({ characterId, name, crops }) => {
				const chosenId = drawer.references.find(
					(chosen) => chosen.characterId === characterId,
				)?.imageId;
				const chosen = crops.find(({ image }) => image.id === chosenId);
				const items = [
					{ value: NO_REFERENCE, label: m.noReference(), checked: chosen === undefined },
					...crops.map(({ number, image }) => ({
						value: image.id,
						label: m.panelNumber({ number }),
						checked: image.id === chosenId,
					})),
				];
				const thumb = (head: (typeof crops)[number]['image']['head']) =>
					h.span.class(styles.chipThumb).children(
						StoredImage(h, {
							key: head.src,
							props: { src: head.src, alt: '', width: head.width, height: head.height },
						}),
					);
				return Menu(h, {
					key: characterId,
					props: { open: drawer.referenceMenu === characterId, items },
					onEmit: {
						RequestedOpen: () => PanelImageMessage.OpenedReferences({ characterId }),
						RequestedClose: () => PanelImageMessage.ClosedReferences(),
						Picked: ({ value }) =>
							PanelImageMessage.PickedReference({ characterId, imageId: value }),
						Highlighted: () => undefined,
						RequestedQuery: () => undefined,
						Settled: () => undefined,
					},
					view: (parts) =>
						h.div.children(
							parts
								.trigger({
									element: h.button
										.class(styles.refChip)
										.attrs({ type: 'button', 'data-on': chosen ? 'true' : 'false' }),
								})
								.children(
									h.span.class(styles.chipName).children(name),
									chosen ? thumb(chosen.image.head) : null,
									h.span.children(
										chosen ? m.panelNumber({ number: chosen.number }) : m.noReference(),
									),
								),
							parts.positioner(h.div.class(styles.menuPositioner)).children(
								parts.popup(h.div.class(kit.popup)).children(
									parts.radioGroup(h.div).children(
										items.map(({ value, label }) => {
											const crop = crops.find(({ image }) => image.id === value);
											return parts
												.radioItem({ element: h.div.class(kit.item), value })
												.children(crop ? thumb(crop.image.head) : null, label);
										}),
									),
								),
							),
						),
				});
			}),
		),
	);
};

/** The line under the photos: what is happening, or the limit once there are as many as fit. */
const photoNote = (drawer: Drawer) => {
	if (drawer.photoState === 'preparing') {
		return m.preparingPhoto();
	}
	return drawer.photos.length >= PANEL_PHOTO_MAX ? m.photoLimit() : m.photoNote();
};

/**
 * "Attach a photo" in the Generate drawer: up to PANEL_PHOTO_MAX photos go with this request
 * only and are never stored (REQ-354, REQ-551). A refused file says why next to the button
 * (REQ-354-7).
 */
const photoField = (h: Html.H<PanelImageMessage>, drawer: Drawer) =>
	FileDrop(h, {
		props: { accept: IMAGE_TYPES, multiple: true, disabled: drawer.photoState === 'preparing' },
		onEmit: {
			Picked: ({ files }) =>
				files.length === 0 ? undefined : PanelImageMessage.PickedPhoto({ files }),
			Rejected: () => PanelImageMessage.RejectedPhoto(),
		},
		view: (drop) =>
			drop.root(h.div.class(styles.photo)).children(
				drawer.photos.length === 0
					? null
					: h.div.class(styles.photoPreview).children(
							...drawer.photos.map((src, index) =>
								h.div.class(styles.photoItem).children(
									h.img.class(styles.photoImage).attrs({
										src,
										alt: m.attachedPhoto({ n: index + 1 }),
									}),
									h.button
										.class(kit.button)
										.attr('type', 'button')
										.on('click', PanelImageMessage.RemovedPhoto({ index }))
										.children(m.removePhoto({ n: index + 1 })),
								),
							),
						),
				drawer.photos.length < PANEL_PHOTO_MAX
					? drop
							.trigger(h.button.class(kit.button))
							.ref(AttachButton)
							.attr(
								'aria-describedby',
								drawer.photoState === 'refused'
									? 'panel-image-photo-error'
									: 'panel-image-photo-note',
							)
							.children(m.attachPhoto())
					: null,
				h.p
					.class(styles.hint)
					.attrs({ id: 'panel-image-photo-note', role: 'status' })
					.children(photoNote(drawer)),
				drawer.photoState === 'refused'
					? h.p
							.class(styles.error)
							.attrs({ id: 'panel-image-photo-error', role: 'alert' })
							.children(m.chooseImageFile())
					: null,
			),
	});

export const PanelImageNoDeps = Html.component({
	name: 'PanelImage',
	props: Schema.Struct({
		comic: ComicSchema,
		panelId: Schema.NullOr(Schema.String),
		/** Counts the editor's Draw and Redraw presses: each one opens the Redraw box (#802). */
		focusControls: Schema.optional(Schema.Number),
		/** What a phone's panel sheet said should change, which the box it opens starts with (#810). */
		drawText: Schema.optional(Schema.String),
		/** Counts Draw all landscapes presses in Cover and settings (#898). */
		drawLandscapes: Schema.optional(Schema.Number),
	}),
	model: PanelImageModel,
	message: PanelImageMessage,
	events: PanelImageEvents,
	// "Ask before drawing", from Settings (#880).
	queries: { loop: { query: GetAiLoop, args: () => ({}) } },
	// Read only so a language switch redraws it in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
}).make({
	onPropsChange: (props, previous) =>
		(props.drawLandscapes ?? 0) > (previous.drawLandscapes ?? 0)
			? PanelImageMessage.AskedLandscapes()
			: (props.focusControls ?? 0) > (previous.focusControls ?? 0)
				? PanelImageMessage.AskedFocusControls()
				: undefined,
	init: () => ({
		drawer: null,
		request: null,
		runs: 0,
		tab: 'portrait' as const,
		partial: null,
		removing: null,
		restoring: null,
		offered: null,
		changeFailed: null,
		uploading: null,
		uploadError: null,
		talk: {},
		asked: {},
		keeping: null,
		wide: false,
		ready: null,
		checked: null,
		landscapes: null,
		waiting: [],
	}),
	subscriptions: () => [
		HtmlSubscription.onMediaQuery('(min-width: 48em)', (wide) =>
			PanelImageMessage.ChangedWide({ wide }),
		),
	],
	update: {
		// The bottom bar's Draw or Redraw opens the box, which gives focus back to it (#802).
		AskedFocusControls: ($) => {
			const panelId = $.props.panelId;
			if (panelId === null || running($.model.request)) {
				return $.model;
			}
			const typed = $.props.drawText ?? '';
			return $.evolve({
				drawer: (drawer) => {
					// Draw asks for the brief: the box keeps what is typed, and the check makes way.
					const box =
						drawer?.panelId === panelId && drawer.step._tag !== 'Review'
							? { ...drawer, opener: DRAW_BUTTON_ID }
							: openBox($.props.comic, panelId, DRAW_BUTTON_ID);
					return typed === '' ? box : { ...box, instructions: typed };
				},
			});
		},
		ChangedWide: ($, { wide }) => $.evolve({ wide: () => wide }),
		// Close, Escape or a press outside: the Popover gives focus back to the opener.
		// The Kit gives focus back to the opener, but on a phone the image's actions are drawn
		// anew as the box closes, inside the selected panel's sheet, which would then take it
		// (#810): focus goes to Draw or Redraw again once they are drawn.
		ClosedDrawer: ($) => {
			// Closing while the AI reads the brief ends that too (#880).
			const closed = $.evolve({ drawer: () => null }).run(...stopReading($.model.drawer));
			return $.model.drawer?.opener === REDRAW_ID ? closed.run(focusGenerate) : closed;
		},
		ToggledDrawer: ($) => {
			const panelId = $.props.panelId;
			if (panelId === null || running($.model.request)) {
				return $.model;
			}
			return $.evolve({
				// Over the check of the image, Redraw opens its box in the check's place (#881).
				drawer: (drawer) =>
					drawer?.panelId === panelId && drawer.step._tag !== 'Review'
						? null
						: openBox($.props.comic, panelId, REDRAW_ID),
			}).run(...stopReading($.model.drawer));
		},
		ChangedInstructions: ($, { text }) =>
			$.evolve({ drawer: (drawer) => drawer && { ...drawer, instructions: text } }),
		OpenedReferences: ($, { characterId }) =>
			$.evolve({ drawer: (drawer) => drawer && { ...drawer, referenceMenu: characterId } }),
		ClosedReferences: ($) =>
			$.evolve({ drawer: (drawer) => drawer && { ...drawer, referenceMenu: null } }),
		// One crop per character: picking another replaces it, and "No reference" clears it.
		PickedReference: ($, { characterId, imageId }) =>
			$.evolve({
				drawer: (drawer) =>
					drawer && {
						...drawer,
						referenceMenu: null,
						references: [
							...drawer.references.filter((chosen) => chosen.characterId !== characterId),
							...(imageId === NO_REFERENCE ? [] : [{ characterId, imageId }]),
						],
					},
			}),
		ToggledCurrentImage: ($) =>
			$.evolve({
				drawer: (drawer) => drawer && { ...drawer, useCurrentImage: !drawer.useCurrentImage },
			}),
		// One request per comic at a time: a repeat while one runs starts nothing (REQ-032).
		Submitted: ($) => {
			const { drawer } = $.model;
			if (running($.model.request) || drawer === null) {
				return $.model;
			}
			// A photo still being scaled isn't sent half-ready.
			if (drawer.photoState === 'preparing') {
				return $.model;
			}
			const { step } = drawer;
			// The AI is reading the brief: a repeat starts nothing (REQ-032). The check has buttons
			// of its own, and nothing to submit.
			if (step._tag === 'Reading' || step._tag === 'Review') {
				return $.model;
			}
			// Next: the AI reads the brief first, and asks only about what is unclear (#880).
			if (step._tag === 'Brief' && asksFirst($.queries.loop, $.props.comic, drawer.panelId)) {
				return $.evolve({
					drawer: () => ({ ...drawer, step: { _tag: 'Reading' as const, framing: false } }),
				}).run(
					AskPanelQuestions.make({
						comicId: $.props.comic.id,
						panelId: drawer.panelId,
						instructions: drawer.instructions,
						useCurrentImage: drawer.useCurrentImage,
						references: drawer.references.map(({ characterId }) => characterId),
					}).pipe(Command.map((asked) => PanelImageMessage.GotQuestions(asked))),
					focusReadingCancel,
				);
			}
			// Draw landscape, with the framing picked: from the approved portrait (#882).
			if (step._tag === 'Questions' && step.framing) {
				const landscape = landscapeRequest(
					drawer.panelId,
					drawer.instructions,
					withAnswers('', step.questions, step.picks),
				);
				return $.evolve(startVariant(landscape))
					.run(requestImage($.props.comic.id, landscape))
					.emit(PanelImageEvents.Drawing({ panelId: landscape.panelId }));
			}
			const request = portraitFirst(
				$.queries.loop,
				$.props.comic,
				boxRequest($.props.comic, drawer, step._tag === 'Questions' ? step.picks : []),
			);
			return $.evolve(startDrawing(request))
				.run(requestImage($.props.comic.id, request))
				.emit(PanelImageEvents.Drawing({ panelId: request.panelId }));
		},
		// The box says what the AI will draw and waits for Draw, with or without questions: a
		// drawing costs time and money, so none starts that the user hasn't approved (#980).
		GotQuestions: ($, { plan, questions }) => {
			const { drawer } = $.model;
			if (drawer?.step._tag !== 'Reading' || running($.model.request)) {
				return $.model;
			}
			const { framing } = drawer.step;
			// The portrait was just approved, and its landscape follows from it (#882).
			if (framing && questions.length === 0) {
				const request = landscapeRequest(drawer.panelId, drawer.instructions);
				// The request waits for the box to close: see BoxClosed.
				return $.evolve(startVariant(request))
					.run(BoxClosing.make({}))
					.emit(PanelImageEvents.Drawing({ panelId: request.panelId }));
			}
			return $.evolve({
				drawer: () => ({
					...drawer,
					step: {
						_tag: 'Questions' as const,
						plan,
						questions,
						picks: questions.map(() => 0),
						framing,
					},
				}),
			}).run(questions.length === 0 ? focusSend : focusFirstAnswer);
		},
		BoxClosed: ($) => {
			const { request } = $.model;
			// Cancelled meanwhile: nothing is asked for.
			return request !== null && running(request)
				? $.run(requestImage($.props.comic.id, request))
				: $.model;
		},
		PickedAnswer: ($, { question, answer }) =>
			$.evolve({
				drawer: (drawer) =>
					drawer?.step._tag === 'Questions'
						? {
								...drawer,
								step: {
									...drawer.step,
									picks: drawer.step.picks.map((pick, index) =>
										index === question ? answer : pick,
									),
								},
							}
						: drawer,
			}),
		// Skip questions draws with the recommendations, whatever was picked.
		SkippedQuestions: ($) => {
			const { drawer } = $.model;
			if (drawer?.step._tag !== 'Questions' || drawer.step.framing || running($.model.request)) {
				return $.model;
			}
			const request = portraitFirst(
				$.queries.loop,
				$.props.comic,
				boxRequest($.props.comic, drawer, []),
			);
			return $.evolve(startDrawing(request))
				.run(requestImage($.props.comic.id, request))
				.emit(PanelImageEvents.Drawing({ panelId: request.panelId }));
		},
		// Back to the brief as it was, with focus on the button that sent it. Before a landscape
		// there is no brief to go back to: the box closes, and the portrait stays approved (#882).
		WentBackToBrief: ($) => {
			const { drawer } = $.model;
			if (drawer?.step._tag === 'Reading' && drawer.step.framing) {
				const closed = $.evolve({ drawer: () => null }).run(...stopReading(drawer));
				return drawer.opener === REDRAW_ID ? closed.run(focusGenerate) : closed;
			}
			return $.evolve({ drawer: (open) => open && { ...open, step: BRIEF } }).run(
				...stopReading(drawer),
				focusSend,
			);
		},
		// The check opens in the Redraw box's place, beside the panel it is about, if that panel
		// is still the one selected and nothing else has started meanwhile (#881).
		GotReview: ($, review) =>
			showsReview($.model, $.props, review) ? $.run(SettleReview.make(review)) : $.model,
		SettledReview: ($, { still, ...review }) => {
			if (!showsReview($.model, $.props, review)) {
				return $.model;
			}
			const { panelId, references, checks, instructions, part } = review;
			const number = panelPlace($.props.comic, panelId)?.number ?? null;
			return $.evolve({
				drawer: () => ({
					...openBox($.props.comic, panelId, REDRAW_ID),
					takeFocus: still,
					references,
					// Kept for what follows the check: the landscape's question and its own check.
					instructions,
					step: { _tag: 'Review' as const, checks, part },
				}),
				ready: () => null,
				checked: () => (still ? null : number),
			});
		},
		// A press outside closes the box and leaves focus to the kit, which keeps it on what was
		// pressed: a link opened with Enter is such a press, and Redraw taking focus a moment
		// later moved it from where the user had tabbed on to (#966).
		PressedOutside: ($) => $.evolve({ drawer: () => null }).run(...stopReading($.model.drawer)),
		// Redraw with that fixed: the image as it is, asked with each miss's fix (#881).
		PressedFix: ($) => {
			const { drawer } = $.model;
			if (drawer?.step._tag !== 'Review' || running($.model.request)) {
				return $.model;
			}
			const fixes = fixesOf(drawer.step.checks);
			// A landscape is drawn again from its portrait, which stays as approved (#882).
			if (drawer.step.part === 'landscape') {
				const landscape = landscapeRequest(drawer.panelId, drawer.instructions, fixes);
				return $.evolve(startVariant(landscape))
					.run(requestImage($.props.comic.id, landscape))
					.emit(PanelImageEvents.Drawing({ panelId: landscape.panelId }));
			}
			const request = portraitFirst($.queries.loop, $.props.comic, {
				panelId: drawer.panelId,
				instructions: fixes,
				useCurrentImage: true,
				photos: [],
				references: drawer.references,
				variant: null,
				replaces: true,
				failure: null,
			});
			return $.evolve(startDrawing(request))
				.run(requestImage($.props.comic.id, request))
				.emit(PanelImageEvents.Drawing({ panelId: request.panelId }));
		},
		PressedApprove: ($) => {
			const { drawer } = $.model;
			if (drawer?.step._tag !== 'Review') {
				return $.model;
			}
			const { panelId } = drawer;
			const approve = ApprovePanelImage.make({
				comicId: $.props.comic.id,
				panelIds: [panelId],
			}).pipe(
				Command.match({
					onSuccess: () => PanelImageMessage.Approved(),
					onFailure: () => PanelImageMessage.FailedApprove({ panelId }),
				}),
			);
			const approved = {
				changeFailed: () => null,
				waiting: (waiting: ReadonlyArray<string>) => waiting.filter((id) => id !== panelId),
			};
			// A portrait whose panel kept its landscape is only approved: an out-of-date landscape
			// is redrawn when the user asks for it, never by itself (#883).
			const hasLandscape =
				$.props.comic.panels.find(({ id }) => id === panelId)?.image?.landscape !== undefined;
			if (drawer.step.part !== 'portrait' || hasLandscape || running($.model.request)) {
				const closed = $.evolve({ drawer: () => null, ...approved }).run(approve);
				return drawer.opener === REDRAW_ID ? closed.run(focusGenerate) : closed;
			}
			// Approve portrait: its landscape is drawn from it (#882), after one question at most,
			// about the framing, while "Ask before drawing" is on.
			if (asksFirst($.queries.loop, $.props.comic, panelId)) {
				return $.evolve({
					drawer: () => ({ ...drawer, step: { _tag: 'Reading' as const, framing: true } }),
					...approved,
				}).run(
					approve,
					AskPanelQuestions.make({
						comicId: $.props.comic.id,
						panelId,
						instructions: drawer.instructions,
						useCurrentImage: false,
						references: [],
						framing: true,
					}).pipe(Command.map((asked) => PanelImageMessage.GotQuestions(asked))),
					focusReadingCancel,
				);
			}
			const landscape = landscapeRequest(panelId, drawer.instructions);
			return $.evolve({ ...startVariant(landscape), ...approved })
				.run(approve, requestImage($.props.comic.id, landscape))
				.emit(PanelImageEvents.Drawing({ panelId }));
		},
		// Every portrait that waits is approved in one write, and their landscapes are drawn one
		// after another, with no question or check each: the user has looked at them all (#882).
		PressedApproveAll: ($) => {
			const panelIds = waitingPortraits($.model, $.props.comic);
			const [first, ...next] = panelIds;
			if (first === undefined || running($.model.request)) {
				return $.model;
			}
			const request = variantRequest(first, 'landscape');
			return $.evolve({
				...startVariant(request),
				landscapes: () => ({ next, total: panelIds.length }),
				waiting: () => [],
				changeFailed: () => null,
			})
				.run(
					ApprovePanelImage.make({ comicId: $.props.comic.id, panelIds }).pipe(
						Command.match({
							onSuccess: () => PanelImageMessage.Approved(),
							onFailure: () => PanelImageMessage.FailedApprove({ panelId: first }),
						}),
					),
					requestImage($.props.comic.id, request),
				)
				.emit(PanelImageEvents.Drawing({ panelId: first }));
		},
		DismissedWaiting: ($) => $.evolve({ waiting: () => [] }),
		Approved: ($) => $.model,
		FailedApprove: ($, { panelId }) =>
			$.evolve({ changeFailed: () => ({ panelId, change: 'approve' as const }) }),
		// Redraw, on a check with nothing off: the box as Redraw opens it, with focus in its field.
		PressedRedrawInstead: ($) => {
			const { drawer } = $.model;
			if (drawer?.step._tag !== 'Review') {
				return $.model;
			}
			return $.evolve({
				drawer: () => ({ ...openBox($.props.comic, drawer.panelId, drawer.opener) }),
			}).run(focusInstructions);
		},
		// Draw my picture: the scene, speech and boxes of words, with the panel's characters
		// and their latest crops, and no instruction (#755).
		RequestedDrawing: ($) => {
			const { comic, panelId } = $.props;
			// A kids cover: from the title, the characters and every scene, with no word gate (#758).
			if (panelId === COVER_ID) {
				if (running($.model.request)) {
					return $.model;
				}
				const cover = {
					panelId,
					...EMPTY_DRAFT,
					variant: null,
					replaces: comic.cover !== undefined,
					failure: null,
				};
				return $.evolve({ request: () => cover, partial: () => null, runs: (n) => n + 1 })
					.run(requestImage(comic.id, cover))
					.emit(PanelImageEvents.Drawing({ panelId }));
			}
			const place = panelId === null ? null : panelPlace(comic, panelId);
			if (
				place === null ||
				running($.model.request) ||
				countWords(place.panel.visualDescription) < WORDS_TO_DRAW
			) {
				return $.model;
			}
			const request = {
				panelId: place.panel.id,
				...EMPTY_DRAFT,
				references: kidsReferences(comic, place.panel),
				variant: null,
				replaces: place.panel.image !== undefined,
				failure: null,
			};
			return $.evolve({
				request: () => request,
				drawer: () => null,
				partial: () => null,
				runs: (n) => n + 1,
				ready: () => null,
			})
				.run(requestImage(comic.id, request))
				.emit(PanelImageEvents.Drawing({ panelId: request.panelId }));
		},
		ChangedTalk: ($, { text }) => {
			const panelId = $.props.panelId;
			return panelId === null
				? $.model
				: $.evolve({ talk: (talk) => ({ ...talk, [panelId]: text }) });
		},
		// The chip starts a sentence and the child finishes it, so focus goes back to the field.
		PickedTip: ($, { starter }) => {
			const panelId = $.props.panelId;
			if (panelId === null) {
				return $.model;
			}
			return $.evolve({
				talk: (talk) => ({ ...talk, [panelId]: withStarter(talk[panelId] ?? '', starter) }),
			}).run(focusTalk);
		},
		// Redraw my picture: from the current picture, with what the child said (#757).
		RequestedRedraw: ($) => {
			const { comic, panelId } = $.props;
			const target = kidsTarget(comic, panelId);
			const text = target === null ? '' : ($.model.talk[target.id] ?? '').trim();
			if (target === null || text === '' || running($.model.request) || !target.drawn) {
				return $.model;
			}
			const request = {
				panelId: target.id,
				...EMPTY_DRAFT,
				instructions: text,
				useCurrentImage: true,
				references: target.references,
				variant: null,
				replaces: true,
				failure: null,
			};
			return $.evolve({
				request: () => request,
				talk: (talk) => ({ ...talk, [request.panelId]: '' }),
				asked: (asked) => ({ ...asked, [request.panelId]: text }),
				changeFailed: () => null,
				runs: (n) => n + 1,
				ready: () => null,
			})
				.run(requestImage(comic.id, request))
				.emit(PanelImageEvents.Drawing({ panelId: request.panelId }));
		},
		PressedKeep: ($, { panelId }) => {
			if ($.model.keeping !== null || $.model.restoring !== null) {
				return $.model;
			}
			return $.evolve({ keeping: () => panelId, changeFailed: () => null }).run(
				KeepPanelImage.make({ comicId: $.props.comic.id, panelId }).pipe(
					Command.match({
						onSuccess: () => PanelImageMessage.Kept(),
						onFailure: () => PanelImageMessage.FailedKeep(),
					}),
					// The choice is gone before focus moves to the field under the picture.
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		Kept: ($) => {
			const shown = $.model.keeping === $.props.panelId;
			const done = $.evolve({ keeping: () => null });
			return shown ? done.run(focusTalk) : done;
		},
		FailedKeep: ($) => {
			const panelId = $.model.keeping;
			return $.evolve({
				keeping: () => null,
				changeFailed: () => (panelId === null ? null : { panelId, change: 'keep' as const }),
			});
		},
		PickedVariant: ($, { variant }) => $.evolve({ tab: variant }),
		// Makes only the variant the image lacks; the other stays as it is (REQ-279-1).
		CreatedVariant: ($, { variant }) => {
			const panelId = $.props.panelId;
			if (panelId === null || running($.model.request)) {
				return $.model;
			}
			const request = variantRequest(panelId, variant);
			return $.evolve(startVariant(request))
				.run(requestImage($.props.comic.id, request))
				.emit(PanelImageEvents.Drawing({ panelId }));
		},
		// Each landscape a Pages comic lacks, drawn from its portrait as it is, one after another
		// (#898): no questions or review, since the portrait was approved already.
		AskedLandscapes: ($) => {
			const [first, ...next] = panelsNeedingLandscape($.props.comic).map(({ id }) => id);
			if (first === undefined || running($.model.request)) {
				return $.model;
			}
			const request = variantRequest(first, 'landscape');
			return $.evolve({
				...startVariant(request),
				landscapes: () => ({ next, total: next.length + 1 }),
			})
				.run(requestImage($.props.comic.id, request))
				.emit(PanelImageEvents.Drawing({ panelId: first }));
		},
		// Focus goes to the new image only where it shows: the user may be on another panel.
		Drew: ($, { failedVariant }) => {
			const request = $.model.request;
			const landscapes = $.model.landscapes;
			// Draw all landscapes goes on to the next panel; the last one ends it as any drawing.
			const [following, ...rest] = landscapes?.next ?? [];
			if (landscapes !== null && following !== undefined && failedVariant === null) {
				const next = variantRequest(following, 'landscape');
				return $.evolve({
					...startVariant(next),
					landscapes: () => ({ next: rest, total: landscapes.total }),
				})
					.run(requestImage($.props.comic.id, next))
					.emit(PanelImageEvents.Drawing({ panelId: following }));
			}
			const drawn = request?.panelId === $.props.panelId;
			const made = failedVariant === 'portrait' ? 'landscape' : 'portrait';
			// A kids redraw shows both pictures to choose from instead of the toast (#757).
			const replaced = request?.replaces && !$.props.comic.kids ? request.panelId : null;
			// The AI looks at what it drew (#881): not at a version that failed, nor during a run.
			const part =
				request && failedVariant === null && landscapes === null
					? reviewPart($.queries.loop, $.props.comic, request)
					: null;
			const done = $.evolve({
				request: () => null,
				landscapes: () => null,
				// A portrait drawn alone waits for approval, and then for its landscape (#882).
				...(request && part === 'portrait'
					? {
							waiting: (waiting: ReadonlyArray<string>) => [
								...waiting.filter((id) => id !== request.panelId),
								request.panelId,
							],
						}
					: {}),
				...(replaced === null ? {} : { offered: () => replaced }),
				// The tab shows what came; a variant that didn't come is offered again (REQ-103-3).
				...(failedVariant && request
					? {
							partial: () => ({ panelId: request.panelId, variant: failedVariant }),
							tab: () => made,
						}
					: {}),
			})
				.run(...(replaced === null ? [] : [offerRestore($.props.comic, replaced)]))
				.emit(PanelImageEvents.Drawing({ panelId: null }));
			// A kids comic draws in place, where the new picture takes focus (#757).
			if ($.props.comic.kids) {
				return drawn ? done.run(focusImage) : done;
			}
			if (!request) {
				return done;
			}
			const settled = done.run(SettleDrawing.make({ panelId: request.panelId }));
			if (part === null) {
				return settled;
			}
			// Its answer comes as a check beside the panel. A landscape is checked against the
			// portrait it was drawn from, with what both were asked with (#882).
			const brief = request.brief ?? '';
			return settled.run(
				ReviewPanelImage.make({
					comicId: $.props.comic.id,
					panelId: request.panelId,
					instructions:
						part === 'landscape'
							? [brief, request.instructions].filter((line) => line !== '').join('\n')
							: request.instructions,
					references: request.references.map(({ characterId }) => characterId),
					...(part === 'landscape' && { fromPortrait: true }),
				}).pipe(
					Command.map(({ checks }) =>
						PanelImageMessage.GotReview({
							panelId: request.panelId,
							references: request.references,
							checks,
							instructions: part === 'landscape' ? brief : request.instructions,
							part,
						}),
					),
				),
			);
		},
		SettledDrawing: ($, { panelId, still }) => {
			if (still && panelId === $.props.panelId) {
				return $.run(focusImage);
			}
			const number = panelPlace($.props.comic, panelId)?.number ?? null;
			return number === null ? $.model : $.evolve({ ready: () => number });
		},
		Failed: ($, { reason, details }) =>
			$.evolve({
				request: (request) => request && { ...request, failure: { reason, details } },
			}).emit(PanelImageEvents.Drawing({ panelId: null })),
		// Cancel ends Draw all landscapes too: what was drawn stays, the rest still need theirs.
		Cancelled: ($) =>
			$.evolve({ request: () => null, landscapes: () => null })
				.run(Command.interrupt(CreatePanelImage), focusGenerate)
				.emit(PanelImageEvents.Drawing({ panelId: null })),
		TriedAgain: ($) => {
			const { request } = $.model;
			if (request === null || running(request)) {
				return $.model;
			}
			return $.evolve({ request: () => ({ ...request, failure: null }), runs: (n) => n + 1 })
				.run(requestImage($.props.comic.id, request))
				.emit(PanelImageEvents.Drawing({ panelId: request.panelId }));
		},
		// The drawer opens again with everything asked, the photo too (REQ-354-9).
		// Closing a failure ends Draw all landscapes: the panels left still say they need one.
		ClosedFailure: ($) => {
			const request = $.model.request;
			// A child's words go back into Talk to the AI, ready to say differently (#757).
			if (request !== null && $.props.comic.kids && request.instructions !== '') {
				const { panelId, instructions } = request;
				return $.evolve({
					request: () => null,
					landscapes: () => null,
					talk: (talk) => ({ ...talk, [panelId]: instructions }),
				}).run(focusTalk);
			}
			if (request === null || request.variant !== null) {
				return $.evolve({ request: () => null, landscapes: () => null }).run(focusGenerate);
			}
			const draft = Struct.omit(request, [
				'variant',
				'replaces',
				'failure',
				'scene',
				'portraitOnly',
				'brief',
			]);
			return $.evolve({
				request: () => null,
				landscapes: () => null,
				// It opens again with what was asked, and focus stays on Redraw (REQ-447-4).
				drawer: () => ({
					...draft,
					opener: REDRAW_ID,
					takeFocus: false,
					photoState: 'none' as const,
					referenceMenu: null,
					step: BRIEF,
				}),
			}).run(focusGenerate);
		},
		// The photos are scaled down in the browser and kept only in the drawer (REQ-354-6, -8). A
		// bigger pick than the room left is cut short, so the drawer never holds more (REQ-551-1).
		PickedPhoto: ($, { files }) => {
			const { drawer } = $.model;
			if (drawer === null) {
				return $.model;
			}
			const chosen = files.slice(0, PANEL_PHOTO_MAX - drawer.photos.length);
			if (chosen.length === 0) {
				return $.model;
			}
			return $.evolve({
				drawer: (current) => current && { ...current, photoState: 'preparing' },
			}).run(
				PreparePhoto.make({ files: chosen }).pipe(
					Command.match({
						onSuccess: ({ dataUrls }) => PanelImageMessage.PreparedPhotos({ dataUrls }),
						onFailure: () => PanelImageMessage.FailedPhoto(),
					}),
				),
			);
		},
		// A refused file keeps the photos already attached.
		RejectedPhoto: ($) =>
			$.evolve({
				drawer: (drawer) => drawer && { ...drawer, photoState: 'refused' },
			}),
		PreparedPhotos: ($, { dataUrls }) =>
			$.evolve({
				drawer: (drawer) =>
					drawer && {
						...drawer,
						photos: [...drawer.photos, ...dataUrls].slice(0, PANEL_PHOTO_MAX),
						photoState: 'none',
					},
			}),
		FailedPhoto: ($) =>
			$.evolve({
				drawer: (drawer) => drawer && { ...drawer, photoState: 'refused' },
			}),
		// Focus goes back to "Attach a photo", which is always there after a removal (one of
		// fewer than the most) and never to the removed button.
		RemovedPhoto: ($, { index }) =>
			$.evolve({
				drawer: (drawer) =>
					drawer && { ...drawer, photos: drawer.photos.filter((_, i) => i !== index) },
			}).run(focusAttach),
		// One upload at a time, and none while an image is being made for this panel.
		PickedUpload: ($, { file }) => {
			const panelId = $.props.panelId;
			if (panelId === null || $.model.uploading !== null || $.model.request?.panelId === panelId) {
				return $.model;
			}
			return $.evolve({
				uploading: () => ({ panelId, replaces: hasImage($.props.comic, panelId) }),
				uploadError: () => null,
			}).run(
				UploadPanelImage.make({ comicId: $.props.comic.id, panelId, file }).pipe(
					Command.match({
						onSuccess: (variant) => PanelImageMessage.Uploaded({ variant }),
						onFailure: ({ reason }) => PanelImageMessage.FailedUpload({ reason }),
					}),
					// The new image is in the comic before focus moves to it.
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		RejectedUpload: ($) => {
			const panelId = $.props.panelId;
			return panelId === null
				? $.model
				: $.evolve({ uploadError: () => ({ panelId, reason: 'unreadable' as const }) });
		},
		// Focus goes to the new image only where it shows: the user may be on another panel.
		Uploaded: ($, { variant }) => {
			const upload = $.model.uploading;
			const replaced = upload?.replaces ? upload.panelId : null;
			const done = $.evolve({
				uploading: () => null,
				tab: variant,
				partial: () => null,
				...(replaced === null ? {} : { offered: () => replaced }),
			}).run(...(replaced === null ? [] : [offerRestore($.props.comic, replaced)]));
			return upload?.panelId === $.props.panelId ? done.run(focusImage) : done;
		},
		FailedUpload: ($, { reason }) => {
			const panelId = $.model.uploading?.panelId ?? null;
			return $.evolve({
				uploading: () => null,
				uploadError: () => (panelId === null ? null : { panelId, reason }),
			});
		},
		AskedRemove: ($, { variant }) => {
			const panelId = $.props.panelId;
			if (panelId === null || running($.model.request)) {
				return $.model;
			}
			return $.evolve({
				removing: () => ({ panelId, variant, confirmed: false }),
				changeFailed: () => null,
			});
		},
		CancelledRemove: ($) => $.evolve({ removing: () => null }).run(focusRemove),
		// A second confirm while the first is removing does nothing.
		ConfirmedRemove: ($) => {
			const removing = $.model.removing;
			if (removing === null || removing.confirmed) {
				return $.model;
			}
			return $.evolve({ removing: () => ({ ...removing, confirmed: true }) }).run(
				RemovePanelImage.make({
					comicId: $.props.comic.id,
					panelId: removing.panelId,
					variant: removing.variant,
				}).pipe(
					Command.match({
						onSuccess: () => PanelImageMessage.Removed(),
						onFailure: () => PanelImageMessage.FailedRemove(),
					}),
					// The image is gone from the comic before the dialog's answer shows.
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		// One variant gone: the tab moves to the one left. The whole image gone: there is nothing
		// left to restore (REQ-176-2). Removed from the Redraw box, focus stays in it, on its own
		// Redraw or Draw (#803); else it goes to the image, or to the stage's Draw.
		Removed: ($) => {
			const removing = $.model.removing;
			const variant = removing?.variant ?? null;
			if (variant !== null) {
				return $.evolve({ removing: () => null, tab: other(variant) }).run(
					$.model.drawer ? focusSend : focusImage,
				);
			}
			const withdrawn = $.model.offered !== null && $.model.offered === removing?.panelId;
			return $.evolve({
				removing: () => null,
				partial: () => null,
				...(withdrawn ? { offered: () => null } : {}),
			}).run(...(withdrawn ? [withdrawOffer] : []), $.model.drawer ? focusSend : focusGenerate);
		},
		FailedRemove: ($) => {
			const removing = $.model.removing;
			return $.evolve({
				removing: () => null,
				changeFailed: () =>
					removing && {
						panelId: removing.panelId,
						change: removing.variant === null ? ('image' as const) : ('version' as const),
					},
			}).run(focusRemove);
		},
		// From the stage or the toast, on whichever panel that one offers. A repeat does nothing.
		PressedRestore: ($, { panelId }) => {
			if ($.model.restoring !== null) {
				return $.model;
			}
			const withdrawn = $.model.offered === panelId;
			return $.evolve({
				restoring: () => panelId,
				changeFailed: () => null,
				partial: () => null,
				...(withdrawn ? { offered: () => null } : {}),
			}).run(
				...(withdrawn ? [withdrawOffer] : []),
				RestorePanelImage.make({ comicId: $.props.comic.id, panelId }).pipe(
					Command.match({
						onSuccess: () => PanelImageMessage.Restored(),
						onFailure: () => PanelImageMessage.FailedRestore(),
					}),
					// The image is back before focus moves.
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		// "Restore previous" is gone with its step, so focus goes to Generate (REQ-176-1).
		Restored: ($) => {
			const shown = $.model.restoring === $.props.panelId;
			const done = $.evolve({ restoring: () => null });
			// A kids panel's last picture is back, with Talk to the AI under it (#757).
			const target = $.props.comic.kids ? focusTalk : $.model.drawer ? focusSend : focusGenerate;
			return shown ? done.run(target) : done;
		},
		FailedRestore: ($) => {
			const panelId = $.model.restoring;
			return $.evolve({
				restoring: () => null,
				changeFailed: () => (panelId === null ? null : { panelId, change: 'restore' as const }),
			});
		},
		DismissedOffer: ($) => $.evolve({ offered: () => null }),
	},
	view: (h, model) =>
		withRestoreToast(h, {
			body: h.props.comic.kids
				? kidsStage(h, model, h.props)
				: [
						stage(h, model, h.props, h.queries.loop),
						statusBar(h, model, h.props.comic),
						// Always drawn, so a panel that is ready while focus is elsewhere is heard.
						h.p
							.class(cardStyles.visuallyHidden)
							.attr('role', 'status')
							.children(
								model.checked !== null
									? m.panelChecked({ number: model.checked })
									: model.ready === null
										? ''
										: m.panelReady({ number: model.ready }),
							),
					],
			onRestore: PanelImageMessage.PressedRestore({ panelId: model.offered ?? '' }),
			onDismissed: () => PanelImageMessage.DismissedOffer(),
		}),
});

export const PanelImage = PanelImageNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			CreatePanelImage.layer,
			RemovePanelImage.layer,
			RestorePanelImage.layer,
			KeepPanelImage.layer,
			AskPanelQuestions.layer,
			ReviewPanelImage.layer,
			ApprovePanelImage.layer,
			GetAiLoop.layer,
			OfferRestore.layer.pipe(Layer.provideMerge(Toaster.layer)),
			UploadPanelImage.layer,
			PreparePhoto.layer,
		),
	),
);
