import { readString } from '#lib/forms/form-data.ts';
import { m } from '#lib/paraglide/messages.js';
import { CUSTOM_STYLE_MAX_LENGTH, STYLE_NAME_MAX_LENGTH } from '#lib/types/index.ts';
import z from 'zod';
import { CustomStyleSchema } from './createComic';

export const GENERATE_STYLE_ACTION = 'generate-style' as const;

/** The form's own description field: the words typed before generating, then the description made from them (REQ-602-1). */
export const STYLE_WORDS_VALUE_KEY = 'customStyle';

/** Words are trimmed first, so spaces alone don't count as a few words (REQ-602-2). */
export const GenerateStyleValuesSchema = z.object({
	[STYLE_WORDS_VALUE_KEY]: z
		.string()
		.trim()
		.min(1, { error: () => m.generateStyleNeedsWords() })
		.max(CUSTOM_STYLE_MAX_LENGTH, { error: () => m.customStyleTooLong() }),
});
export type GenerateStyleValues = z.output<typeof GenerateStyleValuesSchema>;

/** The short name made with the description; it titles the saved card (REQ-604-1). */
export const StyleNameSchema = z.string().trim().min(1).max(STYLE_NAME_MAX_LENGTH);

export const GenerateStyleResultSchema = z.object({
	name: StyleNameSchema,
	description: CustomStyleSchema,
	/** A base64 picture; absent when only the description could be made (REQ-602-6). */
	picture: z.optional(z.string()),
});
export type GenerateStyleResult = z.infer<typeof GenerateStyleResultSchema>;

export function decodeGenerateStyleValues(formData: FormData) {
	return { [STYLE_WORDS_VALUE_KEY]: readString(formData, STYLE_WORDS_VALUE_KEY) ?? '' };
}

/** The copy for words the browser can check before posting, or `undefined` when they're fine. */
export function explainGenerateStyleError(formData: FormData): string | undefined {
	const described = GenerateStyleValuesSchema.safeParse(decodeGenerateStyleValues(formData));
	return described.success ? undefined : described.error.issues[0]?.message;
}
