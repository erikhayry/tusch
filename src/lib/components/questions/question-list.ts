import type { Renderer } from 'effect/ui';
import type { Html } from 'effect/ui/html';
import { ToggleGroup } from 'effect/ui/kit';
import { Check } from 'lucide';
import { m } from '#lib/paraglide/messages.js';
import { icon } from '../icon/icon';
import kit from '../kit/controls.module.css';
import styles from './questions.module.css';

/**
 * What the AI asks before it makes something (docs/canvas-editor/ai-loop/design.md): each
 * question has a button per answer, its first the recommendation, marked and picked from the
 * start (#1020). Pressing one picks it, and the owner moves focus on to the next question. Each
 * question is one Tab stop, and the arrow keys move between its answers without picking.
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
		/** Each question's picked answer has this ref at its number: where focus comes to it. */
		readonly picked: Renderer.Ref<HTMLButtonElement>;
	},
) =>
	options.questions.map(({ question, answers }, index) => {
		const labelId = `${options.id}-${index}`;
		const pick = options.picks[index] ?? 0;
		return h.div
			.class(styles.question)
			.key(labelId)
			.children(
				h.p.class(styles.label).attr('id', labelId).children(question),
				ToggleGroup(h, {
					key: labelId,
					props: {
						value: [String(pick)],
						items: answers.map((_, answer) => ({ value: String(answer) })),
						orientation: 'vertical',
					},
					// Pressing the picked answer asks for none: it stays picked, and counts as an answer.
					onEmit: ({ value: [value] }) =>
						options.onPick(index, value === undefined ? pick : Number(value)),
					view: (group) =>
						group.root(h.div.class(styles.answers).attr('aria-labelledby', labelId)).children(
							answers.map((text, answer) => {
								// A button in a form submits it unless it says otherwise.
								const button = h.button
									.class(kit.button, styles.answer)
									.attr('type', 'button')
									.key(String(answer));
								return group
									.item({
										element:
											answer === pick ? button.ref(options.picked.at(String(index))) : button,
										value: String(answer),
									})
									.children(
										// Always there, so a picked answer keeps its width; only the picked one's shows.
										h.span.class(styles.check).children(icon(h, Check)),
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
