import { Layer, Schema } from 'effect';
import { Component, Head, type View } from 'effect/ui';
import { HtmlSubscription } from 'effect/ui/html';
import { Dialog } from 'effect/ui/kit';
import {
	AskStoryQuestions,
	OutlineStory,
} from '#lib/features/comics/client/ask-story-questions.ts';
import { CheckStory } from '#lib/features/comics/client/check-story.ts';
import { CreateComic } from '#lib/features/comics/client/create-comic.ts';
import { KeepLongComic, WriteComicPart } from '#lib/features/comics/client/write-long-comic.ts';
import { RestoreText } from '#lib/features/comics/client/restore-text.ts';
import { CreateWrittenComic } from '#lib/features/comics/client/create-written-comic.ts';
import { GenerateStyle } from '#lib/features/comics/client/generate-style.ts';
import {
	DeleteStyle,
	ListSavedStyles,
	SaveStyle,
} from '#lib/features/comics/client/saved-style-store.ts';
import { GetSettingsStatus } from '#lib/features/settings/client/settings-api.ts';
import { m } from '#lib/paraglide/messages.js';
import { type Comic, ComicStyleSchema, modeOf } from '#lib/types/comic.ts';
import { newComicDialogId, NO_ERRORS } from './composer-input';
import { aiSetupDialog } from '../settings/ai-setup';
import { titleOf } from '../library/tiles';
import styles from './composer.module.css';
import kit from '../kit/controls.module.css';
import surface from '../kit/surfaces.module.css';
import { ComposerDef, stepOf } from './composer/model';
import { ComposerMessage } from './composer/messages';
import { formUpdates } from './composer/form-updates';
import { styleUpdates } from './composer/style-updates';
import { createUpdates } from './composer/create-updates';
import { checkUpdates, storyUpdates } from './composer/story-updates';
import { longComicUpdates } from './composer/long-comic-updates';
import { deleteStyleDialog } from './composer/style-choice';
import { episodePicker, kinds } from './composer/kinds';
import { checkStep, outlineStep, questionsStep } from './composer/story-steps';

/**
 * A new episode starts in the earlier comic's style and mode (REQ-499-2), a custom one with
 * its description (REQ-499-3). A new comic starts as Panels (REQ-416-1).
 */
const startingLook = (earlier: Comic | null) => {
	const style = Schema.decodeUnknownOption(ComicStyleSchema)(earlier?.style);
	return {
		style: style._tag === 'Some' ? style.value : ('anime' as const),
		customStyle: earlier?.style === 'custom' ? (earlier.customStyle ?? '') : '',
		imageFormat: earlier ? modeOf(earlier.imageFormat) : ('portrait' as const),
	};
};

/**
 * The composer (docs/v2/ux-proposal.md, "Creating a comic: one composer"). Full comic asks for
 * a source, a style, and More options folded away; Quick strip only for a source and a style
 * (REQ-583-1). Create comic runs the request in the AI activity card and opens the new comic.
 */
export const ComposerNoDeps = ComposerDef.make({
	init: ($) => ({
		wide: null,
		mode: $.props.mode,
		source: '',
		...startingLook($.props.episodeOf),
		savedStyle: null,
		generating: false,
		styleRuns: 0,
		generated: null,
		pictureFailed: false,
		styleFailure: null,
		savingStyle: false,
		styleStorageFailed: false,
		styleMenuFor: null,
		confirmingStyle: null,
		episodePickerOpen: false,
		refocus: null,
		deletingStyle: false,
		stripStyle: 'newspaper-strip' as const,
		title: '',
		titleMissing: false,
		settingUpAi: null,
		setupFromStyle: false,
		writing: false,
		writeFailed: false,
		panelCount: null,
		instructions: '',
		// Continue is chosen first: most next episodes follow on (REQ-499-4).
		storyKind: 'continue' as const,
		errors: NO_ERRORS,
		running: false,
		failure: null,
		pending: null,
		long: null,
		story: null,
		outlining: false,
		outline: null,
		onOutline: false,
		outlineEmpty: false,
		made: null,
		check: null,
		fixFailed: false,
		runs: 0,
	}),
	subscriptions: () => [
		HtmlSubscription.onMediaQuery('(min-width: 48em)', (wide) =>
			ComposerMessage.ChangedWide({ wide }),
		),
	],
	update: {
		...formUpdates,
		...longComicUpdates,
		...styleUpdates,
		...createUpdates,
		...storyUpdates,
		...checkUpdates,
	},
	head: ($) => [Head.title($.props.title)],
	view: (h, model) => {
		// New comic is a dialog over the library (#789): Close and Escape go back to it, and a
		// press outside asks nothing, so a slip never loses what was typed.
		const shell = <R>(
			content: (
				initial: View.Part<string, [], never>,
			) => View.Children<typeof ComposerMessage.Type, R>,
		) =>
			Dialog(h, {
				// The first focus waits for the width: a phone opens at the top, not at a field far down
				// the form, and shows no keyboard (#1006).
				props: {
					open: true,
					disablePointerDismissal: true,
					id: newComicDialogId(model.mode),
					initialFocus: model.wide !== null,
				},
				onEmit: {
					RequestedOpen: () => undefined,
					// While a comic is being made, Escape stops it here rather than leaving; the
					// card says to stay (forms.md, "Loading and errors").
					RequestedClose: () =>
						model.running || model.story !== null || model.outline !== null
							? ComposerMessage.CancelledCreate()
							: ComposerMessage.Closed(),
					Settled: () => undefined,
				},
				view: (dialog) =>
					h.div(
						dialog.portal(h.div)?.children(
							dialog.backdrop(h.div.class(surface.backdrop)) ?? null,
							dialog.popup(h.div.class(styles.dialog)).children(
								h.div
									.class(styles.top)
									.children(
										dialog.title(h.h2.class(styles.title)).children(h.props.title),
										dialog.close(h.button.class(kit.button)).children(m.close()),
									),
								...content(dialog.initialFocus),
								// Outside the form: a form in a form would send both.
								aiSetupDialog(h, {
									step: model.settingUpAi,
									onKeySaved: (modelsSaved) => ComposerMessage.SavedAiKey({ modelsSaved }),
									onClose: (step) => ComposerMessage.ClosedAiSetup({ step }),
								}),
							),
						),
					),
			});

		const { episodeOf } = h.props;
		const step = stepOf(model);
		const fromLine = (title: string) =>
			h.p
				.class(styles.from)
				.children(
					h.span.class(styles.fromLabel).children(m.charactersFrom()),
					' ',
					h.strong.children(title),
				);
		const earlier = () => {
			if (h.props.picking) {
				return model.mode === 'episode' ? episodePicker(h, model) : null;
			}
			if (episodeOf !== null) {
				return fromLine(titleOf(episodeOf));
			}
			return model.mode === 'episode' ? fromLine('') : null;
		};
		return shell((initial) => [
			// The closed dialog still draws its wrapper; this keeps it out of the grid's gaps.
			h.div.class(styles.dialogHost).children(deleteStyleDialog(h, model)),
			model.writeFailed
				? h.p.class(styles.error).attr('role', 'alert').children(m.comicNotWritten())
				: null,
			// The earlier comic, whose characters the new one keeps (REQ-499-1): chosen in a picker
			// when New episode was opened from the library (#791).
			earlier(),
			model.mode === 'episode' && episodeOf !== null
				? h.ul
						.class(styles.cast)
						.attr('aria-label', m.charactersFromTitle({ title: titleOf(episodeOf) }))
						.children(episodeOf.characters.map(({ id, name }) => h.li.key(id).children(name)))
				: null,
			step === 'outline' && model.outline !== null ? outlineStep(h, model, model.outline) : null,
			step === 'check' && model.check !== null ? checkStep(h, model, model.check) : null,
			step !== 'questions' || model.story === null ? null : questionsStep(h, model, model.story),
			kinds(h, model, initial),
		]);
	},
});

export const Composer = ComposerNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			CreateComic.layer,
			WriteComicPart.layer,
			KeepLongComic.layer,
			AskStoryQuestions.layer,
			OutlineStory.layer,
			CheckStory.layer,
			RestoreText.layer,
			CreateWrittenComic.layer,
			GenerateStyle.layer,
			SaveStyle.layer,
			DeleteStyle.layer,
			ListSavedStyles.layer,
			GetSettingsStatus.layer,
		),
	),
);
