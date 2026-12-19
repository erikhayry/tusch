// Why an AI request the app made failed, in the terms the activity card words: the same for
// a comic and a panel image (docs/rules/code-style.md, "Fixed value sets").
import { Schema } from 'effect';

export const GenerationFailureReasonSchema = Schema.Literals([
	'notSetUp',
	'rateLimited',
	'permission',
	'provider',
	'invalidAnswer',
	'noImage',
	/** The AI made no panels, most often from a page it couldn't open (REQ-762-2). */
	'noPanels',
	/** The AI's safety system wouldn't make it (#756). */
	'refused',
	'invalidInput',
	'connection',
	'storage',
]);
export type GenerationFailureReason = typeof GenerationFailureReasonSchema.Type;

export class GenerationFailure extends Schema.TaggedError<GenerationFailure>()(
	'GenerationFailure',
	{
		reason: GenerationFailureReasonSchema,
		/** The server's own words, in English, for "Show details"; never a prompt. */
		details: Schema.NullOr(Schema.String),
	},
) {}

/** The API's and the workflows' errors by tag; anything else is `connection`. */
const REASONS: Record<string, GenerationFailureReason> = {
	ProviderAuthError: 'notSetUp',
	RateLimitedError: 'rateLimited',
	ProviderPermissionError: 'permission',
	ProviderError: 'provider',
	InvalidAiResponseError: 'invalidAnswer',
	AiNoImageError: 'noImage',
	AiNoPanelsError: 'noPanels',
	AiRefusedError: 'refused',
	UnreadableImageError: 'invalidAnswer',
	CropError: 'invalidAnswer',
	InvalidInputError: 'invalidInput',
	AssetStorageError: 'storage',
	AssetNotFoundError: 'storage',
	ComicStorageError: 'storage',
};

export const toGenerationFailure = (error: { readonly _tag: string; readonly message?: unknown }) =>
	new GenerationFailure({
		reason: REASONS[error._tag] ?? 'connection',
		details:
			REASONS[error._tag] && typeof error.message === 'string' && error.message !== ''
				? error.message
				: null,
	});
