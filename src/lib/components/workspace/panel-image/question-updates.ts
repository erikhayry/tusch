import { Command } from 'effect/ui';
import { AskPanelQuestions } from '#lib/features/panels/client/ask-panel-questions.ts';
import { withAnswers } from '../panel-answers';
import { BRIEF, PanelImageDef, PanelImageEvents, PanelImageMessage } from './model';
import {
	asksFirst,
	boxRequest,
	landscapeRequest,
	portraitFirst,
	requestImage,
	running,
	startDrawing,
	startVariant,
	stopReading,
	tabAfter,
	tabMoved,
} from './drawing';
import {
	BoxClosing,
	REDRAW_ID,
	focusAnswer,
	focusGenerate,
	focusReadingCancel,
	focusSend,
} from './focus';

/** Sending what the box asks, by way of the AI's questions when it has any (#880). */
export const questionUpdates = {
	// One request per comic at a time: a repeat while one runs starts nothing (REQ-032).
	Submitted: PanelImageDef.update('Submitted', ($) => {
		const { drawer } = $.model;
		if (running($.model.request) || drawer === null) {
			return $.model;
		}
		// A photo still being scaled isn't sent half-ready.
		if (drawer.photoState === 'preparing') {
			return $.model;
		}
		const { step } = drawer;
		// The AI is reading the brief: a repeat starts nothing (REQ-032). The check has buttons
		// of its own, and nothing to submit.
		if (step._tag === 'Reading' || step._tag === 'Review') {
			return $.model;
		}
		// Next: the AI reads the brief first, and asks only about what is unclear (#880).
		if (step._tag === 'Brief' && asksFirst($.queries.loop, $.props.comic, drawer.panelId)) {
			return $.evolve({
				drawer: () => ({ ...drawer, step: { _tag: 'Reading' as const, framing: false } }),
			}).run(
				AskPanelQuestions.make({
					comicId: $.props.comic.id,
					panelId: drawer.panelId,
					instructions: drawer.instructions,
					useCurrentImage: drawer.useCurrentImage,
					references: drawer.references.map(({ characterId }) => characterId),
				}).pipe(Command.map((asked) => PanelImageMessage.GotQuestions(asked))),
				focusReadingCancel,
			);
		}
		// Draw landscape, with the framing picked: from the approved portrait (#882).
		if (step._tag === 'Questions' && step.framing) {
			const landscape = landscapeRequest(
				drawer.panelId,
				drawer.instructions,
				withAnswers('', step.questions, step.picks),
			);
			return $.evolve(startVariant(landscape))
				.run(requestImage($.props.comic.id, landscape))
				.emit(
					PanelImageEvents.Drawing({ panelId: landscape.panelId }),
					...tabMoved($.model.tab, tabAfter($.model.tab, landscape)),
				);
		}
		const request = portraitFirst(
			$.queries.loop,
			$.props.comic,
			boxRequest($.props.comic, drawer, step._tag === 'Questions' ? step.picks : []),
		);
		return $.evolve(startDrawing(request))
			.run(requestImage($.props.comic.id, request))
			.emit(
				PanelImageEvents.Drawing({ panelId: request.panelId }),
				...tabMoved($.model.tab, tabAfter($.model.tab, request)),
			);
	}),
	// The box says what the AI will draw and waits for Draw, with or without questions: a
	// drawing costs time and money, so none starts that the user hasn't approved (#980).
	GotQuestions: PanelImageDef.update('GotQuestions', ($, { plan, questions }) => {
		const { drawer } = $.model;
		if (drawer?.step._tag !== 'Reading' || running($.model.request)) {
			return $.model;
		}
		const { framing } = drawer.step;
		// The portrait was just approved, and its landscape follows from it (#882).
		if (framing && questions.length === 0) {
			const request = landscapeRequest(drawer.panelId, drawer.instructions);
			// The request waits for the box to close: see BoxClosed.
			return $.evolve(startVariant(request))
				.run(BoxClosing.make({}))
				.emit(
					PanelImageEvents.Drawing({ panelId: request.panelId }),
					...tabMoved($.model.tab, tabAfter($.model.tab, request)),
				);
		}
		return $.evolve({
			drawer: () => ({
				...drawer,
				step: {
					_tag: 'Questions' as const,
					plan,
					questions,
					picks: questions.map(() => 0),
					framing,
				},
			}),
		}).run(questions.length === 0 ? focusSend : focusAnswer(0));
	}),
	// On to the next question, and after the last to Draw (#1020). Any answer can still be changed.
	PickedAnswer: PanelImageDef.update('PickedAnswer', ($, { question, answer }) => {
		const { drawer } = $.model;
		if (drawer?.step._tag !== 'Questions') {
			return $.model;
		}
		const { step } = drawer;
		const picks = step.picks.map((pick, index) => (index === question ? answer : pick));
		return $.evolve({ drawer: () => ({ ...drawer, step: { ...step, picks } }) }).run(
			question + 1 < step.questions.length ? focusAnswer(question + 1) : focusSend,
		);
	}),
	// Skip questions draws with the recommendations, whatever was picked.
	SkippedQuestions: PanelImageDef.update('SkippedQuestions', ($) => {
		const { drawer } = $.model;
		if (drawer?.step._tag !== 'Questions' || drawer.step.framing || running($.model.request)) {
			return $.model;
		}
		const request = portraitFirst(
			$.queries.loop,
			$.props.comic,
			boxRequest($.props.comic, drawer, []),
		);
		return $.evolve(startDrawing(request))
			.run(requestImage($.props.comic.id, request))
			.emit(
				PanelImageEvents.Drawing({ panelId: request.panelId }),
				...tabMoved($.model.tab, tabAfter($.model.tab, request)),
			);
	}),
	// Back to the brief as it was, with focus on the button that sent it. Before a landscape
	// there is no brief to go back to: the box closes, and the portrait stays approved (#882).
	WentBackToBrief: PanelImageDef.update('WentBackToBrief', ($) => {
		const { drawer } = $.model;
		if (drawer?.step._tag === 'Reading' && drawer.step.framing) {
			const closed = $.evolve({ drawer: () => null }).run(...stopReading(drawer));
			return drawer.opener === REDRAW_ID ? closed.run(focusGenerate) : closed;
		}
		return $.evolve({ drawer: (open) => open && { ...open, step: BRIEF } }).run(
			...stopReading(drawer),
			focusSend,
		);
	}),
};
