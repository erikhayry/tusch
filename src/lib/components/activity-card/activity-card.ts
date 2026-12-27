import { Effect, Layer, Schema, Stream } from 'effect';
import { Command, Component, Subscription, UiSchema } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { Collapsible, Switch } from 'effect/ui/kit';
import { NotifyStateSchema, ReadNotifyState, RequestNotify } from '#lib/client/notifications.ts';
import { AiProviderSchema } from '#lib/features/settings/contracts/provider.ts';
import { m } from '#lib/paraglide/messages.js';
import { NewKey, newKeyProps } from '../settings/new-key';
import styles from './activity-card.module.css';
import kit from '../kit/controls.module.css';

/**
 * What an AI request is doing, as the card shows it (docs/v2/ux-proposal.md, "AI operations,
 * undo and errors"). Its owner words each state; the card only draws it.
 */
export const ActivitySchema = Schema.TaggedUnion({
	/**
	 * In flight: what is being made, the sentence a screen reader hears once, the note on
	 * staying, and whether to offer "Notify me when it's done" (REQ-92-1).
	 */
	Running: {
		description: Schema.String,
		announcement: Schema.String,
		note: Schema.String,
		notify: Schema.Boolean,
	},
	/** Failed: what failed, a plain reason, what to do next, and details for "Show details". */
	Failed: {
		title: Schema.String,
		message: Schema.String,
		nextStep: Schema.String,
		details: Schema.NullOr(Schema.String),
		/** The key wasn't accepted: a new one for this provider can be typed here (#1056). */
		newKey: Schema.optional(AiProviderSchema),
	},
	/** Part of the result came, part didn't: the owner shows the part beside the card. */
	Partial: { note: Schema.String, retryLabel: Schema.String },
});
export type Activity = typeof ActivitySchema.Type;

export const ActivityCardEvents = UiSchema.TaggedEnum({
	Cancelled: {},
	TriedAgain: {},
	/** `chooseModels`: a new key was saved with no models, and the owner asks for them (#1056). */
	Closed: { chooseModels: Schema.optional(Schema.Boolean) },
});

export const ActivityCardMessage = UiSchema.TaggedEnum({
	Ticked: {},
	PressedCancel: {},
	PressedTryAgain: {},
	PressedClose: {},
	ToggledDetails: { open: Schema.Boolean },
	ReadNotify: { state: NotifyStateSchema },
	ToggledNotify: {},
	/** The beat is over; `free` says focus is still where the card found it (#840). */
	Settled: { free: Schema.Boolean },
	Focused: {},
	SavedNewKey: {},
	SavedKeyWithoutModels: {},
});

/** Blot as a splat, bundled (docs/canvas-editor/playful/design.md, "Blot"). */
const SPLAT = '/blot-splat.svg';

/** What has focus now, or nothing outside a browser. */
const focusedNow = () => (typeof document === 'undefined' ? null : document.activeElement);

/** What Tab stops on: a control the user can have moved to. */
const TABBABLE =
	'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

/**
 * Focus is still free to take: where it was as the card appeared, gone with the button the
 * card replaced, or on something Tab doesn't stop on, such as the page or a dialog that took
 * focus back when that button went.
 */
const stillFree = (before: Element | null) => {
	const now = focusedNow();
	return now === null || now === before || !now.isConnected || !now.matches(TABBABLE);
};

/**
 * Focus moves into a new card after a beat, not at once: a quick second press of the key that
 * started the request would otherwise land on "Cancel generation" and stop it (REQ-032). If
 * the user has moved focus on in that beat, the card leaves it there (#840).
 */
export const Settle = Command.make('ActivityCard.settle', {}, () =>
	Effect.gen(function* () {
		const before = focusedNow();
		yield* Effect.sleep('400 millis');
		return ActivityCardMessage.Settled({ free: stillFree(before) });
	}),
);

/** The first action of each state, which takes focus as the card appears (REQ-375-2). */
const CancelButton = Html.ref('ActivityCard.cancel', 'button');
const TryAgainButton = Html.ref('ActivityCard.tryAgain', 'button');

/** Whole seconds as the card reads them: "0:42", "12:05". */
export const formatElapsed = (seconds: number) =>
	`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/**
 * "Notify me when it's done": off until the user asks, then on for good. Blocked
 * notifications get a note instead, and a browser without them gets nothing (REQ-92).
 */
const notifySwitch = (
	h: Html.H<typeof ActivityCardMessage.Type>,
	state: typeof NotifyStateSchema.Type,
) => {
	switch (state) {
		case 'unsupported':
			return null;
		case 'blocked':
			return h.p.class(styles.note).children(m.notificationsBlocked());
		case 'off':
		case 'on':
			return Switch(h, {
				props: { checked: state === 'on', readOnly: state === 'on' },
				onToggle: () => ActivityCardMessage.ToggledNotify(),
				view: (parts) =>
					h.label
						.class(styles.notify)
						.children(
							parts.root(h.button.class(kit.switch)).children(parts.thumb(h.span.class(kit.thumb))),
							m.notifyWhenDone(),
						),
			});
	}
};

/**
 * The one card every AI request shows, in place of the thing being made (REQ-375-1). The
 * owner keys it per request and state, so a new request starts it over from 0:00 and each
 * state takes focus as it appears: Cancel while running, Try again once failed. Focus moves
 * in but isn't trapped (REQ-375-2).
 */
const ActivityCardNoDeps = Html.component({
	name: 'ActivityCard',
	props: Schema.Struct({
		activity: ActivitySchema,
		/**
		 * Whether a running card takes focus after its beat. The editor's status bar doesn't: the
		 * comic stays usable while it draws, so focus stays with the user (#804).
		 */
		takeFocus: Schema.optional(Schema.Boolean),
		/** The owner has its own models dialog, to open when a new key is saved with none. */
		choosesModels: Schema.optional(Schema.Boolean),
	}),
	model: Schema.Struct({
		elapsed: Schema.Number,
		detailsOpen: Schema.Boolean,
		notify: NotifyStateSchema,
	}),
	message: ActivityCardMessage,
	events: ActivityCardEvents,
}).make({
	init: ($) => {
		const step = $.set({ elapsed: 0, detailsOpen: false, notify: 'unsupported' });
		switch ($.props.activity._tag) {
			case 'Running':
				return step.run(
					...($.props.takeFocus === false ? [] : [Settle.make({})]),
					...($.props.activity.notify
						? [
								ReadNotifyState.make({}).pipe(
									Command.map((state) => ActivityCardMessage.ReadNotify({ state })),
								),
							]
						: []),
				);
			case 'Failed':
				return step.run(Settle.make({}));
			case 'Partial':
				return step;
		}
	},
	update: {
		Ticked: ($) => $.evolve({ elapsed: (elapsed) => elapsed + 1 }),
		PressedCancel: ($) => $.emit(ActivityCardEvents.Cancelled()),
		PressedTryAgain: ($) => $.emit(ActivityCardEvents.TriedAgain()),
		PressedClose: ($) => $.emit(ActivityCardEvents.Closed({})),
		ToggledDetails: ($, { open }) => $.evolve({ detailsOpen: open }),
		ReadNotify: ($, { state }) => $.evolve({ notify: () => state }),
		// Turning it on asks the browser once; an allowed switch stays on, since only the
		// browser's settings can take a permission back.
		ToggledNotify: ($) =>
			$.model.notify === 'off'
				? $.run(
						RequestNotify.make({}).pipe(
							Command.map((state) => ActivityCardMessage.ReadNotify({ state })),
						),
					)
				: $.model,
		Settled: ($, { free }) => {
			if (!free) {
				return $.model;
			}
			return $.run(
				HtmlCommand.focus($.props.activity._tag === 'Failed' ? TryAgainButton : CancelButton, () =>
					ActivityCardMessage.Focused(),
				),
			);
		},
		Focused: ($) => $.model,
		// An accepted key tries the action again at once (#1056).
		SavedNewKey: ($) => $.emit(ActivityCardEvents.TriedAgain()),
		SavedKeyWithoutModels: ($) => $.emit(ActivityCardEvents.Closed({ chooseModels: true })),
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
				return (
					h.section
						.class(styles.card)
						.attr('data-state', 'running')
						// Named for what it is doing, so it is a region a screen reader can find.
						.attr('aria-label', activity.description)
						.children(
							h.p.class(styles.title).children(activity.description),
							// Announced once, when the card appears; the clock below isn't, or a screen
							// reader would read it every second (REQ-043).
							h.p
								.class(styles.visuallyHidden)
								.attr('role', 'status')
								.children(activity.announcement),
							h.div.class(styles.progress).attr('aria-hidden', 'true'),
							h.p.children(m.elapsedSoFar({ time: formatElapsed(model.elapsed) })),
							h.p.class(styles.note).children(activity.note),
							activity.notify ? notifySwitch(h, model.notify) : null,
							h.div
								.class(styles.actions)
								.children(
									h.button
										.class(kit.button)
										.attr('type', 'button')
										.ref(CancelButton)
										.on('click', ActivityCardMessage.PressedCancel())
										.children(m.cancelGeneration()),
								),
						)
				);
			case 'Failed':
				return (
					h.section
						.class(styles.card)
						.attr('data-state', 'failed')
						// Named for what it is doing, so it is a region a screen reader can find.
						.attr('aria-label', activity.title)
						.children(
							// Blot brings the bad news in a speech bubble (#828): one playful word, then
							// the same words and buttons as ever. Blot and the word are decoration.
							h.div.class(styles.bubble).children(
								h.p.class(styles.bang).attr('aria-hidden', 'true').children(m.failedBang()),
								// What failed, why and what to do are announced; the buttons aren't read out.
								h.div
									.attr('role', 'alert')
									.children(
										h.p.class(styles.title).children(activity.title),
										h.p.children(activity.message),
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
								activity.newKey
									? NewKey(h, {
											key: 'new-key',
											props: newKeyProps(activity.newKey, h.props.choosesModels),
											onEmit: {
												Saved: () => ActivityCardMessage.SavedNewKey(),
												NeededModels: () => ActivityCardMessage.SavedKeyWithoutModels(),
											},
										})
									: null,
								h.div
									.class(styles.actions)
									.children(
										h.button
											.class(kit.primary)
											.attr('type', 'button')
											.ref(TryAgainButton)
											.on('click', ActivityCardMessage.PressedTryAgain())
											.children(m.tryAgain()),
										h.button
											.class(kit.button)
											.attr('type', 'button')
											.on('click', ActivityCardMessage.PressedClose())
											.children(m.close()),
									),
							),
							h.img.class(styles.splat).attrs({ src: SPLAT, alt: '', 'aria-hidden': 'true' }),
						)
				);
			case 'Partial':
				return (
					h.section
						.class(styles.card)
						.attr('data-state', 'partial')
						// Named for what it is doing, so it is a region a screen reader can find.
						.attr('aria-label', activity.note)
						.children(
							h.p.class(styles.title).attr('role', 'status').children(activity.note),
							h.div
								.class(styles.actions)
								.children(
									h.button
										.class(kit.button)
										.attr('type', 'button')
										.on('click', ActivityCardMessage.PressedTryAgain())
										.children(activity.retryLabel),
								),
						)
				);
		}
	},
});

/** The card with the browser's notification permission behind it. */
export const ActivityCard = ActivityCardNoDeps.pipe(
	Component.provide(Layer.mergeAll(ReadNotifyState.layer, RequestNotify.layer)),
);
