// The style column: the built-in styles, Your styles and Custom.
import { RadioGroup } from 'effect/ui/kit';
import { m } from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';
import { CUSTOM_STYLE_MAX_LENGTH, PresetStyleSchema } from '#lib/types/comic.ts';
import { ActivityCard, type Activity } from '../../activity-card/activity-card';
import { failureWords } from '../../activity-card/failures';
import type { CustomStyleError } from '../composer-input';
import { STYLES } from '../../comic-styles/comic-styles';
import { confirmDialog } from '../../confirm-dialog/confirm-dialog';
import styles from '../composer.module.css';
import cardStyles from '../style-cards.module.css';
import { aiLabel, usesAi } from '../../ai-mark/ai-mark';
import kit from '../../kit/controls.module.css';
import { CUSTOM, ComposerDef, type ComposerModel } from './model';
import { ComposerMessage } from './messages';
import { CustomStyleField, GenerateButton, chosenCard, savedStylesOf } from './style-updates';
import { savedCard, styleCard } from './style-card';

const CUSTOM_STYLE_ERRORS: Record<CustomStyleError, () => string> = {
	tooShort: () => m.customStyleTooShort(),
	tooLong: () => m.customStyleTooLong(),
	noWords: () => m.generateStyleNeedsWords(),
};

/** A style being made, or why it couldn't be. */
const styleActivity = ComposerDef.fragment((h, model: ComposerModel, activity: Activity) => {
	return ActivityCard(h, {
		key: `style-${model.styleRuns}-${activity._tag}`,
		props: { activity, choosesModels: true },
		onEmit: {
			Cancelled: () => ComposerMessage.CancelledStyle(),
			TriedAgain: () => ComposerMessage.RequestedStyle(),
			Closed: ({ chooseModels }) =>
				chooseModels
					? ComposerMessage.NeededModels({ card: 'style' })
					: ComposerMessage.ClosedStyleFailure(),
		},
	});
});

/** A style being made, or why it wasn't. */
const styleProgress = ComposerDef.fragment((h, model: ComposerModel) => {
	if (model.generating) {
		return styleActivity(h, model, {
			_tag: 'Running',
			description: m.generatingStyle(),
			announcement: m.generatingStyleAnnouncement(),
			note: m.stayOnPage(),
			notify: false,
		});
	}
	if (model.styleFailure === null) {
		return null;
	}
	return styleActivity(h, model, {
		_tag: 'Failed',
		title: m.generationFailedStyleTitle(),
		...failureWords(model.styleFailure.reason, h.reads.preferences.provider),
		details: model.styleFailure.details,
	});
});

/** Generate style, and Save style once there is one. */
const styleActions = ComposerDef.fragment((h, model: ComposerModel) => {
	const generate = model.generated === null ? m.generateStyle() : m.generateStyleAgain();
	const saving = model.savingStyle ? 'true' : 'false';
	return h.div.class(cardStyles.styleActions).children(
		h.button
			.class(kit.button)
			.attrs({ type: 'button', ...usesAi() })
			.ref(GenerateButton)
			.on('click', ComposerMessage.RequestedStyle())
			.children(aiLabel(h, generate)),
		// Only a generated style can be saved: it has a name and a picture (REQ-604-2).
		model.generated === null
			? null
			: h.button
					.class(kit.button)
					.attr('type', 'button')
					.attr('aria-disabled', saving)
					.on('click', ComposerMessage.RequestedSaveStyle())
					.children(m.saveStyle()),
	);
});

/** The Custom card's description, and Generate style beside it (REQ-97-1, REQ-602). */
const customField = ComposerDef.fragment((h, model: ComposerModel) => {
	const { ai } = h.reads.preferences;
	const customLength = model.customStyle.length;
	const customError =
		model.errors.customStyle === null ? null : CUSTOM_STYLE_ERRORS[model.errors.customStyle]();
	const number = new Intl.NumberFormat(getLocale());
	return h.div.class(styles.field).children(
		h.label
			.class(styles.label)
			.attr('for', 'composer-custom-style')
			.children(m.describeYourStyle()),
		h.textarea
			.ref(CustomStyleField)
			.class(kit.textarea)
			.attrs({
				id: 'composer-custom-style',
				rows: '4',
				required: '',
				'aria-describedby': [
					ai ? 'composer-custom-style-hint' : null,
					'composer-custom-style-count',
					customError === null ? null : 'composer-custom-style-error',
				]
					.filter((id) => id !== null)
					.join(' '),
				'aria-invalid': customError === null ? 'false' : 'true',
			})
			.value(model.customStyle)
			.on('input', ({ value }) => ComposerMessage.ChangedCustomStyle({ text: value })),
		ai
			? h.p
					.class(styles.hint)
					.attr('id', 'composer-custom-style-hint')
					.children(m.generateStyleHint())
			: null,
		// Part of the description and no live region: it follows typing (REQ-97-1).
		h.p
			.class(customLength > CUSTOM_STYLE_MAX_LENGTH ? styles.countOver : styles.hint)
			.attr('id', 'composer-custom-style-count')
			.children(
				m.createComicStoryCount({
					count: number.format(customLength),
					max: number.format(CUSTOM_STYLE_MAX_LENGTH),
				}),
			),
		customError === null
			? null
			: h.p.class(styles.error).attr('id', 'composer-custom-style-error').children(customError),
		model.pictureFailed
			? h.p.class(cardStyles.notice).attr('role', 'status').children(m.stylePictureFailed())
			: null,
		styleProgress(h, model),
		// While it works, the card stands in for the button, so it can't be pressed again.
		model.generating || !ai ? null : styleActions(h, model),
	);
});

/** The style column: the cards, and Custom's description under them. */
export const styleChoice = ComposerDef.fragment((h, model: ComposerModel) => {
	const saved = savedStylesOf(h.queries.savedStyles);
	// A quick strip has the built-in styles only; the others add Your styles and Custom.
	const ownStyles = model.mode !== 'strip';
	const styleValues: ReadonlyArray<string> = [
		...PresetStyleSchema.literals,
		...(ownStyles ? [...saved.map(({ id }) => id), CUSTOM] : []),
	];
	const describing = ownStyles && model.style === CUSTOM && model.savedStyle === null;
	return [
		// The style: a grid of pictures, one stop for Tab, the arrows pick (REQ-306-1).
		h.section
			.class(cardStyles.styles)
			.attr('aria-labelledby', 'composer-style-title')
			.children(
				h.h3
					.class(styles.sectionTitle)
					.attr('id', 'composer-style-title')
					.children(m.comicStyles()),
				model.styleStorageFailed
					? h.p.class(styles.error).attr('role', 'alert').children(m.styleNotKept())
					: null,
				RadioGroup(h, {
					key: 'style',
					props: {
						value: chosenCard(model),
						required: true,
						items: styleValues.map((value) => ({ value })),
					},
					onEmit: { Picked: ({ value }) => ComposerMessage.PickedStyle({ value }) },
					view: (group) =>
						group
							.root(
								h.div.class(cardStyles.styleGrid).attrs({
									'aria-labelledby': 'composer-style-title',
									'aria-required': 'true',
								}),
							)
							.children(
								PresetStyleSchema.literals.map((value) =>
									styleCard(h, group, {
										value,
										name: STYLES[value].name(),
										description: STYLES[value].description(),
										picture: { bundled: `/styles/${value}.webp` },
									}),
								),
								ownStyles && saved.length > 0
									? h.h4
											.class(cardStyles.ownStyles)
											.attr('id', 'composer-own-styles')
											.children(m.yourStyles())
									: null,
								ownStyles ? saved.map((style) => savedCard(h, model, group, style)) : [],
								ownStyles
									? styleCard(h, group, {
											value: CUSTOM,
											name: m.styleCustomName(),
											description: m.styleCustomDescription(),
											picture: {
												key: `custom-${model.styleRuns}`,
												src: model.generated?.picture
													? `data:image/webp;base64,${model.generated.picture}`
													: null,
											},
										})
									: null,
							),
				}),
			),
		describing ? customField(h, model) : null,
	];
});

/** Asks before a saved style is deleted. */
export const deleteStyleDialog = ComposerDef.fragment((h, model: ComposerModel) => {
	const saved = savedStylesOf(h.queries.savedStyles);
	const confirmingStyle = saved.find(({ id }) => id === model.confirmingStyle);

	return confirmDialog(h, {
		open: confirmingStyle !== undefined,
		title: m.deleteStyleTitle({ name: confirmingStyle?.name ?? '' }),
		description: m.deleteStyleDescription(),
		confirm: m.deleteStyle(),
		onCancel: () => ComposerMessage.CancelledStyleDelete(),
		onConfirm: ComposerMessage.ConfirmedStyleDelete(),
		onSettled: ComposerMessage.SettledStyleDialog(),
	});
});
