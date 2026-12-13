import { m } from '#lib/paraglide/messages.js';
import { CLIENT_ACTION_NAME } from '#lib/forms/action-names.ts';
import { readString } from '#lib/forms/form-data.ts';
import { CHARACTER_LOOK_MAX_LENGTH } from '#lib/types/index.ts';
import { z, type ZodSafeParseResult } from 'zod';

/** Client-only: the character is committed in the browser after the no-op action succeeds. */
export const ADD_CHARACTER_ACTION = CLIENT_ACTION_NAME;

export const CHARACTER_NAME_VALUE_KEY = 'name';
export const CHARACTER_LOOK_VALUE_KEY = 'look';

// Messages are read when a value is checked, not when this module loads (the locale can change).
export const AddCharacterValuesSchema = z.object({
	comicId: z.string().min(1),
	[CHARACTER_NAME_VALUE_KEY]: z
		.string()
		.trim()
		.min(1, { error: () => m.characterNameRequired() }),
	/** Kept as typed, trimmed at the edges only (REQ-494). */
	[CHARACTER_LOOK_VALUE_KEY]: z
		.string()
		.trim()
		.min(1, { error: () => m.characterLookRequired() })
		.max(CHARACTER_LOOK_MAX_LENGTH, { error: () => m.characterLookTooLong() }),
});
export type AddCharacterValues = z.output<typeof AddCharacterValuesSchema>;

export function decodeAddCharacterValues(formData: FormData) {
	return {
		comicId: readString(formData, 'comicId'),
		[CHARACTER_NAME_VALUE_KEY]: readString(formData, CHARACTER_NAME_VALUE_KEY),
		[CHARACTER_LOOK_VALUE_KEY]: readString(formData, CHARACTER_LOOK_VALUE_KEY),
	};
}

export function getAddCharacterValues(formData: FormData): ZodSafeParseResult<AddCharacterValues> {
	return AddCharacterValuesSchema.safeParse(decodeAddCharacterValues(formData));
}

/** Each field's message, for the fields that fail; the form shows them next to the fields. */
export function explainAddCharacterErrors(formData: FormData): {
	name?: string;
	look?: string;
} {
	const described = getAddCharacterValues(formData);
	if (described.success) {
		return {};
	}

	const messages: { name?: string; look?: string } = {};
	for (const issue of described.error.issues) {
		if (issue.path[0] === CHARACTER_NAME_VALUE_KEY) {
			messages.name ??= issue.message;
		} else if (issue.path[0] === CHARACTER_LOOK_VALUE_KEY) {
			messages.look ??= issue.message;
		}
	}
	return messages;
}
