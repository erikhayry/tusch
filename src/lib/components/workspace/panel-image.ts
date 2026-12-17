import { Schema } from 'effect';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { Switch } from 'effect/ui/kit';
import {
	type GenerationFailureReason,
	GenerationFailureReasonSchema,
} from '#lib/features/comics/client/generation-failure.ts';
import { CreatePanelImage } from '#lib/features/panels/client/create-panel-image.ts';
import { m } from '#lib/paraglide/messages.js';
import { ComicSchema, type ImageFormat } from '#lib/types/comic.ts';
import { ActivityCard } from '../activity-card/activity-card';
import { FAILURES } from '../activity-card/failures';
import { PreferencesNoDeps } from '../preferences/preferences';
import { panelPlace } from './selection';
import { stageImage } from './stage-image';
import cardStyles from '../activity-card/activity-card.module.css';
import styles from './workspace.module.css';

/** What the user asks for in the Generate drawer. */
const DraftFields = { instructions: Schema.String, useCurrentImage: Schema.Boolean };

const FailureSchema = Schema.Struct({
	reason: GenerationFailureReasonSchema,
	details: Schema.NullOr(Schema.String),
});

/** The comic's panel image request: running, or why it failed, with what was asked. */
const RequestSchema = Schema.Struct({
	panelId: Schema.String,
	...DraftFields,
	failure: Schema.NullOr(FailureSchema),
});
type Request = typeof RequestSchema.Type;

export const PanelImageMessage = UiSchema.TaggedEnum({
	ToggledDrawer: {},
	ChangedInstructions: { text: Schema.String },
	ToggledCurrentImage: {},
	Submitted: {},
	Drew: {},
	Failed: FailureSchema.fields,
	Cancelled: {},
	TriedAgain: {},
	ClosedFailure: {},
});

/** Which panel is being drawn, for the storyboard (REQ-301-4); `null` once none is. */
export const PanelImageEvents = UiSchema.TaggedEnum({
	Drawing: { panelId: Schema.NullOr(Schema.String) },
});

const PanelImageModel = Schema.Struct({
	/** The drawer, open for one panel, with what is typed in it. */
	drawer: Schema.NullOr(Schema.Struct({ panelId: Schema.String, ...DraftFields })),
	request: Schema.NullOr(RequestSchema),
	/** How many requests have started: the activity card's key, so each starts at 0:00. */
	runs: Schema.Number,
});

const GenerateButton = Html.ref('PanelImage.generate', 'button');
const ImageFrame = Html.ref('PanelImage.image', 'div');
const focusGenerate = HtmlCommand.focus(GenerateButton, () => Component.noop);
const focusImage = HtmlCommand.focus(ImageFrame, () => Component.noop);

const VARIANTS: Record<ImageFormat, () => string> = {
	both: m.variantBoth,
	portrait: m.variantPortrait,
	landscape: m.variantLandscape,
};

/** The card's words for a failure; a panel image that never came says so plainly (REQ-447-6). */
const failureText = (reason: GenerationFailureReason) =>
	reason === 'noImage'
		? { message: m.failedNoPanelImage, next: m.failedInvalidAnswerNext }
		: FAILURES[reason];

const running = (request: Request | null) => request !== null && request.failure === null;

/** The request, with how it ends as this component's messages. */
const requestImage = (comicId: string, request: Request) =>
	CreatePanelImage.make({
		request: {
			comicId,
			panelId: request.panelId,
			instructions: request.instructions,
			useCurrentImage: request.useCurrentImage,
		},
	}).pipe(
		Command.match({
			onSuccess: () => PanelImageMessage.Drew(),
			onFailure: ({ reason, details }) => PanelImageMessage.Failed({ reason, details }),
		}),
		// The new image is in the comic before the card goes, so focus can move to it.
		Command.afterRefetch('10 seconds'),
	);

/**
 * A panel's image on the stage, with Generate and its drawer (docs/v2/ux-proposal.md, "Panel
 * stage" and "Generate drawer"). The request belongs to the comic: the workspace keeps this
 * one instance while the user moves between panels, the cover and the cast, so it runs on,
 * and leaving the comic ends it (REQ-301-4). While it runs, the activity card stands in for
 * that panel's image, and no other panel can start one (REQ-468-4).
 */
export const PanelImageNoDeps = Html.component({
	name: 'PanelImage',
	props: Schema.Struct({ comic: ComicSchema, panelId: Schema.NullOr(Schema.String) }),
	model: PanelImageModel,
	message: PanelImageMessage,
	events: PanelImageEvents,
	// Read only so a language switch redraws it in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
}).make({
	init: () => ({ drawer: null, request: null, runs: 0 }),
	update: {
		ToggledDrawer: ($) => {
			const panelId = $.props.panelId;
			if (panelId === null) {
				return $.model;
			}
			return $.evolve({
				drawer: (drawer) =>
					drawer?.panelId === panelId
						? null
						: { panelId, instructions: '', useCurrentImage: false },
			});
		},
		ChangedInstructions: ($, { text }) =>
			$.evolve({ drawer: (drawer) => drawer && { ...drawer, instructions: text } }),
		ToggledCurrentImage: ($) =>
			$.evolve({
				drawer: (drawer) => drawer && { ...drawer, useCurrentImage: !drawer.useCurrentImage },
			}),
		// One request per comic at a time: a repeat while one runs starts nothing (REQ-032).
		Submitted: ($) => {
			const { drawer } = $.model;
			if (running($.model.request) || drawer === null) {
				return $.model;
			}
			const request = { ...drawer, failure: null };
			return $.evolve({ request: () => request, drawer: () => null, runs: (n) => n + 1 })
				.run(requestImage($.props.comic.id, request))
				.emit(PanelImageEvents.Drawing({ panelId: request.panelId }));
		},
		// Focus goes to the new image only where it shows: the user may be on another panel.
		Drew: ($) => {
			const drawn = $.model.request?.panelId === $.props.panelId;
			const done = $.evolve({ request: () => null }).emit(
				PanelImageEvents.Drawing({ panelId: null }),
			);
			return drawn ? done.run(focusImage) : done;
		},
		Failed: ($, { reason, details }) =>
			$.evolve({
				request: (request) => request && { ...request, failure: { reason, details } },
			}).emit(PanelImageEvents.Drawing({ panelId: null })),
		Cancelled: ($) =>
			$.evolve({ request: () => null })
				.run(Command.interrupt(CreatePanelImage), focusGenerate)
				.emit(PanelImageEvents.Drawing({ panelId: null })),
		TriedAgain: ($) => {
			const { request } = $.model;
			if (request === null || running(request)) {
				return $.model;
			}
			return $.evolve({ request: () => ({ ...request, failure: null }), runs: (n) => n + 1 })
				.run(requestImage($.props.comic.id, request))
				.emit(PanelImageEvents.Drawing({ panelId: request.panelId }));
		},
		ClosedFailure: ($) => $.evolve({ request: () => null }).run(focusGenerate),
	},
	view: (h, model) => {
		const { comic, panelId } = h.props;
		const place = panelId === null ? null : panelPlace(comic, panelId);
		if (place === null) {
			return h.div.attr('hidden', '');
		}
		const { panel, number } = place;
		const request = model.request?.panelId === panel.id ? model.request : null;

		if (request) {
			const failure = request.failure;
			const words = failure && failureText(failure.reason);
			return ActivityCard(h, {
				key: `panel-image-${model.runs}-${failure === null ? 'running' : 'failed'}`,
				props: {
					activity:
						failure === null || words === null
							? {
									_tag: 'Running',
									description: m.drawingPanelImage({
										number,
										title: panel.editorialTitle,
										variants: VARIANTS[comic.imageFormat ?? 'both'](),
									}),
									announcement: m.generatingImageAnnouncement(),
									note: m.stayInComic(),
									notify: true,
								}
							: {
									_tag: 'Failed',
									title: m.generationFailedImageTitle(),
									message: words.message(),
									nextStep: words.next(),
									details: failure.details,
								},
				},
				onEmit: {
					Cancelled: () => PanelImageMessage.Cancelled(),
					TriedAgain: () => PanelImageMessage.TriedAgain(),
					Closed: () => PanelImageMessage.ClosedFailure(),
				},
			});
		}

		const drawer = model.drawer?.panelId === panel.id ? model.drawer : null;
		const busy = running(model.request);
		const generate = h.button
			.class(styles.action)
			.ref(GenerateButton)
			.attrs({
				type: 'button',
				'aria-expanded': drawer ? 'true' : 'false',
				'aria-controls': 'panel-image-drawer',
				...(busy && { 'aria-describedby': 'panel-image-busy' }),
			})
			.disabled(busy)
			.on('click', PanelImageMessage.ToggledDrawer())
			.children(panel.image ? m.generateNewImage() : m.addImage());

		return h.div.class(styles.stageBody).children(
			stageImage(h, panel.image, m.noPanelImage(), ImageFrame),
			h.div.class(styles.imageActions).children(generate),
			busy ? h.p.attr('id', 'panel-image-busy').children(m.imageBusy()) : null,
			drawer
				? h.form
						.class(styles.drawer)
						.attrs({ id: 'panel-image-drawer', novalidate: '' })
						.on('submit', PanelImageMessage.Submitted())
						.children(
							h.label
								.class(styles.label)
								.attr('for', 'panel-image-instructions')
								.children(m.imageInstructions()),
							h.textarea
								.class(styles.textarea)
								.attrs({
									id: 'panel-image-instructions',
									rows: '3',
									'aria-describedby': 'panel-image-look-note',
								})
								.value(drawer.instructions)
								.on('input', ({ value }) => PanelImageMessage.ChangedInstructions({ text: value })),
							h.p
								.class(styles.hint)
								.attr('id', 'panel-image-look-note')
								.children(comic.written ? m.writtenLookNote() : m.lookNote()),
							panel.image
								? Switch(h, {
										props: { checked: drawer.useCurrentImage },
										onToggle: () => PanelImageMessage.ToggledCurrentImage(),
										view: (parts) =>
											h.label
												.class(cardStyles.notify)
												.children(
													parts
														.root(h.button.class(cardStyles.switch))
														.children(parts.thumb(h.span.class(cardStyles.thumb))),
													m.useCurrentImage(),
												),
									})
								: null,
							h.button.class(styles.button).attr('type', 'submit').children(m.generate()),
						)
				: null,
		);
	},
});

export const PanelImage = PanelImageNoDeps.pipe(Component.provide(CreatePanelImage.layer));
