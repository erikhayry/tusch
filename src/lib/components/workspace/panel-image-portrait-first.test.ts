// A Pages comic's portrait is drawn and approved before its landscape (#882), which goes out of date
// when the portrait is drawn again (#883).
import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Component } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { OfferRestore } from '../restore-toast/restore-toast';
import { ApprovePanelImage } from '#lib/features/panels/client/approve-panel-image.ts';
import { AskPanelQuestions } from '#lib/features/panels/client/ask-panel-questions.ts';
import { CreatePanelImage } from '#lib/features/panels/client/create-panel-image.ts';
import { GenerationFailure } from '#lib/features/comics/client/generation-failure.ts';
import { ReviewPanelImage } from '#lib/features/panels/client/review-panel-image.ts';
import type { PanelCheck } from '#lib/features/panels/contracts/panel-review.ts';
import type { Comic } from '#lib/types/comic.ts';
import { hasOutOfDateLandscape } from './needs-image';
import { BoxClosing, SettleDrawing, SettleReview } from './panel-image/focus';
import { PanelImageEvents, PanelImageMessage } from './panel-image/model';
import {
	MATCH,
	MISS,
	PANEL,
	SECOND,
	type Stage,
	pages,
	redraw,
	settledReview,
	stage,
} from './panel-image/review-story';
import { comic } from './panel-image/stage-story';

/** A Pages comic's portrait of panel 1, drawn alone and checked, with its check on screen. */
const portrait = (
	checks: ReadonlyArray<PanelCheck>,
	ask = false,
	panelId = PANEL,
	of: Comic = pages,
) =>
	stage(true, panelId, of).pipe(
		Effect.map((s) =>
			redraw(s, panelId)
				.resolve(ReviewPanelImage, { checks })
				.resolve(SettleReview, settledReview(checks, true, 'portrait', panelId))
				// The brief was sent with nothing asked; what follows may ask.
				.loaded('loop', { askBeforeDrawing: ask, checkAfterDrawing: true }),
		),
	);

/** The request a landscape drawn from panel 1's approved portrait is asked with. */
const landscape = (instructions = '') => ({
	request: {
		comicId: comic?.id,
		panelId: PANEL,
		instructions,
		useCurrentImage: false,
		variant: 'landscape',
		photos: [],
		references: [],
	},
});

const FRAMING = {
	plan: 'More of the pier.',
	questions: [
		{
			question: 'What goes beside her?',
			answers: [
				{ text: 'The pier', scene: null },
				{ text: 'The sea', scene: null },
			],
		},
	],
};

/** The landscape just asked for, drawn; its check is then on its way. */
const drewLandscape = (s: Stage) =>
	s
		.resolve(CreatePanelImage, { failedVariant: null })
		.emitted(PanelImageEvents.Drawing({ panelId: null }))
		.resolve(SettleDrawing, PanelImageMessage.SettledDrawing({ panelId: PANEL, still: true }))
		.resolve(HtmlCommand.Focus, { found: true });

describe('PanelImage portrait first (#882)', () => {
	it.effect('REQ-882-1: a comic in both formats draws the portrait alone, and it waits', () =>
		Effect.gen(function* () {
			const s = yield* stage(true, PANEL, pages);
			s.send(PanelImageMessage.ToggledDrawer())
				.send(PanelImageMessage.ChangedInstructions({ text: 'A rainy night' }))
				.send(PanelImageMessage.Submitted())
				.emitted(PanelImageEvents.Drawing({ panelId: PANEL }))
				.expectExact(CreatePanelImage);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				request: {
					comicId: comic?.id,
					panelId: PANEL,
					instructions: 'A rainy night',
					useCurrentImage: true,
					variant: null,
					photos: [],
					references: [],
					portraitOnly: true,
				},
			});
			s.resolve(CreatePanelImage, { failedVariant: null })
				.emitted(PanelImageEvents.Drawing({ panelId: null }))
				.resolve(OfferRestore, Component.noop)
				.resolve(SettleDrawing, PanelImageMessage.SettledDrawing({ panelId: PANEL, still: true }))
				.resolve(HtmlCommand.Focus, { found: true });
			assert.deepStrictEqual(s.model.waiting, [PANEL]);
			// It waits for approval even when the AI has nothing to say of it.
			s.resolve(ReviewPanelImage, { checks: [] })
				.expectExact(SettleReview)
				.resolve(SettleReview, settledReview([], true, 'portrait'));
			assert.deepStrictEqual(s.model.drawer?.step, {
				_tag: 'Review',
				checks: [],
				part: 'portrait',
			});
			assert.strictEqual(s.pending.length, 0);
		}),
	);

	it.effect('REQ-882-2: Approve portrait approves it and draws the landscape from it', () =>
		Effect.gen(function* () {
			const s = yield* portrait([MATCH]);
			s.send(PanelImageMessage.PressedApprove())
				.emitted(PanelImageEvents.Drawing({ panelId: PANEL }))
				.emitted(PanelImageEvents.ShowedTab({ tab: 'landscape' }))
				.resolve(ApprovePanelImage, Component.noop);
			assert.isNull(s.model.drawer);
			assert.deepStrictEqual(s.model.waiting, []);
			assert.strictEqual(s.model.tab, 'landscape');
			s.expectExact(CreatePanelImage);
			assert.deepStrictEqual(s.pending[0]?.command.args, landscape());
			drewLandscape(s).resolve(ReviewPanelImage, { checks: [] });
		}),
	);

	it.effect('REQ-882-3: the landscape asks once about the framing, and Not now draws nothing', () =>
		Effect.gen(function* () {
			const s = yield* portrait([MATCH], true);
			s.send(PanelImageMessage.PressedApprove())
				.resolve(ApprovePanelImage, Component.noop)
				.resolve(HtmlCommand.Focus, { found: true })
				.expectExact(AskPanelQuestions);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				panelId: PANEL,
				instructions: 'A rainy night',
				useCurrentImage: false,
				references: [],
				framing: true,
			});
			s.resolve(AskPanelQuestions, FRAMING).resolve(HtmlCommand.Focus, { found: true });
			assert.deepStrictEqual(s.model.drawer?.step, {
				_tag: 'Questions',
				...FRAMING,
				picks: [0],
				framing: true,
			});
			// Skip questions has no place here: Not now closes the box, and nothing is drawn.
			s.send(PanelImageMessage.SkippedQuestions());
			assert.strictEqual(s.pending.length, 0);
			s.send(PanelImageMessage.PickedAnswer({ question: 0, answer: 1 }))
				.resolve(HtmlCommand.Focus, { found: true })
				.send(PanelImageMessage.Submitted())
				.emitted(PanelImageEvents.Drawing({ panelId: PANEL }))
				.emitted(PanelImageEvents.ShowedTab({ tab: 'landscape' }))
				.expectExact(CreatePanelImage);
			assert.deepStrictEqual(
				s.pending[0]?.command.args,
				landscape('What goes beside her? The sea'),
			);
			drewLandscape(s).resolve(ReviewPanelImage, { checks: [] });

			const later = yield* portrait([MATCH], true);
			later
				.send(PanelImageMessage.PressedApprove())
				.resolve(ApprovePanelImage, Component.noop)
				.resolve(HtmlCommand.Focus, { found: true })
				.resolve(AskPanelQuestions, FRAMING)
				.resolve(HtmlCommand.Focus, { found: true })
				.send(PanelImageMessage.ClosedDrawer())
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(later.model.drawer);
			assert.strictEqual(later.pending.length, 0);
		}),
	);

	it.effect('REQ-882-3: with nothing to ask, or Cancel while it reads, the box closes', () =>
		Effect.gen(function* () {
			const s = yield* portrait([MATCH], true);
			s.send(PanelImageMessage.PressedApprove())
				.resolve(ApprovePanelImage, Component.noop)
				.resolve(HtmlCommand.Focus, { found: true })
				.resolve(AskPanelQuestions, { plan: '', questions: [] })
				.emitted(PanelImageEvents.Drawing({ panelId: PANEL }))
				.emitted(PanelImageEvents.ShowedTab({ tab: 'landscape' }))
				.resolve(BoxClosing, PanelImageMessage.BoxClosed())
				.expectExact(CreatePanelImage);
			assert.deepStrictEqual(s.pending[0]?.command.args, landscape());
			drewLandscape(s).resolve(ReviewPanelImage, { checks: [] });

			const cancelled = yield* portrait([MATCH], true);
			cancelled
				.send(PanelImageMessage.PressedApprove())
				.resolve(ApprovePanelImage, Component.noop)
				.resolve(HtmlCommand.Focus, { found: true })
				.keepPending(AskPanelQuestions)
				.send(PanelImageMessage.WentBackToBrief())
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(cancelled.model.drawer);
		}),
	);

	it.effect('REQ-882-4: the landscape is checked against its portrait, and redrawn from it', () =>
		Effect.gen(function* () {
			const s = yield* portrait([MATCH]);
			s.send(PanelImageMessage.PressedApprove())
				.emitted(PanelImageEvents.Drawing({ panelId: PANEL }))
				.emitted(PanelImageEvents.ShowedTab({ tab: 'landscape' }))
				.resolve(ApprovePanelImage, Component.noop);
			drewLandscape(s).expectExact(ReviewPanelImage);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				panelId: PANEL,
				instructions: 'A rainy night',
				references: [],
				fromPortrait: true,
			});
			s.resolve(ReviewPanelImage, { checks: [MISS] }).resolve(
				SettleReview,
				settledReview([MISS], true, 'landscape'),
			);
			assert.deepStrictEqual(s.model.drawer?.step, {
				_tag: 'Review',
				checks: [MISS],
				part: 'landscape',
			});
			// Redraw with that fixed draws the landscape again; the portrait stays as approved.
			s.send(PanelImageMessage.PressedFix())
				.emitted(PanelImageEvents.Drawing({ panelId: PANEL }))
				.expectExact(CreatePanelImage);
			assert.deepStrictEqual(s.pending[0]?.command.args, landscape('Make the coat yellow.'));
			drewLandscape(s).resolve(ReviewPanelImage, { checks: [] });
			assert.isNull(s.model.drawer);
		}),
	);

	it.effect('REQ-882-5: a portrait that is turned down costs no landscape', () =>
		Effect.gen(function* () {
			const kept = yield* portrait([MISS]);
			kept.send(PanelImageMessage.ClosedDrawer()).resolve(HtmlCommand.Focus, { found: true });
			assert.strictEqual(kept.pending.length, 0);
			assert.deepStrictEqual(kept.model.waiting, [PANEL]);

			const fixed = yield* portrait([MISS]);
			fixed
				.send(PanelImageMessage.PressedFix())
				.emitted(PanelImageEvents.Drawing({ panelId: PANEL }))
				.expectExact(CreatePanelImage);
			assert.deepStrictEqual(fixed.pending[0]?.command.args, {
				request: {
					comicId: comic?.id,
					panelId: PANEL,
					instructions: 'Make the coat yellow.',
					useCurrentImage: true,
					variant: null,
					photos: [],
					references: [],
					portraitOnly: true,
				},
			});
			fixed
				.fail(CreatePanelImage, new GenerationFailure({ reason: 'connection', details: null }))
				.emitted(PanelImageEvents.Drawing({ panelId: null }));
		}),
	);

	it.effect(
		'REQ-882-7: Approve all approves every waiting portrait and draws their landscapes',
		() =>
			Effect.gen(function* () {
				const s = yield* stage(true, PANEL, pages);
				s.given({ ...s.model, waiting: [PANEL, SECOND] })
					.send(PanelImageMessage.PressedApproveAll())
					.emitted(PanelImageEvents.Drawing({ panelId: PANEL }))
					.emitted(PanelImageEvents.ShowedTab({ tab: 'landscape' }))
					.expectExact(ApprovePanelImage, CreatePanelImage);
				assert.deepStrictEqual(s.pending[0]?.command.args, {
					comicId: comic?.id,
					panelIds: [PANEL, SECOND],
				});
				assert.deepStrictEqual(s.pending[1]?.command.args, landscape());
				assert.deepStrictEqual(s.model.landscapes, { next: [SECOND], total: 2 });
				assert.deepStrictEqual(s.model.waiting, []);
				// The second follows the first, and a run's landscapes get no check each.
				s.resolve(ApprovePanelImage, Component.noop)
					.resolve(CreatePanelImage, { failedVariant: null })
					.emitted(PanelImageEvents.Drawing({ panelId: SECOND }))
					.resolve(CreatePanelImage, { failedVariant: null })
					.emitted(PanelImageEvents.Drawing({ panelId: null }))
					.resolve(
						SettleDrawing,
						PanelImageMessage.SettledDrawing({ panelId: SECOND, still: false }),
					);
				assert.strictEqual(s.pending.length, 0);
				// Not now puts the offer away.
				s.given({ ...s.model, waiting: [PANEL, SECOND] }).send(
					PanelImageMessage.DismissedWaiting(),
				);
				assert.deepStrictEqual(s.model.waiting, []);
			}),
	);

	it.effect('REQ-882-8: with Check after drawing off, both are drawn in one request', () =>
		Effect.gen(function* () {
			const s = yield* stage(false, PANEL, pages);
			s.send(PanelImageMessage.ToggledDrawer())
				.send(PanelImageMessage.Submitted())
				.emitted(PanelImageEvents.Drawing({ panelId: PANEL }))
				.expectExact(CreatePanelImage);
			assert.notProperty(
				(s.pending[0]?.command.args as { request: object } | undefined)?.request,
				'portraitOnly',
			);
			s.fail(
				CreatePanelImage,
				new GenerationFailure({ reason: 'connection', details: null }),
			).emitted(PanelImageEvents.Drawing({ panelId: null }));
		}),
	);
});

/** A Pages comic whose panel 1 kept its landscape when its portrait was redrawn (#883). */
const stale = {
	...pages,
	panels: pages.panels.map((panel, index) =>
		index === 0 && panel.image?.portrait
			? {
					...panel,
					image: {
						...panel.image,
						landscape: { ...panel.image.portrait, src: 'wide.webp' },
						landscapeOf: 'old-portrait.webp',
					},
				}
			: panel,
	),
} satisfies Comic;

describe('PanelImage landscape out of date (#883)', () => {
	it.effect('REQ-883-3: approving the new portrait draws nothing by itself', () =>
		Effect.gen(function* () {
			// Asking first changes nothing: there is no landscape on its way to ask about.
			const s = yield* portrait([MATCH], true, PANEL, stale);
			s.send(PanelImageMessage.PressedApprove())
				.resolve(ApprovePanelImage, Component.noop)
				// Focus goes back to Redraw, as after any approval.
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.drawer);
			assert.isFalse(s.model.request?.variant === 'landscape');
			assert.strictEqual(s.pending.length, 0);
		}),
	);

	it.effect(
		'REQ-883-2: Redraw landscape to match draws it from the portrait, and it is checked',
		() =>
			Effect.gen(function* () {
				const s = yield* stage(true, PANEL, stale);
				s.send(PanelImageMessage.CreatedVariant({ variant: 'landscape' }))
					.emitted(PanelImageEvents.Drawing({ panelId: PANEL }))
					.emitted(PanelImageEvents.ShowedTab({ tab: 'landscape' }))
					.expectExact(CreatePanelImage);
				assert.deepStrictEqual(s.pending[0]?.command.args, landscape());
				drewLandscape(s).expectExact(ReviewPanelImage);
				assert.deepInclude(s.pending[0]?.command.args, { fromPortrait: true });
				s.resolve(ReviewPanelImage, { checks: [] });
			}),
	);

	it('hasOutOfDateLandscape: only a Pages comic says so, and only of a marked landscape', () => {
		assert.isTrue(hasOutOfDateLandscape(stale, stale.panels[0]));
		assert.isFalse(hasOutOfDateLandscape(stale, stale.panels[1]));
		assert.isFalse(hasOutOfDateLandscape({ ...stale, imageFormat: 'portrait' }, stale.panels[0]));
		assert.isFalse(hasOutOfDateLandscape(stale, undefined));
	});
});
