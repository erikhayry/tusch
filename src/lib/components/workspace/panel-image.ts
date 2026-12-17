import { Layer, Schema, Struct } from 'effect';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { FileDrop, makeTabs, Switch } from 'effect/ui/kit';
import {
	type GenerationFailureReason,
	GenerationFailureReasonSchema,
} from '#lib/features/comics/client/generation-failure.ts';
import { CreatePanelImage } from '#lib/features/panels/client/create-panel-image.ts';
import { PreparePhoto } from '#lib/features/panels/client/prepare-photo.ts';
import { RemovePanelVariant } from '#lib/features/panels/client/remove-panel-variant.ts';
import {
	UploadFailureReasonSchema,
	UploadPanelImage,
	type UploadFailureReason,
} from '#lib/features/panels/client/upload-panel-image.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	ComicSchema,
	type ImageFormat,
	type ImageVariant,
	ImageVariantSchema,
	type Panel,
} from '#lib/types/comic.ts';
import { ActivityCard } from '../activity-card/activity-card';
import { FAILURES } from '../activity-card/failures';
import { confirmDialog } from '../confirm-dialog/confirm-dialog';
import { PreferencesNoDeps } from '../preferences/preferences';
import { panelPlace } from './selection';
import { stageImage } from './stage-image';
import cardStyles from '../activity-card/activity-card.module.css';
import styles from './workspace.module.css';

/** What the user asks for in the Generate drawer. */
const DraftFields = {
	instructions: Schema.String,
	useCurrentImage: Schema.Boolean,
	/** A photo attached for this request only, as a data URL (REQ-354). */
	photo: Schema.NullOr(Schema.String),
};

/** The file types Upload and "Attach a photo" take (REQ-584-7, REQ-354-7). */
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

const FailureSchema = Schema.Struct({
	reason: GenerationFailureReasonSchema,
	details: Schema.NullOr(Schema.String),
});

/** The comic's panel image request: running, or why it failed, with what was asked. */
const RequestSchema = Schema.Struct({
	panelId: Schema.String,
	...DraftFields,
	/** Set when the request makes only the variant the image lacks (REQ-279-1). */
	variant: Schema.NullOr(ImageVariantSchema),
	failure: Schema.NullOr(FailureSchema),
});
type Request = typeof RequestSchema.Type;

export const PanelImageMessage = UiSchema.TaggedEnum({
	ToggledDrawer: {},
	ChangedInstructions: { text: Schema.String },
	ToggledCurrentImage: {},
	Submitted: {},
	PickedPhoto: { file: Schema.instanceOf(File) },
	RejectedPhoto: {},
	PreparedPhoto: { dataUrl: Schema.String },
	FailedPhoto: {},
	RemovedPhoto: {},
	PickedUpload: { file: Schema.instanceOf(File) },
	RejectedUpload: {},
	Uploaded: { variant: ImageVariantSchema },
	FailedUpload: { reason: UploadFailureReasonSchema },
	PickedVariant: { variant: ImageVariantSchema },
	CreatedVariant: { variant: ImageVariantSchema },
	Drew: { failedVariant: Schema.NullOr(ImageVariantSchema) },
	Failed: FailureSchema.fields,
	Cancelled: {},
	TriedAgain: {},
	ClosedFailure: {},
	AskedRemoveVariant: {},
	CancelledRemove: {},
	ConfirmedRemove: {},
	RemovedVariant: {},
	FailedRemove: {},
});

type PanelImageMessage = typeof PanelImageMessage.Type;

/** Which panel is being drawn, for the storyboard (REQ-301-4); `null` once none is. */
export const PanelImageEvents = UiSchema.TaggedEnum({
	Drawing: { panelId: Schema.NullOr(Schema.String) },
});

const PanelImageModel = Schema.Struct({
	/** The drawer, open for one panel, with what is typed in it and how its photo is doing. */
	drawer: Schema.NullOr(
		Schema.Struct({
			panelId: Schema.String,
			...DraftFields,
			photoState: Schema.Literals(['none', 'preparing', 'refused']),
		}),
	),
	/** An upload running on a panel, and the last one that failed and why (REQ-584). */
	uploading: Schema.NullOr(Schema.String),
	uploadError: Schema.NullOr(
		Schema.Struct({ panelId: Schema.String, reason: UploadFailureReasonSchema }),
	),
	request: Schema.NullOr(RequestSchema),
	/** How many requests have started: the activity card's key, so each starts at 0:00. */
	runs: Schema.Number,
	/** The variant tab picked, when the format asks for both (REQ-103-4). */
	tab: ImageVariantSchema,
	/** The variant the last request couldn't make, on its panel, until the next one (REQ-103-3). */
	partial: Schema.NullOr(Schema.Struct({ panelId: Schema.String, variant: ImageVariantSchema })),
	/** The variant "Remove this version" asks about, then removes. */
	removing: Schema.NullOr(
		Schema.Struct({
			panelId: Schema.String,
			variant: ImageVariantSchema,
			confirmed: Schema.Boolean,
		}),
	),
	/** The last removal failed; it says so until the next one (REQ-279-2). */
	removeFailed: Schema.Boolean,
});

const GenerateButton = Html.ref('PanelImage.generate', 'button');
const AttachButton = Html.ref('PanelImage.attach', 'button');
const focusAttach = HtmlCommand.focus(AttachButton, () => Component.noop);
const RemoveButton = Html.ref('PanelImage.remove', 'button');
const ImageFrame = Html.ref('PanelImage.image', 'div');
const focusGenerate = HtmlCommand.focus(GenerateButton, () => Component.noop);
const focusRemove = HtmlCommand.focus(RemoveButton, () => Component.noop);
const focusImage = HtmlCommand.focus(ImageFrame, () => Component.noop);

const VariantTabs = makeTabs({ value: ImageVariantSchema });

/** What went wrong with an upload, and what to do (REQ-584-7). */
const UPLOAD_ERRORS: Record<UploadFailureReason, () => string> = {
	unreadable: m.chooseImageFile,
	storage: m.uploadNotSaved,
};

const EMPTY_DRAFT = { instructions: '', useCurrentImage: false, photo: null };

/** Built per draw, so the words follow the language. */
const VARIANT_WORDS: Record<
	ImageVariant,
	{
		tab: () => string;
		create: () => string;
		missing: () => string;
		removeTitle: () => string;
		failed: () => string;
	}
> = {
	portrait: {
		tab: m.variantTabPortrait,
		create: m.createPortraitImage,
		missing: m.noPortraitImage,
		removeTitle: m.removePortraitTitle,
		failed: m.portraitImageFailed,
	},
	landscape: {
		tab: m.variantTabLandscape,
		create: m.createLandscapeImage,
		missing: m.noLandscapeImage,
		removeTitle: m.removeLandscapeTitle,
		failed: m.landscapeImageFailed,
	},
};
const VARIANT_ORDER: ReadonlyArray<ImageVariant> = ['portrait', 'landscape'];

const other = (variant: ImageVariant): ImageVariant =>
	variant === 'portrait' ? 'landscape' : 'portrait';

/** Which variant the stage shows when there are no tabs: the format's, or the one there is. */
const singleVariant = (format: ImageFormat, panel: Panel): ImageVariant => {
	const wanted = format === 'landscape' ? 'landscape' : 'portrait';
	return panel.image && !panel.image[wanted] ? other(wanted) : wanted;
};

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
			variant: request.variant,
			photo: request.photo,
		},
	}).pipe(
		Command.match({
			onSuccess: ({ failedVariant }) => PanelImageMessage.Drew({ failedVariant }),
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
type Drawer = NonNullable<typeof PanelImageModel.Type.drawer>;

/**
 * "Attach a photo" in the Generate drawer: the photo goes with this request only and is never
 * stored (REQ-354). A refused file says why next to the button (REQ-354-7).
 */
const photoField = (h: Html.H<PanelImageMessage>, drawer: Drawer) =>
	FileDrop(h, {
		props: { accept: IMAGE_TYPES, disabled: drawer.photoState === 'preparing' },
		onEmit: {
			Picked: ({ files: [file] }) =>
				file === undefined ? undefined : PanelImageMessage.PickedPhoto({ file }),
			Rejected: () => PanelImageMessage.RejectedPhoto(),
		},
		view: (drop) =>
			drop.root(h.div.class(styles.photo)).children(
				drawer.photo === null
					? drop
							.trigger(h.button.class(styles.action))
							.ref(AttachButton)
							.attr(
								'aria-describedby',
								drawer.photoState === 'refused'
									? 'panel-image-photo-error'
									: 'panel-image-photo-note',
							)
							.children(m.attachPhoto())
					: h.div
							.class(styles.photoPreview)
							.children(
								h.img.class(styles.photoImage).attrs({ src: drawer.photo, alt: m.attachedPhoto() }),
								h.button
									.class(styles.action)
									.attr('type', 'button')
									.on('click', PanelImageMessage.RemovedPhoto())
									.children(m.removePhoto()),
							),
				h.p
					.class(styles.hint)
					.attrs({ id: 'panel-image-photo-note', role: 'status' })
					.children(drawer.photoState === 'preparing' ? m.preparingPhoto() : m.photoNote()),
				drawer.photoState === 'refused'
					? h.p
							.class(styles.error)
							.attrs({ id: 'panel-image-photo-error', role: 'alert' })
							.children(m.chooseImageFile())
					: null,
			),
	});

export const PanelImageNoDeps = Html.component({
	name: 'PanelImage',
	props: Schema.Struct({ comic: ComicSchema, panelId: Schema.NullOr(Schema.String) }),
	model: PanelImageModel,
	message: PanelImageMessage,
	events: PanelImageEvents,
	// Read only so a language switch redraws it in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
}).make({
	init: () => ({
		drawer: null,
		request: null,
		runs: 0,
		tab: 'portrait' as const,
		partial: null,
		removing: null,
		removeFailed: false,
		uploading: null,
		uploadError: null,
	}),
	update: {
		ToggledDrawer: ($) => {
			const panelId = $.props.panelId;
			if (panelId === null) {
				return $.model;
			}
			return $.evolve({
				drawer: (drawer) =>
					drawer?.panelId === panelId ? null : { panelId, ...EMPTY_DRAFT, photoState: 'none' },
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
			// A photo still being scaled isn't sent half-ready.
			if (drawer.photoState === 'preparing') {
				return $.model;
			}
			const request = { ...Struct.omit(drawer, ['photoState']), variant: null, failure: null };
			return $.evolve({
				request: () => request,
				drawer: () => null,
				partial: () => null,
				runs: (n) => n + 1,
			})
				.run(requestImage($.props.comic.id, request))
				.emit(PanelImageEvents.Drawing({ panelId: request.panelId }));
		},
		PickedVariant: ($, { variant }) => $.evolve({ tab: variant }),
		// Makes only the variant the image lacks; the other stays as it is (REQ-279-1).
		CreatedVariant: ($, { variant }) => {
			const panelId = $.props.panelId;
			if (panelId === null || running($.model.request)) {
				return $.model;
			}
			const request = { panelId, ...EMPTY_DRAFT, variant, failure: null };
			return $.evolve({
				request: () => request,
				drawer: () => null,
				partial: () => null,
				tab: variant,
				runs: (n) => n + 1,
			})
				.run(requestImage($.props.comic.id, request))
				.emit(PanelImageEvents.Drawing({ panelId }));
		},
		// Focus goes to the new image only where it shows: the user may be on another panel.
		Drew: ($, { failedVariant }) => {
			const request = $.model.request;
			const drawn = request?.panelId === $.props.panelId;
			const made = failedVariant === 'portrait' ? 'landscape' : 'portrait';
			const done = $.evolve({
				request: () => null,
				// The tab shows what came; a variant that didn't come is offered again (REQ-103-3).
				...(failedVariant && request
					? {
							partial: () => ({ panelId: request.panelId, variant: failedVariant }),
							tab: () => made,
						}
					: {}),
			}).emit(PanelImageEvents.Drawing({ panelId: null }));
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
		// The drawer opens again with everything asked, the photo too (REQ-354-9).
		ClosedFailure: ($) => {
			const request = $.model.request;
			if (request === null || request.variant !== null) {
				return $.evolve({ request: () => null }).run(focusGenerate);
			}
			const draft = Struct.omit(request, ['variant', 'failure']);
			return $.evolve({
				request: () => null,
				drawer: () => ({ ...draft, photoState: 'none' as const }),
			}).run(focusGenerate);
		},
		// The photo is scaled down in the browser and kept only in the drawer (REQ-354-6, -8).
		PickedPhoto: ($, { file }) =>
			$.model.drawer === null
				? $.model
				: $.evolve({
						drawer: (drawer) => drawer && { ...drawer, photo: null, photoState: 'preparing' },
					}).run(
						PreparePhoto.make({ file }).pipe(
							Command.match({
								onSuccess: ({ dataUrl }) => PanelImageMessage.PreparedPhoto({ dataUrl }),
								onFailure: () => PanelImageMessage.FailedPhoto(),
							}),
						),
					),
		RejectedPhoto: ($) =>
			$.evolve({
				drawer: (drawer) => drawer && { ...drawer, photo: null, photoState: 'refused' },
			}),
		PreparedPhoto: ($, { dataUrl }) =>
			$.evolve({
				drawer: (drawer) => drawer && { ...drawer, photo: dataUrl, photoState: 'none' },
			}),
		FailedPhoto: ($) =>
			$.evolve({
				drawer: (drawer) => drawer && { ...drawer, photo: null, photoState: 'refused' },
			}),
		// Focus goes back to "Attach a photo", never to the removed button.
		RemovedPhoto: ($) =>
			$.evolve({ drawer: (drawer) => drawer && { ...drawer, photo: null } }).run(focusAttach),
		// One upload at a time, and none while an image is being made for this panel.
		PickedUpload: ($, { file }) => {
			const panelId = $.props.panelId;
			if (panelId === null || $.model.uploading !== null || $.model.request?.panelId === panelId) {
				return $.model;
			}
			return $.evolve({ uploading: () => panelId, uploadError: () => null }).run(
				UploadPanelImage.make({ comicId: $.props.comic.id, panelId, file }).pipe(
					Command.match({
						onSuccess: (variant) => PanelImageMessage.Uploaded({ variant }),
						onFailure: ({ reason }) => PanelImageMessage.FailedUpload({ reason }),
					}),
					// The new image is in the comic before focus moves to it.
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		RejectedUpload: ($) => {
			const panelId = $.props.panelId;
			return panelId === null
				? $.model
				: $.evolve({ uploadError: () => ({ panelId, reason: 'unreadable' as const }) });
		},
		Uploaded: ($, { variant }) =>
			$.evolve({ uploading: () => null, tab: variant, partial: () => null }).run(focusImage),
		FailedUpload: ($, { reason }) => {
			const panelId = $.model.uploading;
			return $.evolve({
				uploading: () => null,
				uploadError: () => (panelId === null ? null : { panelId, reason }),
			});
		},
		AskedRemoveVariant: ($) => {
			const panelId = $.props.panelId;
			if (panelId === null || running($.model.request)) {
				return $.model;
			}
			return $.evolve({
				removing: () => ({ panelId, variant: $.model.tab, confirmed: false }),
				removeFailed: false,
			});
		},
		CancelledRemove: ($) => $.evolve({ removing: () => null }).run(focusRemove),
		// A second confirm while the first is removing does nothing.
		ConfirmedRemove: ($) => {
			const removing = $.model.removing;
			if (removing === null || removing.confirmed) {
				return $.model;
			}
			return $.evolve({ removing: () => ({ ...removing, confirmed: true }) }).run(
				RemovePanelVariant.make({
					comicId: $.props.comic.id,
					panelId: removing.panelId,
					variant: removing.variant,
				}).pipe(
					Command.match({
						onSuccess: () => PanelImageMessage.RemovedVariant(),
						onFailure: () => PanelImageMessage.FailedRemove(),
					}),
					// The variant is gone from the comic before the dialog's answer shows.
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		// The tab moves to the variant left, and focus to its image (docs/rules/forms.md).
		RemovedVariant: ($) => {
			const removed = $.model.removing?.variant;
			return $.evolve({
				removing: () => null,
				tab: (tab) => (removed === undefined ? tab : other(removed)),
			}).run(focusImage);
		},
		FailedRemove: ($) => $.evolve({ removing: () => null, removeFailed: true }).run(focusRemove),
	},
	view: (h, model) => {
		const { comic, panelId } = h.props;
		const place = panelId === null ? null : panelPlace(comic, panelId);
		if (place === null) {
			return h.div.attr('hidden', '');
		}
		const { panel, number } = place;
		const format = comic.imageFormat ?? 'both';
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
										variants: VARIANTS[request.variant ?? format](),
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
		const image = panel.image;
		const both = image?.portrait !== undefined && image.landscape !== undefined;
		const busyNote = busy ? { 'aria-describedby': 'panel-image-busy' } : {};
		const generate = h.button
			.class(styles.action)
			.ref(GenerateButton)
			.attrs({
				type: 'button',
				'aria-expanded': drawer ? 'true' : 'false',
				'aria-controls': 'panel-image-drawer',
				...busyNote,
			})
			.disabled(busy)
			.on('click', PanelImageMessage.ToggledDrawer())
			.children(image ? m.generateNewImage() : m.addImage());

		const uploading = model.uploading !== null;
		const uploadError = model.uploadError?.panelId === panel.id ? model.uploadError.reason : null;

		// The user's own picture, by the button or a drop on the stage (REQ-584).
		return FileDrop(h, {
			props: { accept: IMAGE_TYPES, disabled: busy || uploading },
			onEmit: {
				Picked: ({ files: [file] }) =>
					file === undefined ? undefined : PanelImageMessage.PickedUpload({ file }),
				Rejected: () => PanelImageMessage.RejectedUpload(),
			},
			view: (drop) => {
				const upload = drop
					.trigger(h.button.class(styles.action))
					.attrs(uploadError ? { 'aria-describedby': 'panel-image-upload-error' } : busyNote)
					.children(m.uploadImage());
				// One variant on the stage, with the actions it has (docs/v2/ux-proposal.md, "Panel stage").
				const variantBody = (variant: ImageVariant, tabbed: boolean) => {
					if (image && !image[variant]) {
						return [
							stageImage(h, image, VARIANT_WORDS[variant].missing(), { ref: ImageFrame, variant }),
							h.div.class(styles.imageActions).children(
								h.button
									.class(styles.action)
									.attrs({ type: 'button', ...busyNote })
									.disabled(busy)
									.on('click', PanelImageMessage.CreatedVariant({ variant }))
									.children(VARIANT_WORDS[variant].create()),
							),
						];
					}
					return [
						stageImage(h, image, m.noPanelImage(), { ref: ImageFrame, variant }),
						h.div.class(styles.imageActions).children(
							generate,
							upload,
							tabbed && both
								? h.button
										.class(styles.action)
										.ref(RemoveButton)
										.attrs({ type: 'button', ...busyNote })
										.disabled(busy)
										.on('click', PanelImageMessage.AskedRemoveVariant())
										.children(m.removeThisVersion())
								: null,
						),
					];
				};

				// Tabs only when the format asks for both and there is an image to show (REQ-103-4).
				const body =
					format === 'both' && image
						? VariantTabs(h, {
								props: { value: model.tab, tabs: VARIANT_ORDER.map((value) => ({ value })) },
								onEmit: {
									Selected: ({ value }) => PanelImageMessage.PickedVariant({ variant: value }),
								},
								view: (parts) =>
									parts.root(h.div.class(styles.variants)).children(
										parts
											.list(h.div.class(styles.tabs).attr('aria-label', m.imageVersions()))
											.children(
												VARIANT_ORDER.map((value) =>
													parts
														.tab({ element: h.button.class(styles.tab), value })
														.children(VARIANT_WORDS[value].tab()),
												),
											),
										VARIANT_ORDER.map((value) =>
											parts
												.panel({ element: h.div.class(styles.tabPanel), value })
												?.children(variantBody(value, true)),
										),
									),
							})
						: variantBody(singleVariant(format, panel), false);

				const partial = model.partial?.panelId === panel.id ? model.partial.variant : null;
				const removing = model.removing?.panelId === panel.id ? model.removing : null;

				return drop.root(h.div.class(styles.stageBody)).children(
					partial
						? ActivityCard(h, {
								key: `panel-image-${model.runs}-partial`,
								props: {
									activity: {
										_tag: 'Partial',
										note: VARIANT_WORDS[partial].failed(),
										retryLabel: VARIANT_WORDS[partial].create(),
									},
								},
								onEmit: {
									Cancelled: () => undefined,
									// Try again makes the variant that didn't come (REQ-103-3).
									TriedAgain: () => PanelImageMessage.CreatedVariant({ variant: partial }),
									Closed: () => undefined,
								},
							})
						: null,
					body,
					busy ? h.p.attr('id', 'panel-image-busy').children(m.imageBusy()) : null,
					uploading ? h.p.attr('role', 'status').children(m.uploadingImage()) : null,
					uploadError
						? h.p
								.class(styles.error)
								.attrs({ id: 'panel-image-upload-error', role: 'alert' })
								.children(UPLOAD_ERRORS[uploadError]())
						: null,
					model.removeFailed
						? h.p.class(styles.error).attr('role', 'alert').children(m.versionNotRemoved())
						: null,
					confirmDialog(h, {
						open: removing !== null && !removing.confirmed,
						title: removing ? VARIANT_WORDS[removing.variant].removeTitle() : '',
						description: m.removeVersionDescription(),
						confirm: m.removeThisVersion(),
						onCancel: () => PanelImageMessage.CancelledRemove(),
						onConfirm: PanelImageMessage.ConfirmedRemove(),
					}),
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
										.on('input', ({ value }) =>
											PanelImageMessage.ChangedInstructions({ text: value }),
										),
									h.p
										.class(styles.hint)
										.attr('id', 'panel-image-look-note')
										.children(comic.written ? m.writtenLookNote() : m.lookNote()),
									image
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
									photoField(h, drawer),
									h.button.class(styles.button).attr('type', 'submit').children(m.generate()),
								)
						: null,
				);
			},
		});
	},
});

export const PanelImage = PanelImageNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			CreatePanelImage.layer,
			RemovePanelVariant.layer,
			UploadPanelImage.layer,
			PreparePhoto.layer,
		),
	),
);
