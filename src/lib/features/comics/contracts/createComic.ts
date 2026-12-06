import { readInteger, readString } from '#lib/forms/form-data.ts';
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
	ImageFormatEnum,
	ImageVariantEnum,
} from '#lib/types/index.ts';
import { IMAGE_FORMAT_VALUE_KEY } from '#lib/utils/db/dbTypes.ts';
import { m } from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';
import z from 'zod';

export const CREATE_COMIC_ACTION = 'create-comic' as const;

const STORY_MIN_LENGTH = 20;
export const STORY_MAX_LENGTH = 10_000;

export const PANEL_COUNT_MIN = 1;
export const PANEL_COUNT_MAX = 30;
export const PANEL_COUNT_DEFAULT = 5;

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
		panelCount: z
			.int({ error: panelCountError })
			.min(PANEL_COUNT_MIN, { error: panelCountError })
			.max(PANEL_COUNT_MAX, { error: panelCountError }),
		/** The cover variants to make and the comic keeps (REQ-416-1). Portrait only by default. */
		[IMAGE_FORMAT_VALUE_KEY]: ImageFormatEnum.default(ImageFormatEnum.enum.portrait),
		[GLOBAL_INSTRUCTIONS_VALUE_KEY]: GlobalInstructionsSchema,
	})
	.refine((values) => values.url !== undefined || values.story !== undefined, {
		error: () => m.createComicSourceHint(),
		path: ['url'],
	})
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

	return error.issues.find((issue) =>
		['customStyle', COMIC_INSTRUCTIONS_VALUE_KEY].includes(String(issue.path[0])),
	)?.message;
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

export function decodeCreateComicValues(formData: FormData) {
	return {
		url: blankToUndefined(readString(formData, 'url')),
		story: blankToUndefined(readString(formData, 'story')),
		style: readString(formData, 'style'),
		customStyle: blankToUndefined(readString(formData, 'customStyle')),
		[COMIC_INSTRUCTIONS_VALUE_KEY]: blankToUndefined(
			readString(formData, COMIC_INSTRUCTIONS_VALUE_KEY),
		),
		panelCount: readInteger(formData, 'panelCount'),
		[IMAGE_FORMAT_VALUE_KEY]: readString(formData, IMAGE_FORMAT_VALUE_KEY),
		[GLOBAL_INSTRUCTIONS_VALUE_KEY]: decodeGlobalInstructions(formData),
	};
}
