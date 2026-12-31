import { Struct } from 'effect';
import { Command } from 'effect/ui';
import { ReviewPanelImage } from '#lib/features/panels/client/review-panel-image.ts';
import { CreatePanelImage } from '#lib/features/panels/client/create-panel-image.ts';
import { panelPlace } from '../selection';
import { panelsNeedingLandscape } from '../needs-image';
import type { ImageVariant } from '#lib/types/comic.ts';
import {
	BRIEF,
	PanelImageDef,
	PanelImageEvents,
	PanelImageMessage,
	type Request,
	type ReviewPart,
} from './model';
import {
	other,
	requestImage,
	reviewPart,
	running,
	startVariant,
	tabAfter,
	tabMoved,
	variantRequest,
} from './drawing';
import { offerRestore } from './restore-offer';
import { REDRAW_ID, SettleDrawing, focusGenerate, focusImage, focusTalk } from './focus';

/** A portrait drawn alone waits for approval, and then for its landscape (#882). */
const nowWaiting = (panelId: string) => ({
	waiting: (waiting: ReadonlyArray<string>) => [...waiting.filter((id) => id !== panelId), panelId],
});

/**
 * The panel whose earlier picture is offered back in a toast. A kids redraw shows both
 * pictures to choose from instead (#757).
 */
const replacedBy = (request: Request | null, kids: boolean) =>
	request?.replaces && !kids ? request.panelId : null;

/** The tab shows what came; a variant that didn't come is offered again (REQ-103-3). */
const partly = (panelId: string, failed: ImageVariant) => {
	const made: ImageVariant = failed === 'portrait' ? 'landscape' : 'portrait';
	return { partial: () => ({ panelId, variant: failed }), tab: () => made };
};

/**
 * The AI's look at what it drew: its answer comes as a check beside the panel. A landscape is
 * checked against the portrait it was drawn from, with what both were asked with (#882).
 */
const reviewOf = (comicId: string, request: Request, part: ReviewPart) => {
	const brief = request.brief ?? '';
	const landscape = part === 'landscape';
	const both = [brief, request.instructions].filter((line) => line !== '').join('\n');
	return ReviewPanelImage.make({
		comicId,
		panelId: request.panelId,
		instructions: landscape ? both : request.instructions,
		references: request.references.map(({ characterId }) => characterId),
		...(landscape && { fromPortrait: true }),
	}).pipe(
		Command.map(({ checks }) =>
			PanelImageMessage.GotReview({
				panelId: request.panelId,
				references: request.references,
				checks,
				instructions: landscape ? brief : request.instructions,
				part,
			}),
		),
	);
};

/** The image request: how it goes, ends, fails and is tried again. */
export const requestUpdates = {
	PickedVariant: PanelImageDef.update('PickedVariant', ($, { variant }) =>
		$.evolve({ tab: variant }).emit(...tabMoved($.model.tab, variant)),
	),
	// Makes only the variant the image lacks; the other stays as it is.
	CreatedVariant: PanelImageDef.update('CreatedVariant', ($, { variant }) => {
		const panelId = $.props.panelId;
		if (panelId === null || running($.model.request)) {
			return $.model;
		}
		const request = variantRequest(panelId, variant);
		return $.evolve(startVariant(request))
			.run(requestImage($.props.comic.id, request))
			.emit(
				PanelImageEvents.Drawing({ panelId }),
				...tabMoved($.model.tab, tabAfter($.model.tab, request)),
			);
	}),
	// Each landscape a Pages comic lacks, drawn from its portrait as it is, one after another
	// (#898): no questions or review, since the portrait was approved already.
	AskedLandscapes: PanelImageDef.update('AskedLandscapes', ($) => {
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
			.emit(
				PanelImageEvents.Drawing({ panelId: first }),
				...tabMoved($.model.tab, tabAfter($.model.tab, request)),
			);
	}),
	// Focus goes to the new image only where it shows: the user may be on another panel.
	Drew: PanelImageDef.update('Drew', ($, { failedVariant }) => {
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
				.emit(
					PanelImageEvents.Drawing({ panelId: following }),
					...tabMoved($.model.tab, tabAfter($.model.tab, next)),
				);
		}
		const drawn = request?.panelId === $.props.panelId;
		const replaced = replacedBy(request, $.props.comic.kids === true);
		// The AI looks at what it drew (#881): not at a version that failed, nor during a run.
		const part =
			request && failedVariant === null && landscapes === null
				? reviewPart($.queries.loop, $.props.comic, request)
				: null;
		// A variant that failed leaves the tab on the one that came (partly).
		const tab = failedVariant && request ? other(failedVariant) : $.model.tab;
		const done = $.evolve({
			request: () => null,
			landscapes: () => null,
			...(request && part === 'portrait' ? nowWaiting(request.panelId) : {}),
			...(replaced === null ? {} : { offered: () => replaced }),
			...(failedVariant && request ? partly(request.panelId, failedVariant) : {}),
		})
			.run(...(replaced === null ? [] : [offerRestore($.props.comic, replaced)]))
			.emit(PanelImageEvents.Drawing({ panelId: null }), ...tabMoved($.model.tab, tab));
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
		return settled.run(reviewOf($.props.comic.id, request, part));
	}),
	SettledDrawing: PanelImageDef.update('SettledDrawing', ($, { panelId, still }) => {
		if (still && panelId === $.props.panelId) {
			return $.run(focusImage);
		}
		const number = panelPlace($.props.comic, panelId)?.number ?? null;
		return number === null ? $.model : $.evolve({ ready: () => number });
	}),
	Failed: PanelImageDef.update('Failed', ($, { reason, details }) =>
		$.evolve({
			request: (request) => request && { ...request, failure: { reason, details } },
		}).emit(PanelImageEvents.Drawing({ panelId: null })),
	),
	// Cancel ends Draw all landscapes too: what was drawn stays, the rest still need theirs.
	Cancelled: PanelImageDef.update('Cancelled', ($) =>
		$.evolve({ request: () => null, landscapes: () => null })
			.run(Command.interrupt(CreatePanelImage), focusGenerate)
			.emit(PanelImageEvents.Drawing({ panelId: null })),
	),
	TriedAgain: PanelImageDef.update('TriedAgain', ($) => {
		const { request } = $.model;
		if (request === null || running(request)) {
			return $.model;
		}
		return $.evolve({ request: () => ({ ...request, failure: null }), runs: (n) => n + 1 })
			.run(requestImage($.props.comic.id, request))
			.emit(PanelImageEvents.Drawing({ panelId: request.panelId }));
	}),
	// The drawer opens again with everything asked, the photo too (REQ-354-9).
	// Closing a failure ends Draw all landscapes: the panels left still say they need one.
	ClosedFailure: PanelImageDef.update('ClosedFailure', ($) => {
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
			// It opens again with what was asked, and focus stays on Redraw.
			drawer: () => ({
				...draft,
				opener: REDRAW_ID,
				takeFocus: false,
				photoState: 'none' as const,
				referenceMenu: null,
				step: BRIEF,
			}),
		}).run(focusGenerate);
	}),
};
