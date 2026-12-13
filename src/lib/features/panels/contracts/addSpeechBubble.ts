import { readString } from '#lib/forms/form-data.ts';
import { m } from '#lib/paraglide/messages.js';
import { z, type ZodSafeParseResult } from 'zod';

/** Browser-only: the line is saved when the form is submitted, with no server action (REQ-524-4). */
export const SPEECH_CHARACTER_VALUE_KEY = 'characterId' as const;
export const SPEECH_TEXT_VALUE_KEY = 'text' as const;

// Messages are read when a value is checked, not when this module loads (the locale can change).
export const AddSpeechBubbleValuesSchema = z.object({
	comicId: z.string().min(1),
	panelId: z.string().min(1),
	[SPEECH_CHARACTER_VALUE_KEY]: z.uuid(),
	[SPEECH_TEXT_VALUE_KEY]: z
		.string()
		.trim()
		.min(1, { error: () => m.speechBubbleTextRequired() }),
});
export type AddSpeechBubbleValues = z.output<typeof AddSpeechBubbleValuesSchema>;

export function decodeAddSpeechBubbleValues(formData: FormData) {
	return {
		comicId: readString(formData, 'comicId'),
		panelId: readString(formData, 'panelId'),
		[SPEECH_CHARACTER_VALUE_KEY]: readString(formData, SPEECH_CHARACTER_VALUE_KEY),
		[SPEECH_TEXT_VALUE_KEY]: readString(formData, SPEECH_TEXT_VALUE_KEY),
	};
}

export function getAddSpeechBubbleValues(
	formData: FormData,
): ZodSafeParseResult<AddSpeechBubbleValues> {
	return AddSpeechBubbleValuesSchema.safeParse(decodeAddSpeechBubbleValues(formData));
}
