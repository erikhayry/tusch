import type { Html } from 'effect/ui/html';
import { RadioGroup } from 'effect/ui/kit';
import styles from './settings.module.css';
import kit from '../kit/controls.module.css';

/**
 * A Settings group of a few choices that apply at once, such as the language or the theme:
 * a Kit radio group labelled by the group's heading. Picking needs no Save button, and the
 * arrow keys move and pick (REQ-419-8).
 */
export const ChoiceGroup = <M>(
	h: Html.H<M>,
	options: {
		readonly id: string;
		readonly title: string;
		readonly value: string;
		/** A choice's `hint` says what it means, shown and read out for the chosen one (#898). */
		readonly choices: ReadonlyArray<{
			readonly value: string;
			readonly label: string;
			readonly hint?: string;
		}>;
		readonly onPick: (value: string) => M;
	},
) => {
	const titleId = `settings-${options.id}-title`;
	const hintId = (value: string) => `settings-${options.id}-${value}`;
	return h.section
		.class(styles.group)
		.attr('aria-labelledby', titleId)
		.children(
			h.h3.class(styles.groupTitle).attr('id', titleId).children(options.title),
			RadioGroup(h, {
				key: options.id,
				props: { value: options.value, items: options.choices.map(({ value }) => ({ value })) },
				onEmit: { Picked: ({ value }) => options.onPick(value) },
				view: (group) =>
					group.root(h.div.class(styles.choices).attr('aria-labelledby', titleId)).children(
						options.choices.map(({ value, label, hint }) =>
							group
								.radio({
									element: h.button
										.class(kit.radio)
										.key(value)
										.attrs(hint === undefined ? {} : { 'aria-describedby': hintId(value) }),
									value,
								})
								.children(
									group.indicator({
										element: h.span.class(kit.dot),
										value,
										keepMounted: true,
									}),
									label,
								),
						),
					),
			}),
			options.choices.map(({ value, hint }) =>
				hint === undefined
					? null
					: h.p
							.class(styles.hint)
							.key(value)
							.attrs({ id: hintId(value), ...(value !== options.value && { hidden: '' }) })
							.children(hint),
			),
		);
};
