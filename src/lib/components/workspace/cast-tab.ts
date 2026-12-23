import { Layer, Schema } from 'effect';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { Dialog } from 'effect/ui/kit';
import { GenerationFailureReasonSchema } from '#lib/features/comics/client/generation-failure.ts';
import {
	FixCharacterCrop,
	RemoveCharacterMark,
	SaveCropBox,
	UndoCropFix,
} from '#lib/features/panels/client/character-crops.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { type CharacterBoxes, type Comic, ComicSchema } from '#lib/types/comic.ts';
import { ActivityCard } from '../activity-card/activity-card';
import { failureWords } from '../activity-card/failures';
import { confirmDialog } from '../confirm-dialog/confirm-dialog';
import { PreferencesNoDeps } from '../preferences/preferences';
import { StoredImage } from '../stored-image/stored-image';
import { castTiles, lookParts } from './cast';
import { CropPreview } from './crop-preview';
import { EditLookForm } from './edit-look';
import { hrefOf, shownVariant } from './selection';
import castStyles from './cast.module.css';
import textStyles from './text.module.css';
import inspectorStyles from './crop-inspector.module.css';
import dialogStyles from './dialog.module.css';
import kit from '../kit/controls.module.css';

type Character = Comic['characters'][number];
type Box = CharacterBoxes['head'];

const LOOK_LABELS = {
	age: m.lookAge,
	hair: m.lookHair,
	eyes: m.lookEyes,
	build: m.lookBuild,
	outfit: m.lookOutfit,
} as const;

/** How far one arrow key press moves or resizes the crop box, in the image's pixels. */
const BOX_STEP = 10;

const FailureSchema = Schema.Struct({
	reason: GenerationFailureReasonSchema,
	details: Schema.NullOr(Schema.String),
});

const CastModel = Schema.Struct({
	/** The crop the inspector shows, by its character image's id. */
	inspecting: Schema.NullOr(Schema.String),
	/** The head box moved by keyboard and not saved yet. */
	box: Schema.NullOr(
		Schema.Struct({
			x: Schema.Number,
			y: Schema.Number,
			width: Schema.Number,
			height: Schema.Number,
		}),
	),
	/** A crop fix running, or why it failed (REQ-219-4). */
	fix: Schema.NullOr(
		Schema.Struct({ imageId: Schema.String, failure: Schema.NullOr(FailureSchema) }),
	),
	/** Counts fixes, so each card starts its clock at 0:00. */
	runs: Schema.Number,
	/** "Not this character" asks first (REQ-497-1). */
	confirming: Schema.Boolean,
	/** A local change running: undo, removal or saving the box. */
	changing: Schema.Boolean,
	/** The last local change that failed; it says so until the next one. */
	changeFailed: Schema.Boolean,
});
type CastModel = typeof CastModel.Type;

export const CastMessage = UiSchema.TaggedEnum({
	OpenedCrop: { imageId: Schema.String },
	ClosedCrop: {},
	PressedFix: {},
	Fixed: {},
	FixFailed: FailureSchema.fields,
	CancelledFix: {},
	ClosedFixFailure: {},
	PressedUndo: {},
	Undone: {},
	PressedNotThis: {},
	CancelledNotThis: {},
	ConfirmedNotThis: {},
	Removed: { characterId: Schema.String },
	MovedBox: { dx: Schema.Number, dy: Schema.Number, dw: Schema.Number, dh: Schema.Number },
	PressedSaveBox: {},
	SavedBox: {},
	ChangeFailed: {},
});
type CastMessage = typeof CastMessage.Type;

const cropId = (imageId: string) => `crop-${imageId}`;
const NameRef = Html.ref('Cast.name', 'h3');
const FixButton = Html.ref('Cast.fix', 'button');
const FullCrop = Html.ref('Cast.full', 'div');
const focusOn = <N extends HTMLElement>(
	ref: Parameters<typeof HtmlCommand.focus<N, Component.Noop>>[0],
) => HtmlCommand.focus(ref, () => Component.noop);

/** The crop the inspector shows: its character, its panel's number, and the image it came from. */
const inspected = (comic: Comic, imageId: string | null) => {
	if (imageId === null) {
		return null;
	}
	for (const character of comic.characters) {
		const crop = character.images.find(({ id }) => id === imageId);
		if (crop) {
			const index = comic.panels.findIndex(({ id }) => id === crop.panelId);
			const panel = comic.panels[index];
			const source = panel && shownVariant(panel.image);
			const placed = source?.characters?.find(({ id }) => id === character.id);
			const boxes = crop.boxes ?? placed;
			return { character, crop, number: index + 1, source, boxes };
		}
	}
	return null;
};

const fixing = (model: CastModel) => model.fix !== null && model.fix.failure === null;

/** A crop request's or change's arguments, from the crop the inspector shows. */
const argsOf = (comic: Comic, imageId: string) => {
	const shown = inspected(comic, imageId);
	return shown ? { comicId: comic.id, characterId: shown.character.id, imageId } : null;
};

/** A box as a share of the picture, so the mark scales with the image shown. */
const boxStyle = (box: Box, width: number, height: number) =>
	[
		`inset-inline-start: ${(box.x / width) * 100}%`,
		`inset-block-start: ${(box.y / height) * 100}%`,
		`inline-size: ${(box.width / width) * 100}%`,
		`block-size: ${(box.height / height) * 100}%`,
	].join('; ');

/** The box moved by `step`, kept whole and inside the picture. */
const moved = (
	box: Box,
	{ dx, dy, dw, dh }: { dx: number; dy: number; dw: number; dh: number },
	width: number,
	height: number,
): Box => {
	const w = Math.min(width, Math.max(BOX_STEP, Math.round(box.width + dw)));
	const h = Math.min(height, Math.max(BOX_STEP, Math.round(box.height + dh)));
	return {
		x: Math.min(width - w, Math.max(0, Math.round(box.x + dx))),
		y: Math.min(height - h, Math.max(0, Math.round(box.y + dy))),
		width: w,
		height: h,
	};
};

const ARROWS: Record<string, { x: number; y: number }> = {
	ArrowLeft: { x: -1, y: 0 },
	ArrowRight: { x: 1, y: 0 },
	ArrowUp: { x: 0, y: -1 },
	ArrowDown: { x: 0, y: 1 },
};

/**
 * The Cast tab (docs/v2/ux-proposal.md, "Cast"): a card per character with its name, how many
 * panels it is in, its look, and a thumbnail for each of those panels (REQ-472-1, REQ-297-3).
 * A stored crop opens the crop inspector: the panel image with the crop marked, the full-body
 * crop, and Fix crop, Undo crop fix and Not this character (REQ-472-2, REQ-219, REQ-497). A
 * crop never stored is a preview with a dashed border that opens its panel (REQ-472-3).
 */
const CastLayoutSchema = Schema.Literals(['cards', 'one']);

export const CastTabNoDeps = Html.component({
	name: 'CastTab',
	props: Schema.Struct({
		comic: ComicSchema,
		currentId: Schema.NullOr(Schema.String),
		/**
		 * `cards` lists every character, as a phone's Cast tab does; `one` draws only the chosen
		 * one, for the right panel from 48em, where the left panel lists them (#807).
		 */
		layout: CastLayoutSchema,
	}),
	model: CastModel,
	message: CastMessage,
	// Read only so a language switch redraws it in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
}).make({
	init: (): CastModel => ({
		inspecting: null,
		box: null,
		fix: null,
		runs: 0,
		confirming: false,
		changing: false,
		changeFailed: false,
	}),
	update: {
		OpenedCrop: ($, { imageId }) =>
			$.evolve({ inspecting: () => imageId, box: () => null, changeFailed: () => false }),
		// A fix keeps running when the inspector closes; its card shows when it opens again.
		ClosedCrop: ($) =>
			$.evolve({ inspecting: () => null, box: () => null, confirming: () => false }),
		// One fix at a time: a repeat while one runs starts nothing (REQ-032).
		PressedFix: ($) => {
			const args = $.model.inspecting && argsOf($.props.comic, $.model.inspecting);
			if (!args || fixing($.model)) {
				return $.model;
			}
			return $.evolve({
				fix: () => ({ imageId: args.imageId, failure: null }),
				box: () => null,
				runs: (n) => n + 1,
				changeFailed: () => false,
			}).run(
				FixCharacterCrop.make(args).pipe(
					Command.match({
						onSuccess: () => CastMessage.Fixed(),
						onFailure: ({ reason, details }) => CastMessage.FixFailed({ reason, details }),
					}),
					// The fixed crop is in the comic before the card goes, so focus can move to it.
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		// After an AI request, focus goes to the result: the new full-body crop.
		Fixed: ($) => $.evolve({ fix: () => null }).run(focusOn(FullCrop)),
		FixFailed: ($, { reason, details }) =>
			$.evolve({ fix: (fix) => fix && { ...fix, failure: { reason, details } } }),
		CancelledFix: ($) =>
			$.evolve({ fix: () => null }).run(Command.interrupt(FixCharacterCrop), focusOn(FixButton)),
		ClosedFixFailure: ($) => $.evolve({ fix: () => null }).run(focusOn(FixButton)),
		PressedUndo: ($) => {
			const args = $.model.inspecting && argsOf($.props.comic, $.model.inspecting);
			if (!args || $.model.changing || fixing($.model)) {
				return $.model;
			}
			return $.evolve({ changing: () => true, changeFailed: () => false, box: () => null }).run(
				UndoCropFix.make(args).pipe(
					Command.match({
						onSuccess: () => CastMessage.Undone(),
						onFailure: () => CastMessage.ChangeFailed(),
					}),
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		// Undo removes its own button: focus goes to Fix crop, which stays (REQ-219-2).
		Undone: ($) => $.evolve({ changing: () => false }).run(focusOn(FixButton)),
		PressedNotThis: ($) => $.evolve({ confirming: () => true }),
		CancelledNotThis: ($) => $.evolve({ confirming: () => false }),
		ConfirmedNotThis: ($) => {
			const args = $.model.inspecting && argsOf($.props.comic, $.model.inspecting);
			if (!args || $.model.changing) {
				return $.evolve({ confirming: () => false });
			}
			return $.evolve({
				confirming: () => false,
				changing: () => true,
				changeFailed: () => false,
			}).run(
				RemoveCharacterMark.make(args).pipe(
					Command.match({
						onSuccess: () => CastMessage.Removed({ characterId: args.characterId }),
						onFailure: () => CastMessage.ChangeFailed(),
					}),
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		// The thumbnail the inspector opened from is gone: focus goes to the character's name.
		Removed: ($, { characterId }) =>
			$.evolve({ changing: () => false, inspecting: () => null, box: () => null }).run(
				focusOn(NameRef.at(characterId)),
			),
		MovedBox: ($, step) => {
			const shown = inspected($.props.comic, $.model.inspecting);
			const source = shown?.source;
			const start = $.model.box ?? shown?.boxes?.head;
			if (!source || !start || fixing($.model)) {
				return $.model;
			}
			return $.evolve({ box: () => moved(start, step, source.width, source.height) });
		},
		PressedSaveBox: ($) => {
			const shown = inspected($.props.comic, $.model.inspecting);
			const { box } = $.model;
			if (!shown?.boxes || box === null || $.model.changing || fixing($.model)) {
				return $.model;
			}
			return $.evolve({ changing: () => true, changeFailed: () => false }).run(
				SaveCropBox.make({
					comicId: $.props.comic.id,
					characterId: shown.character.id,
					imageId: shown.crop.id,
					boxes: { head: box, full: shown.boxes.full },
				}).pipe(
					Command.match({
						onSuccess: () => CastMessage.SavedBox(),
						onFailure: () => CastMessage.ChangeFailed(),
					}),
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		SavedBox: ($) => $.evolve({ changing: () => false, box: () => null }).run(focusOn(FullCrop)),
		ChangeFailed: ($) => $.evolve({ changing: () => false, changeFailed: () => true }),
	},
	view: (h, model) => {
		const { comic, currentId, layout } = h.props;
		const shown = inspected(comic, model.inspecting);

		return Dialog(h, {
			props: { open: shown !== null, triggerId: shown ? cropId(shown.crop.id) : null },
			onEmit: {
				RequestedOpen: ({ triggerId }) =>
					triggerId?.startsWith('crop-')
						? CastMessage.OpenedCrop({ imageId: triggerId.slice('crop-'.length) })
						: undefined,
				RequestedClose: () => CastMessage.ClosedCrop(),
				Settled: () => undefined,
			},
			view: (dialog) => {
				const thumb = (character: Character, tile: ReturnType<typeof castTiles>[number]) => {
					const label = h.span
						.class(castStyles.castTileLabel)
						.attr('aria-hidden', 'true')
						.children(
							// The right panel numbers every thumbnail, as its panel is not beside it, and
							// still says which are previews (REQ-472-3, #807).
							tile._tag === 'Preview'
								? layout === 'one'
									? m.panelPreview({ number: tile.number })
									: m.cropPreview()
								: m.panelNumber({ number: tile.number }),
						);
					return tile._tag === 'Stored'
						? dialog
								.trigger(
									h.button.class(castStyles.castTile).attrs({
										id: cropId(tile.imageId),
										type: 'button',
										'aria-label': m.castHeadIn({ name: character.name, number: tile.number }),
									}),
								)
								.children(
									StoredImage(h, {
										key: tile.head.src,
										props: {
											src: tile.head.src,
											alt: '',
											width: tile.head.width,
											height: tile.head.height,
										},
									}),
									label,
								)
						: h.a
								.class(castStyles.castTilePreview)
								.attrs({
									href: hrefOf(comic.id, { _tag: 'Panel', panelId: tile.panelId }),
									'aria-label': m.castPreviewIn({ name: character.name, number: tile.number }),
								})
								.children(
									CropPreview(h, {
										key: `${tile.src}-${character.id}`,
										props: { src: tile.src, ...tile.box },
									}),
									label,
								);
				};

				const lookOf = (character: Character) => {
					const look = lookParts(character);
					return character.look !== undefined
						? h.p.class(castStyles.look).children(character.look)
						: look.length > 0
							? h.dl
									.class(castStyles.lookParts)
									.children(
										look.map(({ key, value }) =>
											h.div
												.key(key)
												.children(h.dt.children(LOOK_LABELS[key]()), h.dd.children(value)),
										),
									)
							: null;
				};

				const tilesView = (character: Character, headingId: string) => {
					const tiles = castTiles(comic, character);
					return tiles.length === 0
						? h.p.class(textStyles.hint).children(m.noImagesYet())
						: h.ul
								.class(castStyles.castTiles)
								.attr('aria-labelledby', headingId)
								.children(
									tiles.map((tile) => h.li.key(tile.panelId).children(thumb(character, tile))),
								);
				};

				/** The chosen character in the right panel: its name, look, panels and a new episode. */
				const one = (character: Character) => {
					const headingId = `cast-${character.id}`;
					return h.div
						.key(character.id)
						.class(castStyles.castOne)
						.children(
							h.h2
								.class(textStyles.heading)
								.ref(NameRef.at(character.id))
								.attrs({ id: headingId, tabindex: '-1' })
								.children(character.name),
							h.h3.class(textStyles.subheading).children(m.characterLook()),
							lookOf(character),
							EditLookForm(h, {
								key: `look-${character.id}`,
								props: { comicId: comic.id, character },
							}),
							tilesView(character, headingId),
							h.a
								.class(kit.button)
								.attr('href', AppRoute.Composer.href({ search: { episodeOf: comic.id } }))
								.children(m.newEpisodeWithCast()),
						);
				};

				const card = (character: Character) => {
					const tiles = castTiles(comic, character);
					const headingId = `cast-${character.id}`;
					return h.li
						.key(character.id)
						.class(castStyles.castCard)
						.attrs(currentId === character.id ? { 'aria-current': 'true' } : {})
						.children(
							// Focusable in code only: focus lands here when its last thumbnail goes. An h2: the
							// Cast tab comes right after the comic's h1, in the left panel (#794).
							h.h2
								.class(castStyles.castName)
								.ref(NameRef.at(character.id))
								.attrs({ id: headingId, tabindex: '-1' })
								.children(character.name),
							h.p
								.class(textStyles.castCount)
								.children(
									tiles.length === 1
										? m.appearsInOne()
										: m.appearsInMany({ count: String(tiles.length) }),
								),
							lookOf(character),
							EditLookForm(h, {
								key: `look-${character.id}`,
								props: { comicId: comic.id, character },
							}),
							tilesView(character, headingId),
						);
				};

				const inspector = (() => {
					if (!shown) {
						return null;
					}
					const { character, crop, number, source, boxes } = shown;
					const head = model.box ?? boxes?.head;
					const fix = model.fix?.imageId === crop.id ? model.fix : null;
					const words = fix?.failure
						? failureWords(fix.failure.reason, h.reads.preferences.provider)
						: null;
					return dialog.popup(h.div.class(inspectorStyles.cropInspector)).children(
						dialog
							.title(h.h2.class(textStyles.heading))
							.children(m.characterCropTitle({ name: character.name, number })),
						h.div.class(inspectorStyles.inspectorBody).children(
							source
								? h.div.class(inspectorStyles.cropSource).children(
										StoredImage(h, {
											key: source.src,
											props: {
												src: source.src,
												alt: m.characterPanelImageAlt({ name: character.name, number }),
												width: source.width,
												height: source.height,
											},
										}),
										boxes
											? h.span.class(inspectorStyles.fullMark).attrs({
													'aria-hidden': 'true',
													style: boxStyle(boxes.full, source.width, source.height),
												})
											: null,
										head
											? dialog
													.initialFocus(
														h.button.class(inspectorStyles.headMark).attrs({
															type: 'button',
															style: boxStyle(head, source.width, source.height),
															'aria-label': m.cropBox(),
															'aria-describedby': 'crop-box-help',
														}),
													)
													.on(
														'keydown',
														({ key, shift }) => {
															const arrow = ARROWS[key];
															if (!arrow) {
																return undefined;
															}
															return shift
																? CastMessage.MovedBox({
																		dx: 0,
																		dy: 0,
																		dw: arrow.x * BOX_STEP,
																		dh: arrow.y * BOX_STEP,
																	})
																: CastMessage.MovedBox({
																		dx: arrow.x * BOX_STEP,
																		dy: arrow.y * BOX_STEP,
																		dw: 0,
																		dh: 0,
																	});
														},
														{ preventDefault: true },
													)
											: null,
									)
								: null,
							h.div.class(inspectorStyles.inspectorSide).children(
								fix
									? ActivityCard(h, {
											key: `crop-fix-${model.runs}-${fix.failure ? 'failed' : 'running'}`,
											props: {
												activity:
													fix.failure && words
														? {
																_tag: 'Failed',
																title: m.cropFixFailedTitle(),
																...words,
																details: fix.failure.details,
															}
														: {
																_tag: 'Running',
																description: m.fixingCrop({ name: character.name }),
																announcement: m.fixingCropAnnouncement(),
																note: m.stayInComic(),
																notify: false,
															},
											},
											onEmit: {
												Cancelled: () => CastMessage.CancelledFix(),
												TriedAgain: () => CastMessage.PressedFix(),
												Closed: () => CastMessage.ClosedFixFailure(),
											},
										})
									: h.div
											.class(inspectorStyles.fullCrop)
											.ref(FullCrop)
											.attr('tabindex', '-1')
											.children(
												StoredImage(h, {
													key: crop.full.src,
													props: {
														src: crop.full.src,
														alt: m.characterFullAlt({ name: character.name, number }),
														width: crop.full.width,
														height: crop.full.height,
													},
												}),
											),
								h.p.class(textStyles.hint).attr('id', 'crop-box-help').children(m.cropBoxHelp()),
								h.a
									.class(kit.button)
									.attr('href', hrefOf(comic.id, { _tag: 'Panel', panelId: crop.panelId }))
									.children(m.goToPanel({ number })),
								h.div.class(inspectorStyles.inspectorActions).children(
									h.button
										.class(kit.button)
										.ref(FixButton)
										.attrs({ type: 'button', 'aria-disabled': fixing(model) ? 'true' : 'false' })
										.on('click', CastMessage.PressedFix())
										.children(m.fixCrop()),
									crop.previous
										? h.button
												.class(kit.button)
												.attr('type', 'button')
												.on('click', CastMessage.PressedUndo())
												.children(m.undoCropFix())
										: null,
									model.box
										? h.button
												.class(kit.button)
												.attr('type', 'button')
												.on('click', CastMessage.PressedSaveBox())
												.children(m.saveCrop())
										: null,
									h.button
										.class(kit.danger)
										.attr('type', 'button')
										.on('click', CastMessage.PressedNotThis())
										.children(m.notThisCharacter()),
									dialog
										.close(h.button.class(kit.button).attr('type', 'button'))
										.children(m.close()),
								),
								model.changeFailed
									? h.p.class(textStyles.error).attr('role', 'alert').children(m.cropNotChanged())
									: null,
							),
						),
						confirmDialog(h, {
							open: model.confirming,
							title: m.notThisCharacterTitle({ name: character.name, number }),
							description: m.notThisCharacterDescription({ name: character.name }),
							confirm: m.notThisCharacter(),
							onCancel: () => CastMessage.CancelledNotThis(),
							onConfirm: CastMessage.ConfirmedNotThis(),
						}),
					);
				})();

				const chosen = comic.characters.find(({ id }) => id === currentId);
				return h.div.children(
					layout === 'one'
						? chosen && one(chosen)
						: comic.characters.length === 0
							? h.p.class(textStyles.hint).children(m.noCharacters())
							: h.ul.class(castStyles.castCards).children(comic.characters.map(card)),
					dialog
						.portal(h.div)
						?.children(
							dialog.backdrop(h.div.class(kit.backdrop)),
							dialog.viewport(h.div.class(dialogStyles.dialogViewport)).children(inspector),
						),
				);
			},
		});
	},
});

export const CastTab = CastTabNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			FixCharacterCrop.layer,
			UndoCropFix.layer,
			RemoveCharacterMark.layer,
			SaveCropBox.layer,
		),
	),
);
