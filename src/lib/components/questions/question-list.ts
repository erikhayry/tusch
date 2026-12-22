import type { Renderer } from 'effect/ui';
import type { Html } from 'effect/ui/html';
import { RadioGroup } from 'effect/ui/kit';
import { m } from '#lib/paraglide/messages.js';
import kit from '../kit/controls.module.css';
import styles from './questions.module.css';

/**
 * What the AI asks before it makes something (docs/canvas-editor/ai-loop/design.md): each
 * question a radio group, its first answer the recommendation, marked and picked from the
 * start. The arrow keys move and pick.
 */
export const QuestionList = <M>(
	h: Html.H<M>,
	options: {
		/** Starts each question's id, so two lists on a page never share one. */
		readonly id: string;
		readonly questions: ReadonlyArray<{
			readonly question: string;
			readonly answers: ReadonlyArray<string>;
		}>;
		/** The answer picked per question; a question with none has its first. */
		readonly picks: ReadonlyArray<number>;
		readonly onPick: (question: number, answer: number) => M;
		/** The ref focus goes to when the questions show: the first question's first answer. */
		readonly first: Renderer.Ref<HTMLButtonElement>;
	},
) =>
	options.questions.map(({ question, answers }, index) => {
		const labelId = `${options.id}-${index}`;
		return h.div
			.class(styles.question)
			.key(labelId)
			.children(
				h.p.class(styles.label).attr('id', labelId).children(question),
				RadioGroup(h, {
					key: labelId,
					props: {
						value: String(options.picks[index] ?? 0),
						items: answers.map((_, answer) => ({ value: String(answer) })),
					},
					onEmit: { Picked: ({ value }) => options.onPick(index, Number(value)) },
					view: (group) =>
						group.root(h.div.class(styles.answers).attr('aria-labelledby', labelId)).children(
							answers.map((text, answer) => {
								// A button in a form submits it unless it says otherwise.
								const radio = h.button.class(kit.radio).attr('type', 'button').key(String(answer));
								return group
									.radio({
										element: index === 0 && answer === 0 ? radio.ref(options.first) : radio,
										value: String(answer),
									})
									.children(
										group.indicator({
											element: h.span.class(kit.dot),
											value: String(answer),
											keepMounted: true,
										}),
										text,
										answer === 0
											? h.span.class(styles.recommended).children(m.recommended())
											: null,
									);
							}),
						),
				}),
			);
	});
