// The steps around the writing: the story's questions, its outline and its check.
import { Option, Schema } from 'effect';
import { Command, Component } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { OutlineStory } from '#lib/features/comics/client/ask-story-questions.ts';
import { OutlinePanelsSchema } from '#lib/features/comics/contracts/story-outline.ts';
import { RestoreText } from '#lib/features/comics/client/restore-text.ts';
import type { CreateComicInput } from '#lib/features/comics/contracts/create-comic.ts';
import { STORY_ANSWER_MAX_LENGTH } from '#lib/features/comics/contracts/story-questions.ts';
import type { Comic } from '#lib/types/comic.ts';
import { addRow, changeRow, deleteRow, moveRow, outlineFrom, rowsOf } from '../outline';
import { ComposerDef, episodeArgs, stepOf, withState } from './model';
import { ComposerEvents, ComposerMessage, type StoryCheckItem } from './messages';
import { MakeOutlineButton, StoryAnswer } from './focus';
import { createComic, fixing, goTo } from './create-updates';
import { longFor } from './long-comic-updates';

const focusStoryAnswer = (question: number) =>
	HtmlCommand.focus(StoryAnswer.at(String(question)), () => Component.noop);

const cut = (text: string) => text.slice(0, STORY_ANSWER_MAX_LENGTH);

export const FirstOutlineLine = Html.ref('Composer.firstOutlineLine', 'input');
export const LastOutlineLine = Html.ref('Composer.lastOutlineLine', 'input');
export const AddOutlinePage = Html.ref('Composer.addOutlinePage', 'button');
const focusOutline = HtmlCommand.focus(FirstOutlineLine, () => Component.noop);

/** The outline the AI proposes for the comic this request makes (#885). */
const askOutline = (input: CreateComicInput, props: { readonly episodeOf: Comic | null }) =>
	OutlineStory.make({ input, ...episodeArgs(props) }).pipe(
		Command.map((outline) => ComposerMessage.GotOutline(outline)),
	);

export const StoryFixButton = Html.ref('Composer.storyFix', 'button');
export const OpenComicButton = Html.ref('Composer.openComic', 'button');

/** Focus for the check once an item is dealt with: the next fix, or else Open the comic. */
const focusCheck = (items: ReadonlyArray<StoryCheckItem>) => {
	const next = items.find(({ state }) => state === 'open');
	return HtmlCommand.focus(
		next ? StoryFixButton.at(String(next.id)) : OpenComicButton,
		() => Component.noop,
	);
};

/** Before the comic is written: the questions about the story (#884) and its outline (#885). */
export const storyUpdates = {
	// Nothing to ask: the comic is written at once. Else the questions take the form's place.
	GotStoryQuestions: ComposerDef.update('GotStoryQuestions', ($, { found, questions }) => {
		const { pending } = $.model;
		if (pending === null || !$.model.running) {
			return $.model;
		}
		// Nothing to ask: on to the outline (#885).
		return questions.length === 0
			? $.evolve({ outlining: true }).run(askOutline(pending, $.props))
			: $.evolve({
					running: false,
					story: { found, questions, picks: questions.map(() => 0) },
				}).run(focusStoryAnswer(0));
	}),
	PickedStoryAnswer: ComposerDef.update('PickedStoryAnswer', ($, { question, answer }) => {
		const { story } = $.model;
		if (story === null) {
			return $.model;
		}
		return $.evolve({
			story: {
				...story,
				picks: story.picks.map((pick, index) => (index === question ? answer : pick)),
			},
		}).run(
			// On to the next question, and after the last to the button that sends them (#1020).
			question + 1 < story.questions.length
				? focusStoryAnswer(question + 1)
				: HtmlCommand.focus(MakeOutlineButton, () => Component.noop),
		);
	}),
	AnsweredStory: ComposerDef.update('AnsweredStory', ($, { skipped }) => {
		const { pending, story } = $.model;
		if (pending === null || story === null || stepOf($.model) !== 'questions') {
			return $.model;
		}
		// "Skip questions" goes on with the recommendations, each question's first answer.
		const answers = story.questions.flatMap(({ question, answers: [first, ...rest] }, index) => {
			const answer = skipped ? first : ([first, ...rest][story.picks[index] ?? 0] ?? first);
			return answer === undefined ? [] : [{ question: cut(question), answer: cut(answer) }];
		});
		const answered = { ...pending, answers };
		// Back from the outline and on again: it is as the user left it (#885).
		return $.model.outline !== null
			? $.evolve({ pending: answered, onOutline: true }).run(focusOutline)
			: $.evolve({
					running: true,
					outlining: true,
					runs: (runs) => runs + 1,
					pending: answered,
				}).run(askOutline(answered, $.props));
	}),
	// No outline: the comic is written at once. Else it takes the form's place.
	GotOutline: ComposerDef.update('GotOutline', ($, { pages }) => {
		const { pending } = $.model;
		if (pending === null || !$.model.running || !$.model.outlining) {
			return $.model;
		}
		return pages.length === 0
			? $.evolve({
					pending: null,
					long: longFor(pending, $.props),
					story: null,
					outlining: false,
				}).run(createComic(pending, $.props))
			: $.evolve({
					running: false,
					outlining: false,
					outline: rowsOf(pages),
					onOutline: true,
				}).run(focusOutline);
	}),
	ChangedOutlineLine: ComposerDef.update('ChangedOutlineLine', ($, { id, text }) =>
		$.evolve({
			outline: (rows) => rows && changeRow(rows, id, { line: text }),
			outlineEmpty: false,
		}),
	),
	PickedOutlinePanels: ComposerDef.update('PickedOutlinePanels', ($, { id, value }) =>
		Option.match(Schema.decodeUnknownOption(OutlinePanelsSchema)(Number(value)), {
			onNone: () => $.model,
			onSome: (panels) => $.evolve({ outline: (rows) => rows && changeRow(rows, id, { panels }) }),
		}),
	),
	MovedOutlinePage: ComposerDef.update('MovedOutlinePage', ($, { id, by }) =>
		$.evolve({ outline: (rows) => rows && moveRow(rows, id, by) }),
	),
	// The row goes, and its button with it: focus goes to Add page.
	DeletedOutlinePage: ComposerDef.update('DeletedOutlinePage', ($, { id }) =>
		$.evolve({ outline: (rows) => rows && deleteRow(rows, id) }).run(
			HtmlCommand.focus(AddOutlinePage, () => Component.noop),
		),
	),
	AddedOutlinePage: ComposerDef.update('AddedOutlinePage', ($) =>
		$.evolve({ outline: (rows) => rows && addRow(rows) }).run(
			HtmlCommand.focus(LastOutlineLine, () => Component.noop),
		),
	),
	LeftOutline: ComposerDef.update('LeftOutline', ($) =>
		$.model.story === null
			? $.model
			: $.evolve({ onOutline: false, outlineEmpty: false }).run(focusStoryAnswer(0)),
	),
	WroteOutline: ComposerDef.update('WroteOutline', ($) => {
		const { pending, outline } = $.model;
		if (pending === null || outline === null || stepOf($.model) !== 'outline') {
			return $.model;
		}
		const pages = outlineFrom(outline);
		if (pages.length === 0) {
			return $.evolve({ outlineEmpty: true }).run(focusOutline);
		}
		const input = { ...pending, outline: pages };
		return $.evolve({
			running: true,
			long: longFor(input, $.props),
			runs: (runs) => runs + 1,
			pending: null,
			story: null,
			outline: null,
			onOutline: false,
		}).run(createComic(input, $.props));
	}),
};

/** After it is written: the story check, its fixes, and opening the comic (#886). */
export const checkUpdates = {
	// Nothing to report: the comic opens as it always did.
	GotStoryCheck: ComposerDef.update('GotStoryCheck', ($, { checks }) => {
		const { made } = $.model;
		if (made === null || !$.model.running) {
			return $.model;
		}
		const items = checks.map((check, id) => ({ id, ...check, state: 'open' as const }));
		return items.length === 0
			? $.run(goTo(made))
			: $.evolve({ running: false, check: items }).run(focusCheck(items));
	}),
	// One fix at a time, each one write: the panel gets the text of the fix's step.
	PressedStoryFix: ComposerDef.update('PressedStoryFix', ($, { id }) => {
		const { made, check } = $.model;
		const item = check?.find((each) => each.id === id);
		if (made === null || !check || item?.state !== 'open' || check.some(fixing)) {
			return $.model;
		}
		return $.evolve({ check: withState(check, id, 'fixing'), fixFailed: false }).run(
			RestoreText.make({ comicId: made, state: item.step.after }).pipe(
				Command.match({
					onSuccess: () => ComposerMessage.AppliedStoryFix({ id }),
					onFailure: () => ComposerMessage.FailedStoryFix({ id }),
				}),
			),
		);
	}),
	AppliedStoryFix: ComposerDef.update('AppliedStoryFix', ($, { id }) => {
		const check = withState($.model.check ?? [], id, 'fixed');
		return $.evolve({ check }).run(focusCheck(check));
	}),
	FailedStoryFix: ComposerDef.update('FailedStoryFix', ($, { id }) =>
		$.evolve({
			check: (check) => check && withState(check, id, 'open'),
			fixFailed: true,
		}),
	),
	// With nothing left to look at, the comic opens.
	IgnoredStory: ComposerDef.update('IgnoredStory', ($, { id }) => {
		const { made, check } = $.model;
		if (made === null || !check) {
			return $.model;
		}
		const left = check.filter((item) => item.id !== id);
		return left.length === 0 ? $.run(goTo(made)) : $.evolve({ check: left }).run(focusCheck(left));
	}),
	// The fixes made go to the App, which opens the editor with them to undo.
	OpenedComic: ComposerDef.update('OpenedComic', ($) => {
		const { made, check } = $.model;
		if (made === null) {
			return $.model;
		}
		const steps = (check ?? []).filter(({ state }) => state === 'fixed').map(({ step }) => step);
		return steps.length === 0
			? $.run(goTo(made))
			: $.emit(ComposerEvents.FixedStory({ comicId: made, steps })).run(goTo(made));
	}),
};
