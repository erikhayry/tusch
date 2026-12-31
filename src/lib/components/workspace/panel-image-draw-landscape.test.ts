// Draw on a Landscape tab with no image draws the landscape from the portrait (#1057).
import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Component } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { ApprovePanelImage } from '#lib/features/panels/client/approve-panel-image.ts';
import { AskPanelQuestions } from '#lib/features/panels/client/ask-panel-questions.ts';
import { CreatePanelImage } from '#lib/features/panels/client/create-panel-image.ts';
import { BoxClosing } from './panel-image/focus';
import { PanelImageEvents, PanelImageMessage } from './panel-image/model';
import { PANEL, type Stage, pages, stage } from './panel-image/review-story';
import { comic } from './panel-image/stage-story';

/** Ends the drawing that is running, so the story ends with nothing pending. */
const cancel = (s: Stage) =>
	s
		.keepPending(CreatePanelImage)
		.send(PanelImageMessage.Cancelled())
		.emitted(PanelImageEvents.Drawing({ panelId: null }))
		.resolve(HtmlCommand.Focus, { found: true });

/** Panel 1's Landscape tab: it has a portrait and no landscape. */
const landscapeTab = (ask: boolean) =>
	stage(true, PANEL, pages, ask).pipe(
		Effect.map((s) =>
			s
				.send(PanelImageMessage.PickedVariant({ variant: 'landscape' }))
				.emitted(PanelImageEvents.ShowedTab({ tab: 'landscape' })),
		),
	);

const LANDSCAPE = {
	request: {
		comicId: comic?.id,
		panelId: PANEL,
		instructions: '',
		useCurrentImage: false,
		variant: 'landscape',
		photos: [],
		references: [],
	},
};

describe('PanelImage draw on the Landscape tab (#1057)', () => {
	it.effect('REQ-1057-2: Draw approves the portrait and draws the landscape from it', () =>
		Effect.gen(function* () {
			const s = yield* landscapeTab(false);
			s.send(PanelImageMessage.PressedApprove())
				.emitted(PanelImageEvents.Drawing({ panelId: PANEL }))
				.resolve(ApprovePanelImage, Component.noop);
			assert.isNull(s.model.drawer);
			s.expectExact(CreatePanelImage);
			assert.deepStrictEqual(s.pending[0]?.command.args, LANDSCAPE);
			// A repeat while it draws starts nothing (REQ-032).
			s.keepPending(CreatePanelImage).send(PanelImageMessage.PressedApprove());
			assert.strictEqual(s.pending.length, 1);
			cancel(s);
		}),
	);

	it.effect('REQ-1057-2: with "Ask before drawing", it asks about the framing first', () =>
		Effect.gen(function* () {
			const s = yield* landscapeTab(true);
			s.send(PanelImageMessage.PressedApprove())
				.resolve(ApprovePanelImage, Component.noop)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.deepStrictEqual(s.model.drawer?.step, { _tag: 'Reading', framing: true });
			s.expectExact(AskPanelQuestions);
			// A repeat while the AI reads starts nothing.
			s.keepPending(AskPanelQuestions).send(PanelImageMessage.PressedApprove());
			assert.strictEqual(s.pending.length, 1);
			s.resolve(AskPanelQuestions, PanelImageMessage.GotQuestions({ plan: '', questions: [] }))
				.emitted(PanelImageEvents.Drawing({ panelId: PANEL }))
				.resolve(BoxClosing, PanelImageMessage.BoxClosed())
				.expectExact(CreatePanelImage);
			assert.deepStrictEqual(s.pending[0]?.command.args, LANDSCAPE);
			cancel(s);
		}),
	);

	it.effect('REQ-1057-2: on the Portrait tab the same Message draws nothing', () =>
		Effect.gen(function* () {
			const s = yield* stage(true, PANEL, pages, false);
			s.send(PanelImageMessage.PressedApprove());
			assert.isNull(s.model.drawer);
			assert.strictEqual(s.pending.length, 0);
		}),
	);

	it.effect('REQ-1057-1: a portrait drawn alone shows the Portrait tab', () =>
		Effect.gen(function* () {
			const s = yield* landscapeTab(false);
			s.send(PanelImageMessage.ToggledDrawer())
				.send(PanelImageMessage.Submitted())
				.emitted(PanelImageEvents.Drawing({ panelId: PANEL }))
				.emitted(PanelImageEvents.ShowedTab({ tab: 'portrait' }))
				.expectExact(CreatePanelImage);
			assert.strictEqual(s.model.tab, 'portrait');
			cancel(s);
		}),
	);
});
