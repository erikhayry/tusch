// The form: its kind, its fields and the comic it continues.
import { Schema } from 'effect';
import { Command, Component, Router } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { StoryKindSchema } from '#lib/features/comics/contracts/create-comic.ts';
import { AppRoute } from '#lib/routes.ts';
import { ComicModeSchema } from '#lib/types/comic.ts';
import { ComposerDef, clearError } from './model';
import { FIELD_REFS, focusSubmit } from './focus';
import { GenerateButton } from './style-updates';

export const Navigation = Router.navigable(AppRoute);

/** The form: its kind, its fields and the comic it continues. */
export const formUpdates = {
	ChangedWide: ComposerDef.update('ChangedWide', ($, { wide }) => $.evolve({ wide })),
	// The address follows the kind, so a reload opens New comic on it again (#789). A new
	// episode's address names its comic, and keeps it.
	PickedMode: ComposerDef.update('PickedMode', ($, { mode }) => {
		const { episodeOf, picking } = $.props;
		// Opened from a comic, the address names that comic and keeps it.
		if (episodeOf !== null && !picking) {
			return $.evolve({ mode });
		}
		const named = mode === 'episode' && episodeOf !== null ? { episodeOf: episodeOf.id } : {};
		const search = mode === 'full' ? {} : { mode, ...named };
		return $.evolve({ mode }).run(Navigation.Composer.replace({ search }).pipe(Command.asNoop));
	}),
	Closed: ComposerDef.update('Closed', ($) =>
		$.run(Router.replace(AppRoute, $.props.returnTo).pipe(Command.asNoop)),
	),
	OpenedAiSetup: ComposerDef.update('OpenedAiSetup', ($, { step }) =>
		$.evolve({ settingUpAi: () => step, setupFromStyle: false }),
	),
	SavedAiKey: ComposerDef.update('SavedAiKey', ($, { modelsSaved }) =>
		modelsSaved
			? $.evolve({ settingUpAi: () => null }).run(focusSubmit)
			: $.evolve({ settingUpAi: () => 'models' as const }),
	),
	NeededModels: ComposerDef.update('NeededModels', ($, { card }) =>
		$.evolve({
			...(card === 'create' ? { failure: () => null } : { styleFailure: () => null }),
			settingUpAi: () => 'models' as const,
			setupFromStyle: card === 'style',
		}),
	),
	ClosedAiSetup: ComposerDef.update('ClosedAiSetup', ($, { step }) =>
		$.model.settingUpAi === step
			? $.evolve({ settingUpAi: () => null }).run(
					$.model.setupFromStyle
						? HtmlCommand.focus(GenerateButton, () => Component.noop)
						: focusSubmit,
				)
			: $.model,
	),
	OpenedEpisodePicker: ComposerDef.update('OpenedEpisodePicker', ($) =>
		$.evolve({ episodePickerOpen: true }),
	),
	ClosedEpisodePicker: ComposerDef.update('ClosedEpisodePicker', ($) =>
		$.evolve({ episodePickerOpen: false }),
	),
	// The chosen comic is the address's, so a reload keeps it (#791).
	PickedEpisodeComic: ComposerDef.update('PickedEpisodeComic', ($, { id }) =>
		$.evolve({ episodePickerOpen: false }).run(
			Navigation.Composer.replace({ search: { mode: 'episode', episodeOf: id } }).pipe(
				Command.asNoop,
			),
		),
	),
	ChangedTitle: ComposerDef.update('ChangedTitle', ($, { text }) =>
		$.evolve({ title: text, titleMissing: false }),
	),
	ChangedSource: ComposerDef.update('ChangedSource', ($, { text }) =>
		$.evolve({ source: text, errors: clearError($.model, 'source') }),
	),
	// A browser scrolls only a text box's caret into view, which can leave the box under
	// the pinned "Create comic" bar; the whole box comes into view instead (REQ-485-1).
	FocusedField: ComposerDef.update('FocusedField', ($, { field }) =>
		$.run(
			HtmlCommand.scrollIntoView(FIELD_REFS[field], () => Component.noop, { block: 'nearest' }),
		),
	),
	UpdatedPanelCount: ComposerDef.update('UpdatedPanelCount', ($, { value }) =>
		$.evolve({ panelCount: value, errors: clearError($.model, 'panelCount') }),
	),
	PickedImageFormat: ComposerDef.update('PickedImageFormat', ($, { value }) => {
		const format = Schema.decodeUnknownOption(ComicModeSchema)(value);
		return format._tag === 'Some' ? $.evolve({ imageFormat: format.value }) : $.model;
	}),
	PickedStoryKind: ComposerDef.update('PickedStoryKind', ($, { value }) => {
		const kind = Schema.decodeUnknownOption(StoryKindSchema)(value);
		return kind._tag === 'Some'
			? $.evolve({ storyKind: kind.value, errors: clearError($.model, 'source') })
			: $.model;
	}),
	ChangedInstructions: ComposerDef.update('ChangedInstructions', ($, { text }) =>
		$.evolve({ instructions: text, errors: clearError($.model, 'instructions') }),
	),
};
