import { Command } from 'effect/ui';
import { ApprovePanelImage } from '#lib/features/panels/client/approve-panel-image.ts';
import { AskPanelQuestions } from '#lib/features/panels/client/ask-panel-questions.ts';
import type { Comic } from '#lib/types/comic.ts';
import { fixesOf } from '../panel-answers';
import { panelPlace } from '../selection';
import { PanelImageDef, PanelImageEvents, PanelImageMessage, type PanelImageModel } from './model';
import {
	asksFirst,
	drawsFromPortrait,
	landscapeRequest,
	openBox,
	portraitFirst,
	requestImage,
	running,
	showsReview,
	startDrawing,
	startVariant,
	tabAfter,
	tabMoved,
	variantRequest,
	waitingPortraits,
} from './drawing';
import {
	REDRAW_ID,
	SettleReview,
	focusGenerate,
	focusInstructions,
	focusReadingCancel,
} from './focus';

/**
 * The box a portrait is approved from: the check that is open, or for Draw on the Landscape tab
 * (#1057), which opens none, one as that check would be. `null` while neither is there, so a
 * repeat starts nothing.
 */
const approving = (
	{ drawer, request, tab }: typeof PanelImageModel.Type,
	{ comic, panelId }: { readonly comic: Comic; readonly panelId: string | null },
) => {
	if (drawer !== null && drawer.panelId === panelId) {
		const { step } = drawer;
		return step._tag === 'Review' ? { ...drawer, step } : null;
	}
	if (panelId === null || running(request) || !drawsFromPortrait(comic, panelId, tab)) {
		return null;
	}
	return {
		...openBox(comic, panelId, REDRAW_ID),
		step: { _tag: 'Review' as const, checks: [], part: 'portrait' as const },
	};
};

/** What the AI found in the picture it drew, and approving it (#881, #882). */
export const reviewUpdates = {
	// The check opens in the Redraw box's place, beside the panel it is about, if that panel
	// is still the one selected and nothing else has started meanwhile (#881).
	GotReview: PanelImageDef.update('GotReview', ($, review) =>
		showsReview($.model, $.props, review) ? $.run(SettleReview.make(review)) : $.model,
	),
	SettledReview: PanelImageDef.update('SettledReview', ($, { still, ...review }) => {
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
	}),
	// Redraw with that fixed: the image as it is, asked with each miss's fix (#881).
	PressedFix: PanelImageDef.update('PressedFix', ($) => {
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
				.emit(
					PanelImageEvents.Drawing({ panelId: landscape.panelId }),
					...tabMoved($.model.tab, tabAfter($.model.tab, landscape)),
				);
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
			.emit(
				PanelImageEvents.Drawing({ panelId: request.panelId }),
				...tabMoved($.model.tab, tabAfter($.model.tab, request)),
			);
	}),
	// Approve portrait, in its check, or Draw on a Landscape tab with no image (#1057): the same
	// approval, and the landscape drawn from the portrait.
	PressedApprove: PanelImageDef.update('PressedApprove', ($) => {
		const drawer = approving($.model, $.props);
		if (drawer === null) {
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
			.emit(
				PanelImageEvents.Drawing({ panelId }),
				...tabMoved($.model.tab, tabAfter($.model.tab, landscape)),
			);
	}),
	// Every portrait that waits is approved in one write, and their landscapes are drawn one
	// after another, with no question or check each: the user has looked at them all (#882).
	PressedApproveAll: PanelImageDef.update('PressedApproveAll', ($) => {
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
			.emit(
				PanelImageEvents.Drawing({ panelId: first }),
				...tabMoved($.model.tab, tabAfter($.model.tab, request)),
			);
	}),
	DismissedWaiting: PanelImageDef.update('DismissedWaiting', ($) =>
		$.evolve({ waiting: () => [] }),
	),
	Approved: PanelImageDef.update('Approved', ($) => $.model),
	FailedApprove: PanelImageDef.update('FailedApprove', ($, { panelId }) =>
		$.evolve({ changeFailed: () => ({ panelId, change: 'approve' as const }) }),
	),
	// Redraw, on a check with nothing off: the box as Redraw opens it, with focus in its field.
	PressedRedrawInstead: PanelImageDef.update('PressedRedrawInstead', ($) => {
		const { drawer } = $.model;
		if (drawer?.step._tag !== 'Review') {
			return $.model;
		}
		return $.evolve({
			drawer: () => ({ ...openBox($.props.comic, drawer.panelId, drawer.opener) }),
		}).run(focusInstructions);
	}),
};
