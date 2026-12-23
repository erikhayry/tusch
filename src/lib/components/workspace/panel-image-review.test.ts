// The AI checks the image it drew (#881): the check in the Redraw box's place, and its answers.
import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Component } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { OfferRestore } from '../restore-toast/restore-toast';
import {
	ApprovePanelImage,
	ApprovePanelImageFailure,
} from '#lib/features/panels/client/approve-panel-image.ts';
import { AskPanelQuestions } from '#lib/features/panels/client/ask-panel-questions.ts';
import { CreatePanelImage } from '#lib/features/panels/client/create-panel-image.ts';
import { GenerationFailure } from '#lib/features/comics/client/generation-failure.ts';
import { ReviewPanelImage } from '#lib/features/panels/client/review-panel-image.ts';
import { type PanelCheck, reportable } from '#lib/features/panels/contracts/panel-review.ts';
import { COVER_ID, type Comic } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { hasOutOfDateLandscape } from './needs-image';
import { fixesOf } from './panel-answers';
import {
	BoxClosing,
	PanelImageEvents,
	PanelImageMessage,
	PanelImageNoDeps,
	SettleDrawing,
	SettleReview,
} from './panel-image';

const english = { locale: 'en', theme: 'system', provider: 'openai' } as const;
const [comic] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const first = comic?.panels[0];
const PANEL = first?.id ?? '';

const MATCH: PanelCheck = { text: 'Heavy rain', ok: true, fix: null };
const MISS: PanelCheck = {
	text: 'The coat came out orange.',
	ok: false,
	fix: 'Make the coat yellow.',
};

/** A Panels comic, whose one picture a panel is checked as it is; Pages draws the portrait first. */
const panels = { ...(comic as Comic), imageFormat: 'portrait' } satisfies Comic;
/** A Pages comic whose first two panels have a portrait and no landscape yet (#882). */
const pages = {
	...(comic as Comic),
	imageFormat: 'both',
	panels: (comic as Comic).panels.map((panel, index) =>
		index < 2 && first?.image ? { ...panel, image: first.image } : panel,
	),
} satisfies Comic;
const SECOND = comic?.panels[1]?.id ?? '';

const stage = (checkAfterDrawing = true, panelId = PANEL, of: Comic = panels, ask = false) =>
	Story.make(PanelImageNoDeps, { comic: of, panelId }).pipe(
		Effect.map((s) =>
			s
				.shared(PreferencesNoDeps, english)
				.loaded('loop', { askBeforeDrawing: ask, checkAfterDrawing }),
		),
	);
type Stage = Effect.Success<ReturnType<typeof stage>>;

/** Panel 1 redrawn from the box, with focus left on the new image. */
const redraw = (s: Stage, panelId = PANEL) =>
	s
		.send(PanelImageMessage.ToggledDrawer())
		.send(PanelImageMessage.ChangedInstructions({ text: 'A rainy night' }))
		.send(PanelImageMessage.Submitted())
		.emitted(PanelImageEvents.Drawing({ panelId }))
		.resolve(CreatePanelImage, { failedVariant: null })
		.emitted(PanelImageEvents.Drawing({ panelId: null }))
		.resolve(OfferRestore, Component.noop)
		.resolve(SettleDrawing, PanelImageMessage.SettledDrawing({ panelId, still: true }))
		.resolve(HtmlCommand.Focus, { found: true });

/** How the check of panel 1's image opens, with focus where the drawing left it or not. */
const settledReview = (
	checks: ReadonlyArray<PanelCheck>,
	still: boolean,
	part: 'image' | 'portrait' | 'landscape' = 'image',
	panelId = PANEL,
) =>
	PanelImageMessage.SettledReview({
		panelId,
		references: [],
		checks,
		still,
		instructions: 'A rainy night',
		part,
	});

/** The check of panel 1's new image on screen, with focus on its safe answer. */
const reviewed = (checks: ReadonlyArray<PanelCheck>) =>
	stage().pipe(
		Effect.map((s) =>
			redraw(s)
				.resolve(ReviewPanelImage, { checks })
				.resolve(SettleReview, settledReview(checks, true)),
		),
	);

/** Whether the box takes focus as it opens; read through a function, past an earlier narrowing. */
const takesFocus = (s: Stage) => s.model.drawer?.takeFocus;

const checksShown = (s: Stage) => {
	const step = s.model.drawer?.step;
	return step?._tag === 'Review' ? step.checks : null;
};

describe('PanelImage check after drawing (#881)', () => {
	it.effect('REQ-881-1: a new image is checked once, with the brief it was drawn from', () =>
		Effect.gen(function* () {
			const s = redraw(yield* stage());
			s.expectExact(ReviewPanelImage);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				panelId: PANEL,
				instructions: 'A rainy night',
				references: [],
			});
			// The image is there meanwhile, and nothing is in its way.
			assert.isNull(s.model.drawer);
			s.resolve(ReviewPanelImage, { checks: [MATCH, MISS] }).expectExact(SettleReview);
			assert.isNull(s.model.drawer);
			s.resolve(SettleReview, settledReview([MATCH, MISS], true));
			assert.deepStrictEqual(checksShown(s), [MATCH, MISS]);
			// It opens with focus, on its safe answer, and is not announced as well.
			assert.isTrue(takesFocus(s));
			assert.isNull(s.model.checked);
			assert.strictEqual(s.pending.length, 0);
		}),
	);

	it.effect('REQ-881-1: with focus elsewhere the check leaves it there and is announced', () =>
		Effect.gen(function* () {
			const s = redraw(yield* stage());
			s.resolve(ReviewPanelImage, { checks: [MATCH] }).resolve(
				SettleReview,
				settledReview([MATCH], false),
			);
			assert.isFalse(takesFocus(s));
			assert.strictEqual(s.model.checked, 1);
			// A press outside closes it, and moves focus nowhere.
			s.send(PanelImageMessage.PressedOutside());
			assert.isNull(s.model.drawer);
			assert.strictEqual(s.pending.length, 0);
		}),
	);

	it.effect('REQ-881-2: Redraw with that fixed asks for the fixes, from the image as it is', () =>
		Effect.gen(function* () {
			const s = yield* reviewed([MATCH, MISS, { ...MISS, fix: 'Add the dog.' }]);
			s.send(PanelImageMessage.PressedFix())
				.expectExact(CreatePanelImage)
				.emitted(PanelImageEvents.Drawing({ panelId: PANEL }));
			assert.isNull(s.model.drawer);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				request: {
					comicId: comic?.id,
					panelId: PANEL,
					instructions: 'Make the coat yellow.\nAdd the dog.',
					useCurrentImage: true,
					variant: null,
					photos: [],
					references: [],
				},
			});
			s.fail(
				CreatePanelImage,
				new GenerationFailure({ reason: 'connection', details: null }),
			).emitted(PanelImageEvents.Drawing({ panelId: null }));
		}),
	);

	it.effect('REQ-881-3: Keep it and Close keep the image and ask for nothing', () =>
		Effect.gen(function* () {
			const s = yield* reviewed([MISS]);
			s.send(PanelImageMessage.ClosedDrawer()).resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.drawer);
			assert.strictEqual(s.pending.length, 0);
		}),
	);

	it.effect('REQ-881-4: Approve marks the image approved, and says so if it could not', () =>
		Effect.gen(function* () {
			const s = yield* reviewed([MATCH]);
			s.send(PanelImageMessage.PressedApprove());
			assert.isNull(s.model.drawer);
			s.resolve(HtmlCommand.Focus, { found: true }).expectExact(ApprovePanelImage);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				panelIds: [PANEL],
			});
			s.fail(ApprovePanelImage, new ApprovePanelImageFailure());
			assert.deepStrictEqual(s.model.changeFailed, { panelId: PANEL, change: 'approve' });
		}),
	);

	it.effect('REQ-881-4: Redraw on a check with nothing off opens the box, empty', () =>
		Effect.gen(function* () {
			const s = yield* reviewed([MATCH]);
			s.send(PanelImageMessage.PressedRedrawInstead()).resolve(HtmlCommand.Focus, {
				found: true,
			});
			assert.deepStrictEqual(
				[s.model.drawer?.step._tag, s.model.drawer?.instructions],
				['Brief', ''],
			);
			// The right panel's Redraw does the same over a check, instead of closing it.
			const again = yield* reviewed([MATCH]);
			again.send(PanelImageMessage.ToggledDrawer());
			assert.strictEqual(again.model.drawer?.step._tag, 'Brief');
		}),
	);

	it.effect('REQ-881-5: nothing to report, or a check that comes too late, shows nothing', () =>
		Effect.gen(function* () {
			const nothing = redraw(yield* stage());
			nothing.resolve(ReviewPanelImage, { checks: [] });
			assert.isNull(nothing.model.drawer);
			assert.strictEqual(nothing.pending.length, 0);
			// The box was opened again meanwhile: what is typed there stays.
			const busy = redraw(yield* stage());
			busy
				.send(PanelImageMessage.ToggledDrawer())
				.send(PanelImageMessage.ChangedInstructions({ text: 'Closer' }))
				.resolve(ReviewPanelImage, { checks: [MISS] });
			assert.deepStrictEqual(
				[busy.model.drawer?.step._tag, busy.model.drawer?.instructions],
				['Brief', 'Closer'],
			);
		}),
	);

	it.effect('REQ-881-6: with the setting off, the cover or a version, nothing is checked', () =>
		Effect.gen(function* () {
			const off = redraw(yield* stage(false));
			assert.strictEqual(off.pending.length, 0);
			const cover = yield* stage(true, COVER_ID);
			redraw(cover, COVER_ID);
			assert.strictEqual(cover.pending.length, 0);
		}),
	);

	it('fixesOf: each miss gives its fix, a line each', () => {
		assert.strictEqual(
			fixesOf([MATCH, MISS, { ...MISS, fix: 'Add the dog.' }]),
			'Make the coat yellow.\nAdd the dog.',
		);
		assert.strictEqual(fixesOf([MATCH]), '');
	});

	it('reportable: blank checks go, a miss with no fix is fixed by what it says, misses survive the cut', () => {
		const many = Array.from({ length: 7 }, (_, index) => ({ ...MATCH, text: `Match ${index}` }));
		const kept = reportable([
			...many,
			{ text: ' ', ok: true, fix: null },
			{ text: 'No dog. ', ok: false, fix: ' ' },
			{ ...MATCH, fix: 'ignored' },
		]);
		assert.lengthOf(kept, 6);
		assert.deepStrictEqual(kept.at(-1), { text: 'No dog.', ok: false, fix: 'No dog.' });
		assert.isTrue(kept.slice(0, 5).every(({ ok, fix }) => ok && fix === null));
	});
});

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
				.send(PanelImageMessage.Submitted())
				.emitted(PanelImageEvents.Drawing({ panelId: PANEL }))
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
