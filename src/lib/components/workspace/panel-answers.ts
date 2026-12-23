// What a drawing is asked with, from the answers picked before it (#880) and the check after it
// (#881).
import type { PanelCheck } from '#lib/features/panels/contracts/panel-review.ts';
import type { PanelQuestion } from '#lib/features/panels/contracts/panel-questions.ts';

/** What a redraw is asked with after the check: each miss's fix, one a line. */
export const fixesOf = (checks: ReadonlyArray<PanelCheck>) =>
	checks.flatMap(({ ok, fix }) => (ok || fix === null ? [] : [fix])).join('\n');

/** The answer picked for each question; a pick out of range is the recommendation. */
const pickedAnswers = (questions: ReadonlyArray<PanelQuestion>, picks: ReadonlyArray<number>) =>
	questions.flatMap(({ question, answers }, index) => {
		const answer = answers[picks[index] ?? 0] ?? answers[0];
		return answer ? [{ question, answer }] : [];
	});

/** The instruction as it is sent: what the user typed, then each question with its answer. */
export const withAnswers = (
	instructions: string,
	questions: ReadonlyArray<PanelQuestion>,
	picks: ReadonlyArray<number>,
) =>
	questions.length === 0
		? instructions
		: [
				instructions.trim(),
				...pickedAnswers(questions, picks).map(
					({ question, answer }) => `${question} ${answer.text}`,
				),
			]
				.filter((line) => line !== '')
				.join('\n');

/** The scene with what the picked answers add to it; `undefined` when they change nothing. */
export const sceneWithAnswers = (
	scene: string,
	questions: ReadonlyArray<PanelQuestion>,
	picks: ReadonlyArray<number>,
) => {
	const added = pickedAnswers(questions, picks).flatMap(({ answer }) =>
		answer.scene === null || answer.scene.trim() === '' ? [] : [answer.scene.trim()],
	);
	return added.length === 0 ? undefined : [scene.trim(), ...added].join(' ').trim();
};
