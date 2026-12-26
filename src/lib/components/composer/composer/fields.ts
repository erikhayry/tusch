// The fields beside the styles: the source or title, the panel count, the mode and instructions.
import type { View } from 'effect/ui';
import { NumberField, RadioGroup } from 'effect/ui/kit';
import { STORY_MAX_LENGTH, type StoryKind } from '#lib/features/comics/contracts/create-comic.ts';
import { m } from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';
import { COMIC_INSTRUCTIONS_MAX_LENGTH, type ComicMode } from '#lib/types/comic.ts';
import { storyCountShown, type SourceError } from '../composer-input';
import styles from '../composer.module.css';
import kit from '../../kit/controls.module.css';
import { ComposerDef, type ComposerModel } from './model';
import { ComposerMessage } from './messages';
import { FIELD_REFS, TitleField } from './focus';

/** The two modes, each with a line on what it means (#895). */
const COMIC_MODES: ReadonlyArray<{ value: ComicMode; label: () => string; hint: () => string }> = [
	{ value: 'portrait', label: m.comicModePanels, hint: m.comicModePanelsHint },
	{ value: 'both', label: m.comicModePages, hint: m.comicModePagesHint },
];
const modeHintId = (mode: ComicMode) => `composer-format-${mode}`;

const STORY_KINDS: ReadonlyArray<{ value: StoryKind; label: () => string }> = [
	{ value: 'continue', label: m.continueStory },
	{ value: 'new', label: m.newStory },
];

const SOURCE_ERRORS: Record<SourceError, () => string> = {
	missing: () => m.createComicSourceHint(),
	tooShort: () => m.createComicStoryTooShort({ min: 20 }),
	tooLong: () =>
		m.createComicStoryTooLong({ max: new Intl.NumberFormat(getLocale()).format(STORY_MAX_LENGTH) }),
};

/** A new episode continues the earlier story, or tells a new one (REQ-499-4, REQ-499-5). */
export const storyKindField = ComposerDef.fragment((h, model: ComposerModel) => {
	return h.div.class(styles.field).children(
		h.span.class(styles.label).attr('id', 'composer-story-label').children(m.storyKind()),
		RadioGroup(h, {
			key: 'story-kind',
			props: { value: model.storyKind, items: STORY_KINDS.map(({ value }) => ({ value })) },
			onEmit: { Picked: ({ value }) => ComposerMessage.PickedStoryKind({ value }) },
			view: (group) =>
				group
					.root(h.div.class(styles.choices).attr('aria-labelledby', 'composer-story-label'))
					.children(
						STORY_KINDS.map(({ value, label }) =>
							group.radio({ element: h.button.class(kit.radio).key(value), value }).children(
								group.indicator({
									element: h.span.class(kit.dot),
									value,
									keepMounted: true,
								}),
								label(),
							),
						),
					),
		}),
	);
});

/** The mode, Panels or Pages, with a line on what the chosen one means (#895). Each choice is
 * described by its own line, so a screen reader hears it on the choice it reaches. */
export const formatField = ComposerDef.fragment((h, model: ComposerModel) => {
	return h.div.class(styles.field).children(
		h.span.class(styles.label).attr('id', 'composer-format-label').children(m.comicMode()),
		RadioGroup(h, {
			key: 'image-format',
			props: {
				value: model.imageFormat,
				items: COMIC_MODES.map(({ value }) => ({ value })),
			},
			onEmit: {
				Picked: ({ value }) => ComposerMessage.PickedImageFormat({ value }),
			},
			view: (group) =>
				group
					.root(h.div.class(styles.choices).attr('aria-labelledby', 'composer-format-label'))
					.children(
						COMIC_MODES.map(({ value, label }) =>
							group
								.radio({
									element: h.button
										.class(kit.radio)
										.key(value)
										.attr('aria-describedby', modeHintId(value)),
									value,
								})
								.children(
									group.indicator({
										element: h.span.class(kit.dot),
										value,
										keepMounted: true,
									}),
									label(),
								),
						),
					),
		}),
		COMIC_MODES.map(({ value, hint }) =>
			h.p
				.class(styles.hint)
				.key(value)
				.attrs({ id: modeHintId(value), ...(value !== model.imageFormat && { hidden: '' }) })
				.children(hint()),
		),
	);
});

/** The source: a link, a story or both, in one field. */
export const sourceField = ComposerDef.fragment(
	(h, model: ComposerModel, initial: View.Part<string, [], never>) => {
		const sourceError = model.errors.source === null ? null : SOURCE_ERRORS[model.errors.source]();
		const showCount = storyCountShown(model.source, STORY_MAX_LENGTH);
		const storyLength = model.source.trim().length;
		const countClass = storyLength > STORY_MAX_LENGTH ? styles.countOver : styles.hint;
		const number = new Intl.NumberFormat(getLocale());
		return h.div.class(styles.field).children(
			h.label.class(styles.label).attr('for', 'composer-source').children(m.source()),
			(model.wide ? initial(h.textarea.ref(FIELD_REFS.source)) : h.textarea.ref(FIELD_REFS.source))
				.on('focus', ComposerMessage.FocusedField({ field: 'source' }))
				.class(kit.textarea)
				.attrs({
					id: 'composer-source',
					rows: '6',
					placeholder: m.composerSourcePlaceholder(),
					'aria-describedby': [
						'composer-source-hint',
						showCount ? 'composer-source-count' : null,
						sourceError === null ? null : 'composer-source-error',
					]
						.filter((id) => id !== null)
						.join(' '),
					'aria-invalid': sourceError === null ? 'false' : 'true',
				})
				.value(model.source)
				.on('input', ({ value }) => ComposerMessage.ChangedSource({ text: value })),
			h.p.class(styles.hint).attr('id', 'composer-source-hint').children(m.composerSourceHint()),
			// Part of the description and no live region: it follows typing (REQ-307-1).
			showCount
				? h.p
						.class(countClass)
						.attr('id', 'composer-source-count')
						.children(
							m.createComicStoryCount({
								count: number.format(storyLength),
								max: number.format(STORY_MAX_LENGTH),
							}),
						)
				: null,
			sourceError === null
				? null
				: h.p.class(styles.error).attr('id', 'composer-source-error').children(sourceError),
		);
	},
);

/** A written comic's title. */
export const titleField = ComposerDef.fragment(
	(h, model: ComposerModel, initial: View.Part<string, [], never>) => {
		return h.div.class(styles.field).children(
			h.label.class(styles.label).attr('for', 'composer-title').children(m.titleLabel()),
			(model.wide ? initial(h.input) : h.input)
				.class(kit.field)
				.ref(TitleField)
				.attrs({
					id: 'composer-title',
					type: 'text',
					...(model.titleMissing
						? { 'aria-invalid': 'true', 'aria-describedby': 'composer-title-error' }
						: {}),
				})
				.value(model.title)
				.on('input', ({ value }) => ComposerMessage.ChangedTitle({ text: value })),
			model.titleMissing
				? h.p.class(styles.error).attr('id', 'composer-title-error').children(m.titleMissing())
				: null,
		);
	},
);

/** How many panels, or the AI decides. */
export const panelCountField = ComposerDef.fragment((h, model: ComposerModel) => {
	return h.div.class(styles.field).children(
		h.span
			.class(styles.label)
			.attr('id', 'composer-panels-label')
			.children(m.createComicPanelCount()),
		NumberField(h, {
			key: 'panel-count',
			props: {
				value: model.panelCount,
				min: 1,
				max: 100,
				// Out of range or a fraction still reaches the contract, to say why (REQ-289-2).
				allowOutOfRange: true,
				step: 'any',
				locale: getLocale(),
			},
			onEmit: {
				Updated: ({ value }) => ComposerMessage.UpdatedPanelCount({ value }),
				Committed: ({ value }) => ComposerMessage.UpdatedPanelCount({ value }),
			},
			view: (field) =>
				field.root(h.div).children(
					field.input(
						h.input.class(kit.field).attrs({
							'aria-labelledby': 'composer-panels-label',
							'aria-describedby': model.errors.panelCount
								? 'composer-panels-hint composer-panels-error'
								: 'composer-panels-hint',
							'aria-invalid': model.errors.panelCount ? 'true' : 'false',
							placeholder: '',
						}),
					),
				),
		}),
		h.p.class(styles.hint).attr('id', 'composer-panels-hint').children(m.composerPanelCountHint()),
		model.errors.panelCount
			? h.p
					.class(styles.error)
					.attr('id', 'composer-panels-error')
					.children(m.createComicPanelCountError())
			: null,
	);
});

/** Instructions for this comic, on top of the ones in Settings. */
export const instructionsField = ComposerDef.fragment((h, model: ComposerModel) => {
	const instructionsLength = model.instructions.length;
	const number = new Intl.NumberFormat(getLocale());
	return h.div.class(styles.field).children(
		h.label
			.class(styles.label)
			.attr('for', 'composer-instructions')
			.children(m.comicInstructionsLabel()),
		h.textarea
			.ref(FIELD_REFS.instructions)
			.on('focus', ComposerMessage.FocusedField({ field: 'instructions' }))
			.class(kit.textarea)
			.attrs({
				id: 'composer-instructions',
				rows: '3',
				'aria-describedby': model.errors.instructions
					? 'composer-instructions-hint composer-instructions-count composer-instructions-error'
					: 'composer-instructions-hint composer-instructions-count',
				'aria-invalid': model.errors.instructions ? 'true' : 'false',
			})
			.value(model.instructions)
			.on('input', ({ value }) => ComposerMessage.ChangedInstructions({ text: value })),
		h.p
			.class(styles.hint)
			.attr('id', 'composer-instructions-hint')
			.children(h.span.class(styles.lock).attr('aria-hidden', 'true'), m.comicInstructionsHint()),
		h.p
			.class(instructionsLength > COMIC_INSTRUCTIONS_MAX_LENGTH ? styles.countOver : styles.hint)
			.attr('id', 'composer-instructions-count')
			.children(
				m.createComicStoryCount({
					count: number.format(instructionsLength),
					max: number.format(COMIC_INSTRUCTIONS_MAX_LENGTH),
				}),
			),
		model.errors.instructions
			? h.p
					.class(styles.error)
					.attr('id', 'composer-instructions-error')
					.children(
						m.createComicInstructionsTooLong({
							max: COMIC_INSTRUCTIONS_MAX_LENGTH,
						}),
					)
			: null,
	);
});
