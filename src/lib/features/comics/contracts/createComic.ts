import { readInteger, readJsonField, readString } from '#lib/forms/form-data.ts';
import {
	CharacterPromptSchema,
	PanelPromptSchema,
} from '#lib/features/comics/contracts/prompts.ts';
import { COMIC_INSTRUCTIONS_VALUE_KEY } from '#lib/features/comics/contracts/comicInstructions.ts';
import {
	GLOBAL_INSTRUCTIONS_VALUE_KEY,
	GlobalInstructionsSchema,
	decodeGlobalInstructions,
} from '#lib/features/settings/contracts/globalInstructions.ts';
import {
	COMIC_INSTRUCTIONS_MAX_LENGTH,
	ComicSchema,
	ComicStyleEnum,
	CUSTOM_STYLE_MAX_LENGTH,
	CUSTOM_STYLE_MIN_LENGTH,
	ComicLayoutEnum,
	ImageFormatEnum,
	ImageVariantEnum,
} from '#lib/types/index.ts';
import { IMAGE_FORMAT_VALUE_KEY } from '#lib/utils/db/dbTypes.ts';
import { m } from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';
import z from 'zod';

export const CREATE_COMIC_ACTION = 'create-comic' as const;

/**
 * A new comic made from an earlier one (REQ-499). The earlier comic's characters always
 * carry over; its panels only when the story continues (`continue`), so the AI picks up
 * where they end. A new story (`new`) needs a URL or a story, as a plain comic does.
 */
export const STORY_KIND_VALUE_KEY = 'storyKind';
export const StoryKindEnum = z.enum(['continue', 'new']);
export type StoryKind = z.infer<typeof StoryKindEnum>;
export const PREVIOUS_CHARACTERS_VALUE_KEY = 'previousCharacters';
export const PREVIOUS_PANELS_VALUE_KEY = 'previousPanels';

const STORY_MIN_LENGTH = 20;
export const STORY_MAX_LENGTH = 10_000;

export const PANEL_COUNT_MIN = 1;
export const PANEL_COUNT_MAX = 100;

/**
 * A quick strip (REQ-583) is a short newspaper strip: the AI writes 3 or 4 panels, and the
 * server keeps no more than this many whatever the model returns.
 */
export const STRIP_PANEL_MAX = 4;
export const LAYOUT_VALUE_KEY = 'layout';

// Messages are read when a value is checked, not when this module loads: the server
// picks the locale per request, and a module-level `m.*()` would fix it to one language.
const panelCountError = () => m.createComicPanelCountError();
const urlError = () => m.createComicUrlInvalid();
const storyTooShort = () => m.createComicStoryTooShort({ min: STORY_MIN_LENGTH });
const storyTooLong = () =>
	m.createComicStoryTooLong({ max: new Intl.NumberFormat(getLocale()).format(STORY_MAX_LENGTH) });

/** A custom style's description, trimmed before the length check (REQ-97-2). */
export const CustomStyleSchema = z
	.string()
	.trim()
	.min(CUSTOM_STYLE_MIN_LENGTH, { error: () => m.customStyleTooShort() })
	.max(CUSTOM_STYLE_MAX_LENGTH, { error: () => m.customStyleTooLong() });

/** The instructions, trimmed before the length check; blank is no instructions (REQ-372-2). */
export const ComicInstructionsInputSchema = z
	.string()
	.trim()
	.max(COMIC_INSTRUCTIONS_MAX_LENGTH, {
		error: () => m.createComicInstructionsTooLong({ max: COMIC_INSTRUCTIONS_MAX_LENGTH }),
	});

export const CreateComicValuesSchema = z
	.object({
		url: z.optional(z.url({ error: urlError })),
		story: z.optional(
			z
				.string()
				.min(STORY_MIN_LENGTH, { error: storyTooShort })
				.max(STORY_MAX_LENGTH, { error: storyTooLong }),
		),
		style: ComicStyleEnum,
		customStyle: z.optional(z.string().trim()),
		[COMIC_INSTRUCTIONS_VALUE_KEY]: z.optional(ComicInstructionsInputSchema),
		/** Left out when the field is empty: the AI picks the count (REQ-506-1). */
		panelCount: z.optional(
			z
				.int({ error: panelCountError })
				.min(PANEL_COUNT_MIN, { error: panelCountError })
				.max(PANEL_COUNT_MAX, { error: panelCountError }),
		),
		/** The cover variants to make and the comic keeps (REQ-416-1). Portrait only by default. */
		[IMAGE_FORMAT_VALUE_KEY]: ImageFormatEnum.default(ImageFormatEnum.enum.portrait),
		[GLOBAL_INSTRUCTIONS_VALUE_KEY]: GlobalInstructionsSchema,
		[STORY_KIND_VALUE_KEY]: z.optional(StoryKindEnum),
		/** Set for a quick strip: the layout decides the panel count and that there is no cover. */
		[LAYOUT_VALUE_KEY]: z.optional(ComicLayoutEnum),
		[PREVIOUS_CHARACTERS_VALUE_KEY]: z.optional(z.array(CharacterPromptSchema)),
		[PREVIOUS_PANELS_VALUE_KEY]: z.optional(z.array(PanelPromptSchema)),
	})
	.refine(
		(values) =>
			values.url !== undefined ||
			values.story !== undefined ||
			values[STORY_KIND_VALUE_KEY] === StoryKindEnum.enum.continue,
		{
			error: () => m.createComicSourceHint(),
			path: ['url'],
		},
	)
	.superRefine((values, ctx) => {
		if (values.style !== ComicStyleEnum.enum.custom) {
			return;
		}

		const described = CustomStyleSchema.safeParse(values.customStyle ?? '');
		if (!described.success) {
			ctx.addIssue({
				code: 'custom',
				path: ['customStyle'],
				message: described.error.issues[0]?.message ?? '',
			});
		}
	});
export type CreateComicValues = z.output<typeof CreateComicValuesSchema>;

export const CreateComicResultSchema = z.object({
	comic: ComicSchema,
	/** Set when one cover variant couldn't be made and the other was saved (REQ-011). */
	failedVariant: ImageVariantEnum.optional(),
	output: z.string(),
});
export type CreateComicResult = z.infer<typeof CreateComicResultSchema>;

// An empty field means "not given", not "invalid".
function blankToUndefined(value: string | undefined) {
	const trimmed = value?.trim();
	return trimmed ? trimmed : undefined;
}

/** The copy for a rejected panel count, or `undefined` when the count is fine. */
export function explainCreateComicError(error: z.ZodError): string | undefined {
	const rejected = error.issues.some((issue) => issue.path[0] === 'panelCount');
	if (rejected) {
		return panelCountError();
	}

	// The "URL or story" rule is a refinement on the whole form, so its issue sits on `url` with code `custom`
	// (a malformed URL has another code). Its copy is the form's message, not the generic one (REQ-499-5).
	const missingSource = error.issues.find(
		(issue) => issue.path[0] === 'url' && issue.code === 'custom',
	);
	return (
		error.issues.find((issue) =>
			['customStyle', COMIC_INSTRUCTIONS_VALUE_KEY].includes(String(issue.path[0])),
		)?.message ?? missingSource?.message
	);
}

/** The copy for instructions the browser can check before posting, or `undefined` when fine. */
export function explainComicInstructionsError(formData: FormData): string | undefined {
	const described = ComicInstructionsInputSchema.safeParse(
		readString(formData, COMIC_INSTRUCTIONS_VALUE_KEY) ?? '',
	);
	return described.success ? undefined : described.error.issues[0]?.message;
}

/** The copy for a custom style the browser can check before posting, or `undefined` when it's fine. */
export function explainCustomStyleError(formData: FormData): string | undefined {
	if (readString(formData, 'style') !== ComicStyleEnum.enum.custom) {
		return undefined;
	}

	const described = CustomStyleSchema.safeParse(readCustomStyle(formData));
	return described.success ? undefined : described.error.issues[0]?.message;
}

// Trimmed before the length check, so spaces alone don't count as a description (REQ-97-2).
function readCustomStyle(formData: FormData): string {
	return (readString(formData, 'customStyle') ?? '').trim();
}

// Blank is "not given", as for the other optional fields; only a filled-in count is read as a number.
function readPanelCount(formData: FormData): unknown {
	return blankToUndefined(readString(formData, 'panelCount')) === undefined
		? undefined
		: readInteger(formData, 'panelCount');
}

export function decodeCreateComicValues(formData: FormData) {
	return {
		url: blankToUndefined(readString(formData, 'url')),
		story: blankToUndefined(readString(formData, 'story')),
		style: readString(formData, 'style'),
		customStyle: blankToUndefined(readString(formData, 'customStyle')),
		[COMIC_INSTRUCTIONS_VALUE_KEY]: blankToUndefined(
			readString(formData, COMIC_INSTRUCTIONS_VALUE_KEY),
		),
		panelCount: readPanelCount(formData),
		[IMAGE_FORMAT_VALUE_KEY]: readString(formData, IMAGE_FORMAT_VALUE_KEY),
		[GLOBAL_INSTRUCTIONS_VALUE_KEY]: decodeGlobalInstructions(formData),
		[STORY_KIND_VALUE_KEY]: readString(formData, STORY_KIND_VALUE_KEY),
		[LAYOUT_VALUE_KEY]: readString(formData, LAYOUT_VALUE_KEY),
		[PREVIOUS_CHARACTERS_VALUE_KEY]: readJsonField(formData, PREVIOUS_CHARACTERS_VALUE_KEY),
		[PREVIOUS_PANELS_VALUE_KEY]: readJsonField(formData, PREVIOUS_PANELS_VALUE_KEY),
	};
}
