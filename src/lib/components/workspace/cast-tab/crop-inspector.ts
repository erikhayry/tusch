// The crop inspector: the panel's picture with the crop marked, beside the full-body crop.
import type { Dialog } from 'effect/ui/kit';
import { m } from '#lib/paraglide/messages.js';
import { ActivityCard } from '../../activity-card/activity-card';
import { failureWords } from '../../activity-card/failures';
import { confirmDialog } from '../../confirm-dialog/confirm-dialog';
import { StoredImage } from '../../stored-image/stored-image';
import { hrefOf } from '../selection';
import textStyles from '../text.module.css';
import inspectorStyles from '../crop-inspector.module.css';
import type { PartsOf } from '../../kit/parts';
import { aiLabel, usesAi } from '../../ai-mark/ai-mark';
import kit from '../../kit/controls.module.css';
import { type Box, CastMessage, type CastModel, CastTabDef } from './model';
import { BOX_STEP, FixButton, FullCrop, fixing, type inspected } from './cast-updates';

/** A box as a share of the picture, so the mark scales with the image shown. */
const boxStyle = (box: Box, width: number, height: number) =>
	[
		`inset-inline-start: ${(box.x / width) * 100}%`,
		`inset-block-start: ${(box.y / height) * 100}%`,
		`inline-size: ${(box.width / width) * 100}%`,
		`block-size: ${(box.height / height) * 100}%`,
	].join('; ');

const ARROWS: Record<string, { x: number; y: number }> = {
	ArrowLeft: { x: -1, y: 0 },
	ArrowRight: { x: 1, y: 0 },
	ArrowUp: { x: 0, y: -1 },
	ArrowDown: { x: 0, y: 1 },
};

type Inspected = NonNullable<ReturnType<typeof inspected>>;

/** The panel's picture with the crop marked on it; the head's box moves with the arrow keys. */
const cropPicture = CastTabDef.fragment(
	(h, model: CastModel, dialog: PartsOf<typeof Dialog>, shown: Inspected) => {
		const { character, number, source, boxes } = shown;
		const head = model.box ?? boxes?.head;
		return source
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
			: null;
	},
);

/** The full-body crop, or its fix going on, and what can be done to the crop. */
const cropSide = CastTabDef.fragment(
	(h, model: CastModel, dialog: PartsOf<typeof Dialog>, shown: Inspected) => {
		const { comic } = h.props;
		const { character, crop, number } = shown;
		const fix = model.fix?.imageId === crop.id ? model.fix : null;
		const words = fix?.failure
			? failureWords(fix.failure.reason, h.reads.preferences.provider)
			: null;
		return h.div.class(inspectorStyles.inspectorSide).children(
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
				h.reads.preferences.ai
					? h.button
							.class(kit.button)
							.ref(FixButton)
							.attrs({
								type: 'button',
								'aria-disabled': fixing(model) ? 'true' : 'false',
								...usesAi(),
							})
							.on('click', CastMessage.PressedFix())
							.children(aiLabel(h, m.fixCrop()))
					: null,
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
				dialog.close(h.button.class(kit.button).attr('type', 'button')).children(m.close()),
			),
			model.changeFailed
				? h.p.class(textStyles.error).attr('role', 'alert').children(m.cropNotChanged())
				: null,
		);
	},
);

/** The crop inspector, in a dialog. */
export const inspector = CastTabDef.fragment(
	(h, model: CastModel, dialog: PartsOf<typeof Dialog>, shown: Inspected | null) => {
		if (!shown) {
			return null;
		}
		const { character, number } = shown;
		return dialog.popup(h.div.class(inspectorStyles.cropInspector)).children(
			dialog
				.title(h.h2.class(textStyles.heading))
				.children(m.characterCropTitle({ name: character.name, number })),
			h.div
				.class(inspectorStyles.inspectorBody)
				.children(cropPicture(h, model, dialog, shown), cropSide(h, model, dialog, shown)),
			confirmDialog(h, {
				open: model.confirming,
				title: m.notThisCharacterTitle({ name: character.name, number }),
				description: m.notThisCharacterDescription({ name: character.name }),
				confirm: m.notThisCharacter(),
				onCancel: () => CastMessage.CancelledNotThis(),
				onConfirm: CastMessage.ConfirmedNotThis(),
			}),
		);
	},
);
