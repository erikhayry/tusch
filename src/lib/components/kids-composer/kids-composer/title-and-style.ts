// The title of a kids comic and its style.
import { Html } from 'effect/ui/html';
import { RadioGroup } from 'effect/ui/kit';
import { KidsStyleSchema } from '#lib/features/comics/contracts/kids-comic.ts';
import { m } from '#lib/paraglide/messages.js';
import { STYLES } from '../../comic-styles/comic-styles';
import styles from '../kids-composer.module.css';
import kit from '../../kit/controls.module.css';
import { KidsComposerDef, KidsComposerMessage, type KidsComposerModel, kidsErrors } from './model';

export const TitleField = Html.ref('KidsComposer.title', 'input');

/** The title, asked for once Start writing is pressed without one. */
export const titleField = KidsComposerDef.fragment((h, model: KidsComposerModel) => {
	const titleInvalid = model.checked && kidsErrors(model).title;
	return h.div.class(styles.field).children(
		h.label.class(styles.question).attr('for', 'kids-title').children(m.kidsTitleLabel()),
		h.input
			.class(kit.field)
			.ref(TitleField)
			.attrs({
				id: 'kids-title',
				type: 'text',
				...(titleInvalid ? { 'aria-invalid': 'true', 'aria-describedby': 'kids-title-error' } : {}),
			})
			.value(model.title)
			.on('input', ({ value }) => KidsComposerMessage.ChangedTitle({ text: value })),
		titleInvalid
			? h.p.class(styles.error).attr('id', 'kids-title-error').children(m.kidsTitleMissing())
			: null,
	);
});

/** The styles: large pictures, one stop for Tab, the arrows pick (REQ-306-1). */
export const styleField = KidsComposerDef.fragment((h, model: KidsComposerModel) => {
	return h.section
		.class(styles.field)
		.attr('aria-labelledby', 'kids-style-title')
		.children(
			h.h3.class(styles.question).attr('id', 'kids-style-title').children(m.kidsPickStyle()),
			RadioGroup(h, {
				key: 'kids-style',
				props: {
					value: model.style,
					required: true,
					items: KidsStyleSchema.literals.map((value) => ({ value })),
				},
				onEmit: { Picked: ({ value }) => KidsComposerMessage.PickedStyle({ value }) },
				view: (group) =>
					group
						.root(h.div.class(styles.styleGrid).attr('aria-labelledby', 'kids-style-title'))
						.children(
							KidsStyleSchema.literals.map((value) =>
								group
									.radio({
										element: h.button
											.class(styles.styleCard)
											.key(value)
											.attr('aria-labelledby', `kids-style-${value}`),
										value,
									})
									.children(
										h.img.class(styles.stylePicture).attrs({
											src: `/styles/${value}.webp`,
											alt: '',
											width: '400',
											height: '300',
										}),
										h.span.class(styles.styleName).children(
											group.indicator({
												element: h.span.class(styles.indicator),
												value,
												keepMounted: true,
											}),
											h.span.attr('id', `kids-style-${value}`).children(STYLES[value].name()),
										),
									),
							),
						),
			}),
		);
});
