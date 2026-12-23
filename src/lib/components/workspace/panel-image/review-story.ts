// For the tests of the AI's check of an image: a panel drawn, checked, and its check on screen.
import { Effect } from 'effect';
import { Component } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { OfferRestore } from '../../restore-toast/restore-toast';
import { CreatePanelImage } from '#lib/features/panels/client/create-panel-image.ts';
import { ReviewPanelImage } from '#lib/features/panels/client/review-panel-image.ts';
import type { PanelCheck } from '#lib/features/panels/contracts/panel-review.ts';
import type { Comic } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../../preferences/preferences';
import { SettleDrawing, SettleReview } from './focus';
import { PanelImageEvents, PanelImageMessage } from './model';
import { PanelImageNoDeps } from '../panel-image';
import { comic, english } from './stage-story';

const first = comic?.panels[0];
export const PANEL = first?.id ?? '';

export const MATCH: PanelCheck = { text: 'Heavy rain', ok: true, fix: null };
export const MISS: PanelCheck = {
	text: 'The coat came out orange.',
	ok: false,
	fix: 'Make the coat yellow.',
};

/** A Panels comic, whose one picture a panel is checked as it is; Pages draws the portrait first. */
const panels = { ...(comic as Comic), imageFormat: 'portrait' } satisfies Comic;
/** A Pages comic whose first two panels have a portrait and no landscape yet (#882). */
export const pages = {
	...(comic as Comic),
	imageFormat: 'both',
	panels: (comic as Comic).panels.map((panel, index) =>
		index < 2 && first?.image ? { ...panel, image: first.image } : panel,
	),
} satisfies Comic;
export const SECOND = comic?.panels[1]?.id ?? '';

export const stage = (checkAfterDrawing = true, panelId = PANEL, of: Comic = panels, ask = false) =>
	Story.make(PanelImageNoDeps, { comic: of, panelId }).pipe(
		Effect.map((s) =>
			s
				.shared(PreferencesNoDeps, english)
				.loaded('loop', { askBeforeDrawing: ask, checkAfterDrawing }),
		),
	);
export type Stage = Effect.Success<ReturnType<typeof stage>>;

/** Panel 1 redrawn from the box, with focus left on the new image. */
export const redraw = (s: Stage, panelId = PANEL) =>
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
export const settledReview = (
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
export const reviewed = (checks: ReadonlyArray<PanelCheck>) =>
	stage().pipe(
		Effect.map((s) =>
			redraw(s)
				.resolve(ReviewPanelImage, { checks })
				.resolve(SettleReview, settledReview(checks, true)),
		),
	);

/** Whether the box takes focus as it opens; read through a function, past an earlier narrowing. */
export const takesFocus = (s: Stage) => s.model.drawer?.takeFocus;

export const checksShown = (s: Stage) => {
	const step = s.model.drawer?.step;
	return step?._tag === 'Review' ? step.checks : null;
};
