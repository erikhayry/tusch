// The one boundary every AI call crosses. Callers depend on this service, never on a
// provider SDK: the provider router sends each call to the OpenAI or Gemini Layer, and the
// mock Layer serves E2E (testing.md).
import { Context, type Effect, Schema } from 'effect';
import type { AiCredentials } from '../../api/generation-access';
import type { AiProvider } from '../../features/settings/contracts/provider';

/** The sizes an image is drawn at, one per variant (REQ-103-2). */
export const IMAGE_SIZE = { portrait: '1024x1536', landscape: '1536x1024' } as const;
export type ImageSize = (typeof IMAGE_SIZE)[keyof typeof IMAGE_SIZE];

/** The answers the server asks the model for; each has its response schema. */
export const TEXT_SCHEMA = {
	initComic: 'initComic',
	morePanels: 'morePanels',
	createPanel: 'createPanel',
	fixCharacterCrop: 'fixCharacterCrop',
	styleDescription: 'styleDescription',
	panelQuestions: 'panelQuestions',
	panelReview: 'panelReview',
	storyQuestions: 'storyQuestions',
	storyOutline: 'storyOutline',
	storyCheck: 'storyCheck',
	textSuggestions: 'textSuggestions',
} as const;
export const IMAGE_SCHEMA = 'createImage';

export type { AiCredentials } from '../../api/generation-access';

/** What the provider answered: the items the readers in `generation/` take apart. */
export const OpenAiOutputSchema = Schema.Struct({
	output: Schema.Array(
		Schema.Struct({
			type: Schema.String,
			result: Schema.optionalKey(Schema.NullOr(Schema.String)),
			content: Schema.optionalKey(
				Schema.Array(
					Schema.Struct({ type: Schema.String, text: Schema.optionalKey(Schema.String) }),
				),
			),
		}),
	),
});
export type OpenAiOutput = typeof OpenAiOutputSchema.Type;

/**
 * A request for structured text. It carries its response schema, which is code and not
 * data, so the request is a type and not a Schema.
 */
export interface AiTextRequest {
	readonly schemaName: (typeof TEXT_SCHEMA)[keyof typeof TEXT_SCHEMA];
	readonly responseSchema: Schema.Top;
	readonly messages: ReadonlyArray<string>;
	/** Images the request reads, as data URLs. */
	readonly imageUrls?: ReadonlyArray<string>;
	/** Lets the model search the web, so it can open a link the request names (REQ-762-1). */
	readonly webSearch?: boolean;
}

export interface AiImageRequest {
	readonly schemaName: typeof IMAGE_SCHEMA;
	readonly responseSchema: Schema.Top;
	readonly messages: ReadonlyArray<string>;
	readonly size: ImageSize;
	/** Reference images, as data URLs; empty for a request from text alone. */
	readonly imageUrls: ReadonlyArray<string>;
	/** Photos stored with `upload` ahead of this request, by file id. */
	readonly fileIds?: ReadonlyArray<string>;
}

/** How the provider failed, whatever its SDK calls it. */
export const AiFailureKindSchema = Schema.Literals([
	'auth',
	'permission',
	'rate-limit',
	'connection',
	'upstream',
	/** The provider's safety system refused the request, such as an image it won't draw. */
	'refused',
]);

export class AiGatewayError extends Schema.TaggedError<AiGatewayError>()('AiGatewayError', {
	kind: AiFailureKindSchema,
	message: Schema.String,
}) {}

export class AiGateway extends Context.Service<
	AiGateway,
	{
		readonly text: (
			request: AiTextRequest,
			credentials: AiCredentials,
		) => Effect.Effect<OpenAiOutput, AiGatewayError>;
		readonly image: (
			request: AiImageRequest,
			credentials: AiCredentials,
		) => Effect.Effect<OpenAiOutput, AiGatewayError>;
		/** Stores a photo, as a data URL, for the requests that name its file id. */
		readonly upload: (
			photo: string,
			credentials: AiCredentials,
		) => Effect.Effect<string, AiGatewayError>;
		/** Deletes a stored photo once the requests that use it are done (REQ-354-8). */
		readonly deleteFile: (
			fileId: string,
			credentials: AiCredentials,
		) => Effect.Effect<void, AiGatewayError>;
		/**
		 * The models the key may use. Listing them is also how a key is checked: a key the
		 * provider rejects fails with `auth` (REQ-028).
		 */
		readonly models: (
			apiKey: string,
			provider: AiProvider,
		) => Effect.Effect<ReadonlyArray<string>, AiGatewayError>;
	}
>()('tusch/AiGateway') {}
