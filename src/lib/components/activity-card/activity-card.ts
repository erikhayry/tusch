import { Effect, Schema, Stream } from 'effect';
import { Subscription, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Collapsible } from 'effect/ui/kit';
import { m } from '#lib/paraglide/messages.js';
import styles from './activity-card.module.css';

/**
 * What an AI request is doing, as the card shows it (docs/v2/ux-proposal.md, "AI operations,
 * undo and errors"). Its owner words each state; the card only draws it.
 */
export const ActivitySchema = Schema.TaggedUnion({
	/** In flight. `place` picks the note: a comic, or a page with no comic yet. */
	Running: { description: Schema.String, place: Schema.Literals(['comic', 'page']) },
	/** Failed: a plain reason, what to do next, and details for "Show details". */
	Failed: {
		message: Schema.String,
		nextStep: Schema.String,
		details: Schema.NullOr(Schema.String),
	},
	/** Part of the result came, part didn't: the owner shows the part beside the card. */
	Partial: { note: Schema.String, retryLabel: Schema.String },
});
export type Activity = typeof ActivitySchema.Type;

export const ActivityCardEvents = UiSchema.TaggedEnum({
	Cancelled: {},
	TriedAgain: {},
	Closed: {},
});

const ActivityCardMessage = UiSchema.TaggedEnum({
	Ticked: {},
	PressedCancel: {},
	PressedTryAgain: {},
	PressedClose: {},
	ToggledDetails: { open: Schema.Boolean },
});

/** Whole seconds as the card reads them: "0:42", "12:05". */
export const formatElapsed = (seconds: number) =>
	`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/**
 * The one card every AI request shows, in place of the thing being made (REQ-375-1). The
 * owner keys it per request, so a new request starts it over from 0:00.
 */
export const ActivityCard = Html.component({
	name: 'ActivityCard',
	props: Schema.Struct({ activity: ActivitySchema }),
	model: Schema.Struct({ elapsed: Schema.Number, detailsOpen: Schema.Boolean }),
	message: ActivityCardMessage,
	events: ActivityCardEvents,
}).make({
	init: () => ({ elapsed: 0, detailsOpen: false }),
	update: {
		Ticked: ($) => $.evolve({ elapsed: (elapsed) => elapsed + 1 }),
		PressedCancel: ($) => $.emit(ActivityCardEvents.Cancelled()),
		PressedTryAgain: ($) => $.emit(ActivityCardEvents.TriedAgain()),
		PressedClose: ($) => $.emit(ActivityCardEvents.Closed()),
		ToggledDetails: ($, { open }) => $.evolve({ detailsOpen: open }),
	},
	// The clock runs only while the request does: cancelled or done, it stops. Time comes
	// from the Clock, so a test moves it with TestClock.
	subscriptions: ({ props }) => [
		props.activity._tag === 'Running' &&
			Subscription.make(
				'elapsed',
				Stream.fromEffect(Effect.sleep('1 second')).pipe(
					Stream.forever,
					Stream.map(() => ActivityCardMessage.Ticked()),
				),
			),
	],
	view: (h, model) => {
		const { activity } = h.props;
		switch (activity._tag) {
			case 'Running':
				return h.section
					.class(styles.card)
					.attr('data-state', 'running')
					.children(
						// Announced once, when the card appears; the clock below isn't, or a screen
						// reader would read it every second.
						h.p.class(styles.title).attr('role', 'status').children(activity.description),
						h.div.class(styles.progress).attr('aria-hidden', 'true'),
						h.p.children(m.elapsedSoFar({ time: formatElapsed(model.elapsed) })),
						h.p
							.class(styles.note)
							.children(activity.place === 'comic' ? m.stayInComic() : m.stayOnPage()),
						h.div
							.class(styles.actions)
							.children(
								h.button
									.class(styles.button)
									.attr('type', 'button')
									.on('click', ActivityCardMessage.PressedCancel())
									.children(m.cancelGeneration()),
							),
					);
			case 'Failed':
				return h.section
					.class(styles.card)
					.attr('data-state', 'failed')
					.children(
						// The reason and the next step are announced; the buttons aren't read out.
						h.div
							.attr('role', 'alert')
							.children(
								h.p.class(styles.title).children(activity.message),
								h.p.children(activity.nextStep),
							),
						h.p.class(styles.note).children(m.inputsKept()),
						activity.details === null
							? null
							: Collapsible(h, {
									props: { open: model.detailsOpen },
									onEmit: {
										Toggled: ({ open }) => ActivityCardMessage.ToggledDetails({ open }),
										Settled: () => undefined,
									},
									view: (details) =>
										details
											.root(h.div)
											.children(
												details
													.trigger(h.button.class(styles.link).attr('type', 'button'))
													.children(m.showDetails()),
												details.panel(h.pre.class(styles.details))?.children(activity.details),
											),
								}),
						h.div
							.class(styles.actions)
							.children(
								h.button
									.class(styles.button)
									.attr('type', 'button')
									.attr('data-primary', '')
									.on('click', ActivityCardMessage.PressedTryAgain())
									.children(m.tryAgain()),
								h.button
									.class(styles.button)
									.attr('type', 'button')
									.on('click', ActivityCardMessage.PressedClose())
									.children(m.close()),
							),
					);
			case 'Partial':
				return h.section
					.class(styles.card)
					.attr('data-state', 'partial')
					.children(
						h.p.class(styles.title).attr('role', 'status').children(activity.note),
						h.div
							.class(styles.actions)
							.children(
								h.button
									.class(styles.button)
									.attr('type', 'button')
									.on('click', ActivityCardMessage.PressedTryAgain())
									.children(activity.retryLabel),
							),
					);
		}
	},
});
