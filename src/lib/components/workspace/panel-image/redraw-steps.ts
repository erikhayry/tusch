// The Redraw box's steps after the brief: the AI reading it, its questions, and its check of the
// picture (#880, #881).
import type { View } from 'effect/ui';
import type { Html } from 'effect/ui/html';
import { Check, X } from 'lucide';
import { QuestionList } from '../../questions/question-list';
import { m } from '#lib/paraglide/messages.js';
import { icon } from '../../icon/icon';
import cardStyles from '../../activity-card/activity-card.module.css';
import textStyles from '../text.module.css';
import imageStyles from './image.module.css';
import boxStyles from '../box.module.css';
import { aiLabel, usesAi } from '../../ai-mark/ai-mark';
import kit from '../../kit/controls.module.css';
import { PanelImageMessage, type Step } from './model';
import { Answer, ReadingCancel, SendButton } from './focus';

/** What the AI will draw, which describes Draw when there is nothing to ask (#980). */
const PLAN_ID = 'panel-image-plan';

/** What the check can be answered with: a miss, a landscape and a portrait each have their own. */
const reviewActions = (
	h: Html.H<PanelImageMessage>,
	part: Extract<Step, { _tag: 'Review' }>['part'],
	missed: boolean,
	hasLandscape: boolean,
	initialFocus: View.Part<string, [], never>,
) => {
	// The safe answer has focus as the check opens: a stray Enter then costs no drawing.
	const answer = (look: string) => initialFocus(h.button.class(look).attr('type', 'button'));
	if (missed) {
		return [
			answer(kit.button).on('click', PanelImageMessage.ClosedDrawer()).children(m.keepIt()),
			h.button
				.class(kit.primary)
				.attrs({ type: 'button', ...usesAi() })
				.on('click', PanelImageMessage.PressedFix())
				.children(aiLabel(h, m.redrawWithThatFixed())),
		];
	}
	if (part === 'landscape') {
		// Its portrait is approved already: there is nothing more to decide.
		return [answer(kit.primary).on('click', PanelImageMessage.ClosedDrawer()).children(m.done())];
	}
	const approve = part === 'portrait' ? m.approvePortrait() : m.approve();
	return [
		h.button
			.class(kit.button)
			.attrs({ type: 'button', ...usesAi() })
			.on('click', PanelImageMessage.PressedRedrawInstead())
			.children(aiLabel(h, m.redraw())),
		// Approving a portrait has the landscape drawn from it, if there is none yet.
		part === 'portrait' && !hasLandscape
			? answer(kit.primary)
					.attrs(usesAi())
					.on('click', PanelImageMessage.PressedApprove())
					.children(aiLabel(h, m.approvePortrait()))
			: answer(kit.primary).on('click', PanelImageMessage.PressedApprove()).children(approve),
	];
};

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
	const against =
		part === 'landscape'
			? m.reviewLandscapeAgainst({ number })
			: m.reviewCheckedAgainst({ number });
	const afterApproval = hasLandscape ? m.landscapeNowOutOfDate() : m.landscapeAfterApproval();
	return [
		checks.length === 0 ? null : h.p.class(textStyles.hint).children(against),
		// A portrait drawn alone: what approving it starts (#882).
		// A panel that has a landscape keeps it, out of date: approving draws nothing (#883).
		part === 'portrait' && !missed ? h.p.class(textStyles.hint).children(afterApproval) : null,
		h.ul.class(imageStyles.checks).children(
			checks.map(({ text, ok }, index) =>
				h.li
					.class(imageStyles.check)
					.key(String(index))
					.children(
						h.span
							.class(ok ? imageStyles.checkOk : imageStyles.checkOff)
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
			.class(boxStyles.drawerActions)
			.key('review-actions')
			.children(reviewActions(h, part, missed, hasLandscape, initialFocus)),
	];
};

/** While the AI reads the brief (#880): what it is doing, and Cancel, which goes back to it. */
export const readingStep = (
	h: Html.H<PanelImageMessage>,
	number: number | string,
	framing: boolean,
	initialFocus: View.Part<string, [], never>,
) => [
	h.p.class(boxStyles.reading).attr('role', 'status').children(m.readingPanel({ number })),
	h.p.class(textStyles.hint).children(framing ? m.readingFramingHint() : m.readingPanelHint()),
	// Its own key: drawn in place of the brief's buttons, Cancel would become "Next" while its
	// click is still being handled, and the browser would then submit the form with it.
	h.div
		.class(boxStyles.drawerActions)
		.key('reading-actions')
		.children(
			// Focus is here also when the box opens on this step, from Draw on the Landscape tab (#1057).
			initialFocus(h.button.class(kit.button).ref(ReadingCancel).attr('type', 'button'))
				.on('click', PanelImageMessage.WentBackToBrief())
				.children(m.cancel()),
		),
];

/** What the AI will draw, above its questions; before a landscape, what is open instead. */
const planLine = (h: Html.H<PanelImageMessage>, plan: string, framing: boolean, none: boolean) => {
	// Before a landscape (#882): only the framing is open, and "Not now" draws nothing.
	if (framing) {
		return h.p.class(textStyles.hint).children(m.landscapeFramingHint());
	}
	if (plan !== '') {
		return h.p
			.class(boxStyles.plan)
			.attr('id', PLAN_ID)
			.children(h.strong.children(m.drawPlan()), ' ', plan);
	}
	return none ? h.p.class(textStyles.hint).attr('id', PLAN_ID).children(m.planUnread()) : null;
};

/** The way out that draws nothing, or with questions, the one that skips them. */
const leaving = (framing: boolean, none: boolean) => {
	if (framing) {
		return PanelImageMessage.ClosedDrawer();
	}
	return none ? PanelImageMessage.WentBackToBrief() : PanelImageMessage.SkippedQuestions();
};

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
) => {
	/** Skipping the questions draws at once; the other two ways out don't. */
	const skips = !framing && questions.length > 0;
	const stay = framing ? m.notNow() : m.changeBrief();
	const again = drawn ? m.redraw() : m.draw();
	return [
		planLine(h, plan, framing, questions.length === 0),
		...QuestionList(h, {
			id: 'panel-image-question',
			questions: questions.map(({ question, answers }) => ({
				question,
				answers: answers.map(({ text }) => text),
			})),
			picks,
			onPick: (question, answer) => PanelImageMessage.PickedAnswer({ question, answer }),
			picked: Answer,
		}),
		h.div
			.class(boxStyles.drawerActions)
			.key('questions-actions')
			.children(
				h.button
					.class(kit.button)
					.attrs({ type: 'button', ...(skips ? usesAi() : {}) })
					.on('click', leaving(framing, questions.length === 0))
					.children(skips ? aiLabel(h, m.skipQuestions()) : stay),
				h.button
					.class(kit.primary)
					.ref(SendButton)
					.attrs({
						type: 'submit',
						// Focus lands here when there is nothing to ask, past the line it approves.
						...usesAi(questions.length === 0 ? PLAN_ID : null),
					})
					.children(aiLabel(h, framing ? m.drawLandscape() : again)),
			),
	];
};
