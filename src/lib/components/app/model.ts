// The App's Model and Messages.
import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { TextStepSchema } from '#lib/features/comics/client/text-history.ts';
import { ImageVariantSchema } from '#lib/types/comic.ts';
import { AppRoute } from '#lib/routes.ts';

export const AppMessage = UiSchema.TaggedEnum({
	ChangedRoute: { route: AppRoute },
	Drawing: { panelId: Schema.NullOr(Schema.String) },
	ShowedTab: { tab: ImageVariantSchema },
	AskedDraw: { instructions: Schema.String },
	AskedLandscapes: {},
	FixedStory: { comicId: Schema.String, steps: Schema.Array(TextStepSchema) },
});

/** What the App keeps: the address, and what the open comic's screens tell each other. */
export const AppModel = Schema.Struct({
	route: AppRoute,
	/** The route an overlay was opened over, which stays open under it (#791, #793). */
	under: Schema.NullOr(AppRoute),
	/**
	 * The fixes the story check made to a comic New comic just wrote (#886): its editor
	 * opens with them to undo. Another comic's are dropped.
	 */
	fixed: Schema.NullOr(
		Schema.Struct({ comicId: Schema.String, steps: Schema.Array(TextStepSchema) }),
	),
	/** The panel whose image is being made, marked in the storyboard and on the canvas. */
	drawing: Schema.NullOr(Schema.String),
	/**
	 * The variant tab the panel image shows, so the bottom bar's Draw or Redraw follows it
	 * (#1059). It starts on the portrait, as the panel image does, and leaving the comic resets it.
	 */
	imageTab: ImageVariantSchema,
	/** How many times the editor's Draw or Redraw was pressed, for the panel image (#795). */
	draws: Schema.Number,
	/** Counts Draw all landscapes presses, which the panel image answers (#898). */
	landscapes: Schema.Number,
	/** What a phone's panel sheet said should change, for the Redraw box Draw opens (#810). */
	drawText: Schema.String,
});
