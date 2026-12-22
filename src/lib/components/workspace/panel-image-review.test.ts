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
import { CreatePanelImage } from '#lib/features/panels/client/create-panel-image.ts';
import { GenerationFailure } from '#lib/features/comics/client/generation-failure.ts';
import { ReviewPanelImage } from '#lib/features/panels/client/review-panel-image.ts';
import { type PanelCheck, reportable } from '#lib/features/panels/contracts/panel-review.ts';
import { COVER_ID, type Comic } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import {
	fixesOf,
	PanelImageEvents,
	PanelImageMessage,
	PanelImageNoDeps,
	SettleDrawing,
	SettleReview,
} from './panel-image';

const english = { locale: 'en', theme: 'system' } as const;
const [comic] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const PANEL = comic?.panels[0]?.id ?? '';

const MATCH: PanelCheck = { text: 'Heavy rain', ok: true, fix: null };
const MISS: PanelCheck = {
	text: 'The coat came out orange.',
	ok: false,
	fix: 'Make the coat yellow.',
};

const stage = (checkAfterDrawing = true, panelId = PANEL) =>
	Story.make(PanelImageNoDeps, { comic: comic as Comic, panelId }).pipe(
		Effect.map((s) =>
			s
				.shared(PreferencesNoDeps, english)
				.loaded('loop', { askBeforeDrawing: false, checkAfterDrawing }),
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
const settledReview = (checks: ReadonlyArray<PanelCheck>, still: boolean) =>
	PanelImageMessage.SettledReview({ panelId: PANEL, references: [], checks, still });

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
			s.send(PanelImageMessage.DismissedReview());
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
			assert.deepStrictEqual(s.pending[0]?.command.args, { comicId: comic?.id, panelId: PANEL });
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
