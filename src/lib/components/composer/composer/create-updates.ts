// Create comic: the request, how it ends, and stopping it.
import { Schema } from 'effect';
import { Command, Component } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import {
	AskStoryQuestions,
	OutlineStory,
} from '#lib/features/comics/client/ask-story-questions.ts';
import { CheckStory } from '#lib/features/comics/client/check-story.ts';
import { CreateComic } from '#lib/features/comics/client/create-comic.ts';
import type { CreateComicInput } from '#lib/features/comics/contracts/create-comic.ts';
import { CreateWrittenComic } from '#lib/features/comics/client/create-written-comic.ts';
import type { SavedStyle } from '#lib/features/comics/contracts/saved-style.ts';
import { WrittenComicInputSchema } from '#lib/features/comics/contracts/written-comic.ts';
import { CustomStyleSchema } from '#lib/features/comics/contracts/create-comic.ts';
import type { Comic } from '#lib/types/comic.ts';
import { customStyleError, NO_ERRORS, toRequest } from '../composer-input';
import { CUSTOM, ComposerDef, type ComposerModel, byHand, episodeArgs } from './model';
import { Navigation } from './form-updates';
import { ComposerMessage, type StoryCheckItem } from './messages';
import { CustomStyleField, savedStylesOf } from './style-updates';
import { FIELD_REFS, TitleField, focusSubmit } from './focus';

/**
 * The style a request is made in: a saved style is sent as Custom with its description, so
 * deleting it later changes no comic (REQ-604-3, REQ-604-4).
 */
const lookOf = (model: ComposerModel, saved: ReadonlyArray<SavedStyle>) => {
	const chosen = saved.find(({ id }) => id === model.savedStyle);
	return chosen
		? { style: 'custom' as const, customStyle: chosen.description }
		: { style: model.style, customStyle: model.customStyle };
};

/** Opens the comic that was made. */
export const goTo = (comicId: string) =>
	Navigation.Comic.push({ params: { comicId } }).pipe(Command.asNoop);

export const fixing = ({ state }: StoryCheckItem) => state === 'fixing';

/** The request that writes and draws the comic, and what its end tells the composer. */
export const createComic = (input: CreateComicInput, props: { readonly episodeOf: Comic | null }) =>
	CreateComic.make({ input, ...episodeArgs(props) }).pipe(
		Command.match({
			// A quick strip stays one step.
			onSuccess: (comicId) =>
				ComposerMessage.SucceededCreate({ comicId, check: input.layout !== 'strip' }),
			onFailure: ({ reason, details }) => ComposerMessage.FailedCreate({ reason, details }),
		}),
		// The library has the comic before its address opens, so it is found.
		Command.afterRefetch('10 seconds'),
	);

/**
 * Whether the AI is asked about the story first (#884): a comic from a link, never a quick
 * strip, which stays one step. A typed story is the user's own reading already.
 */
const asksAboutStory = (input: CreateComicInput) =>
	input.url !== undefined && input.layout !== 'strip';

/** Create comic: the request, how it ends, and stopping it. */
export const createUpdates = {
	FailedWrite: ComposerDef.update('FailedWrite', ($) =>
		$.evolve({ writing: false, writeFailed: true }),
	),
	Submitted: ComposerDef.update('Submitted', ($) => {
		// One request at a time: a repeat while one runs starts nothing (REQ-032).
		// A new episode with no comic chosen sends nothing; its footer says why (#791).
		if (
			$.model.running ||
			$.model.writing ||
			($.model.mode === 'episode' && $.props.episodeOf === null)
		) {
			return $.model;
		}
		const look = lookOf($.model, savedStylesOf($.queries.savedStyles));
		// A written comic needs no AI and no key: it is made here, empty (REQ-494-2).
		if (byHand($.model.mode, $.reads.preferences.ai)) {
			const described =
				look.style !== CUSTOM ||
				Schema.decodeUnknownOption(CustomStyleSchema)(look.customStyle)._tag === 'Some';
			const input = Schema.decodeUnknownOption(WrittenComicInputSchema)({
				title: $.model.title,
				style: look.style,
				...(look.style === CUSTOM && described && { customStyle: look.customStyle }),
				imageFormat: $.model.imageFormat,
			});
			const titleMissing = $.model.title.trim() === '' || described;
			return input._tag === 'None'
				? $.evolve({
						titleMissing,
						writeFailed: false,
						errors: {
							...$.model.errors,
							customStyle: described ? null : customStyleError(look.customStyle),
						},
					}).run(
						titleMissing
							? HtmlCommand.focus(TitleField, () => Component.noop)
							: HtmlCommand.focus(CustomStyleField, () => Component.noop),
					)
				: $.evolve({ writing: true, writeFailed: false }).run(
						CreateWrittenComic.make({ input: input.value, ...episodeArgs($.props) }).pipe(
							Command.match({
								// The user wrote every word: there is no story of the AI's to check.
								onSuccess: (comicId) => ComposerMessage.SucceededCreate({ comicId, check: false }),
								onFailure: () => ComposerMessage.FailedWrite(),
							}),
							// The library has the comic before its address opens, so it is found.
							Command.afterRefetch('10 seconds'),
						),
					);
		}
		const request = toRequest({ ...$.model, ...look });
		if (request._tag === 'Invalid') {
			// Invalid input is marked next to its field, and nothing is sent (REQ-007).
			// Focus goes to the first field that says why, so pressing the dimmed button is heard (#789).
			const invalid =
				request.errors.source !== null
					? FIELD_REFS.source
					: request.errors.instructions
						? FIELD_REFS.instructions
						: null;
			const marked = $.evolve({ errors: request.errors, failure: null });
			return invalid === null
				? marked
				: marked.run(HtmlCommand.focus(invalid, () => Component.noop));
		}
		const asks = asksAboutStory(request.input);
		return $.evolve({
			errors: NO_ERRORS,
			running: true,
			failure: null,
			runs: (runs) => runs + 1,
			pending: asks ? request.input : null,
		}).run(
			asks
				? AskStoryQuestions.make({ input: request.input, ...episodeArgs($.props) }).pipe(
						Command.map((asked) => ComposerMessage.GotStoryQuestions(asked)),
					)
				: createComic(request.input, $.props),
		);
	}),
	// The card goes, so focus goes back to the button that started it (forms.md). The
	// questions go the same way: Back and Escape leave them for the form (#884).
	// The comic is written: stopping its check opens it.
	CancelledCreate: ComposerDef.update('CancelledCreate', ($) =>
		$.model.made !== null
			? $.run(Command.interrupt(CheckStory), goTo($.model.made))
			: $.evolve({
					running: false,
					pending: null,
					story: null,
					outlining: false,
					outline: null,
					onOutline: false,
					outlineEmpty: false,
				}).run(
					Command.interrupt(CreateComic),
					Command.interrupt(AskStoryQuestions),
					Command.interrupt(OutlineStory),
					focusSubmit,
				),
	),
	ClosedFailure: ComposerDef.update('ClosedFailure', ($) =>
		$.evolve({ failure: null }).run(focusSubmit),
	),
	// The card stays until the workspace opens in its place, or the story check does (#886).
	SucceededCreate: ComposerDef.update('SucceededCreate', ($, { comicId, check }) =>
		check
			? $.evolve({ made: comicId, runs: (runs) => runs + 1 }).run(
					CheckStory.make({ comicId }).pipe(
						Command.map(({ checks }) => ComposerMessage.GotStoryCheck({ checks })),
					),
				)
			: $.run(goTo(comicId)),
	),
	FailedCreate: ComposerDef.update('FailedCreate', ($, { reason, details }) =>
		$.evolve({ running: false, failure: { reason, details } }),
	),
};
