import { readString } from '#lib/forms/form-data.ts';
import { m } from '#lib/paraglide/messages.js';
import { ComicStyleEnum, ImageFormatEnum } from '#lib/types/index.ts';
import { IMAGE_FORMAT_VALUE_KEY } from '#lib/utils/db/dbTypes.ts';
import z, { type ZodSafeParseResult } from 'zod';
import { CustomStyleSchema } from './createComic';

/**
 * How a new comic starts (REQ-494, REQ-583): from an article or story, through the AI, written
 * by the user, or a quick strip made in one press. Only the create form reads it; the form
 * sends the server the layout of a quick strip, not the choice.
 */
export const ComicStartEnum = z.enum(['article', 'written', 'quick']);
export type ComicStart = z.infer<typeof ComicStartEnum>;

export const TITLE_VALUE_KEY = 'title';

/**
 * A comic written by hand. Creating it is local only (no AI, no key), so the values are
 * checked in the browser (REQ-494). Messages are read when a value is checked.
 */
export const CreateWrittenComicValuesSchema = z
	.object({
		[TITLE_VALUE_KEY]: z
			.string()
			.trim()
			.min(1, { error: () => m.titleRequired() }),
		style: ComicStyleEnum,
		customStyle: z.optional(z.string().trim()),
		[IMAGE_FORMAT_VALUE_KEY]: ImageFormatEnum.default(ImageFormatEnum.enum.portrait),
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
export type CreateWrittenComicValues = z.output<typeof CreateWrittenComicValuesSchema>;

export function decodeCreateWrittenComicValues(formData: FormData) {
	return {
		[TITLE_VALUE_KEY]: readString(formData, TITLE_VALUE_KEY),
		style: readString(formData, 'style'),
		customStyle: readString(formData, 'customStyle'),
		[IMAGE_FORMAT_VALUE_KEY]: readString(formData, IMAGE_FORMAT_VALUE_KEY),
	};
}

export function getWrittenComicValues(
	formData: FormData,
): ZodSafeParseResult<CreateWrittenComicValues> {
	return CreateWrittenComicValuesSchema.safeParse(decodeCreateWrittenComicValues(formData));
}

/** The title's message, or `undefined` when the title is filled in. */
export function explainWrittenComicTitleError(formData: FormData): string | undefined {
	const described = CreateWrittenComicValuesSchema.safeParse(
		decodeCreateWrittenComicValues(formData),
	);
	return described.success
		? undefined
		: described.error.issues.find((issue) => issue.path[0] === TITLE_VALUE_KEY)?.message;
}
