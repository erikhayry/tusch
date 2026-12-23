// The Redraw box's steps after the brief: the AI reading it, its questions, and its check of the
// picture (#880, #881).
import type { View } from 'effect/ui';
import type { Html } from 'effect/ui/html';
import { Check, X } from 'lucide';
import { QuestionList } from '../../questions/question-list';
import { m } from '#lib/paraglide/messages.js';
import { icon } from '../../icon/icon';
import cardStyles from '../../activity-card/activity-card.module.css';
import styles from '../workspace.module.css';
import kit from '../../kit/controls.module.css';
import { PanelImageMessage, type Step } from './model';
import { FirstAnswer, ReadingCancel, SendButton } from './focus';

/** What the AI will draw, which describes Draw when there is nothing to ask (#980). */
const PLAN_ID = 'panel-image-plan';

/**
 * The AI's check of a new image (#881): what matches and what doesn't. With a miss it offers a
 * redraw asked with the fixes, or keeping the image; with none, Approve or a redraw of the
 * user's own. It never blocks: closing it keeps the image.
 */
export const reviewStep = (
	h: Html.H<PanelImageMessage>,
	{ checks, part }: Extract<Step, { _tag: 'Review' }>,
	number: number | string,
	initialFocus: View.Part<string, [], never>,
	hasLandscape: boolean,
) => {
	const missed = checks.some(({ ok }) => !ok);
	// The safe answer has focus as the check opens: a stray Enter then costs no drawing.
	const answer = (look: string) => initialFocus(h.button.class(look).attr('type', 'button'));
	return [
		checks.length === 0
			? null
			: h.p
					.class(styles.hint)
					.children(
						part === 'landscape'
							? m.reviewLandscapeAgainst({ number })
							: m.reviewCheckedAgainst({ number }),
					),
		// A portrait drawn alone: what approving it starts (#882).
		// A panel that has a landscape keeps it, out of date: approving draws nothing (#883).
		part === 'portrait' && !missed
			? h.p
					.class(styles.hint)
					.children(hasLandscape ? m.landscapeNowOutOfDate() : m.landscapeAfterApproval())
			: null,
		h.ul.class(styles.checks).children(
			checks.map(({ text, ok }, index) =>
				h.li
					.class(styles.check)
					.key(String(index))
					.children(
						h.span
							.class(ok ? styles.checkOk : styles.checkOff)
							.attr('aria-hidden', 'true')
							.children(icon(h, ok ? Check : X)),
						h.span.children(
							h.span
								.class(cardStyles.visuallyHidden)
								.children(ok ? m.reviewMatches() : m.reviewOff(), ' '),
							text,
						),
					),
			),
		),
		// Its own key, as the other steps' buttons have: see readingStep.
		h.div
			.class(styles.drawerActions)
			.key('review-actions')
			.children(
				missed
					? [
							answer(kit.button).on('click', PanelImageMessage.ClosedDrawer()).children(m.keepIt()),
							h.button
								.class(kit.primary)
								.attr('type', 'button')
								.on('click', PanelImageMessage.PressedFix())
								.children(m.redrawWithThatFixed()),
						]
					: part === 'landscape'
						? // Its portrait is approved already: there is nothing more to decide.
							[answer(kit.primary).on('click', PanelImageMessage.ClosedDrawer()).children(m.done())]
						: [
								h.button
									.class(kit.button)
									.attr('type', 'button')
									.on('click', PanelImageMessage.PressedRedrawInstead())
									.children(m.redraw()),
								answer(kit.primary)
									.on('click', PanelImageMessage.PressedApprove())
									.children(part === 'portrait' ? m.approvePortrait() : m.approve()),
							],
			),
	];
};

/** While the AI reads the brief (#880): what it is doing, and Cancel, which goes back to it. */
export const readingStep = (
	h: Html.H<PanelImageMessage>,
	number: number | string,
	framing: boolean,
) => [
	h.p.class(styles.reading).attr('role', 'status').children(m.readingPanel({ number })),
	h.p.class(styles.hint).children(framing ? m.readingFramingHint() : m.readingPanelHint()),
	// Its own key: drawn in place of the brief's buttons, Cancel would become "Next" while its
	// click is still being handled, and the browser would then submit the form with it.
	h.div
		.class(styles.drawerActions)
		.key('reading-actions')
		.children(
			h.button
				.class(kit.button)
				.ref(ReadingCancel)
				.attr('type', 'button')
				.on('click', PanelImageMessage.WentBackToBrief())
				.children(m.cancel()),
		),
];

/**
 * The AI's questions before it draws (#880): what it will draw in one line, then each question
 * as a radio group with its recommendation first and picked. Draw sends the picks, and Skip
 * questions the recommendations. With nothing to ask, the line is there to approve: Draw, or
 * back to the brief (#980). No line means the brief couldn't be read, and the box says so.
 */
export const questionsStep = (
	h: Html.H<PanelImageMessage>,
	{ plan, questions, picks, framing }: Extract<Step, { _tag: 'Questions' }>,
	drawn: boolean,
) => [
	// Before a landscape (#882): only the framing is open, and "Not now" draws nothing.
	framing
		? h.p.class(styles.hint).children(m.landscapeFramingHint())
		: plan === ''
			? questions.length === 0
				? h.p.class(styles.hint).attr('id', PLAN_ID).children(m.planUnread())
				: null
			: h.p
					.class(styles.plan)
					.attr('id', PLAN_ID)
					.children(h.strong.children(m.drawPlan()), ' ', plan),
	...QuestionList(h, {
		id: 'panel-image-question',
		questions: questions.map(({ question, answers }) => ({
			question,
			answers: answers.map(({ text }) => text),
		})),
		picks,
		onPick: (question, answer) => PanelImageMessage.PickedAnswer({ question, answer }),
		first: FirstAnswer,
	}),
	h.div
		.class(styles.drawerActions)
		.key('questions-actions')
		.children(
			h.button
				.class(kit.button)
				.attr('type', 'button')
				.on(
					'click',
					framing
						? PanelImageMessage.ClosedDrawer()
						: questions.length === 0
							? PanelImageMessage.WentBackToBrief()
							: PanelImageMessage.SkippedQuestions(),
				)
				.children(
					framing ? m.notNow() : questions.length === 0 ? m.changeBrief() : m.skipQuestions(),
				),
			h.button
				.class(kit.primary)
				.ref(SendButton)
				.attrs({
					type: 'submit',
					// Focus lands here when there is nothing to ask, past the line it approves.
					...(questions.length === 0 && { 'aria-describedby': PLAN_ID }),
				})
				.children(framing ? m.drawLandscape() : drawn ? m.redraw() : m.draw()),
		),
];
