// What the model is asked to answer, and how an answer is read. Each schema is sent as the
// request's strict response format (`strict-text-format.ts`), so every key is required.
import { Effect, Option, Schema } from 'effect';
import { InvalidAiResponseError } from '#lib/api/api-error.ts';
import {
	CharacterBoxesSchema,
	CharacterDescriptionSchema,
	ComicStyleSchema,
	PanelSchema,
	SeasonSchema,
	TimeOfDaySchema,
	Uuid,
} from '#lib/types/comic.ts';
import type { OpenAiOutput } from '../ai/ai-gateway';

/**
 * The AI always gives a panel its place and time. A panel the user wrote may lack them, but strict mode rejects optional keys, so here they are required.
 */
export const AiPanelSchema = Schema.Struct({
	id: Uuid,
	editorialTitle: PanelSchema.fields.editorialTitle,
	captions: PanelSchema.fields.captions,
	dialogue: PanelSchema.fields.dialogue,
	visualDescription: PanelSchema.fields.visualDescription,
	place: Schema.String,
	season: SeasonSchema,
	timeOfDay: TimeOfDaySchema,
	year: Schema.Int,
});

/** The AI always describes a character; `look` is only for the ones the user wrote. */
export const AiCharacterSchema = Schema.Struct({
	id: Uuid,
	name: Schema.String,
	description: CharacterDescriptionSchema,
});

export const InitialComicSchema = Schema.Struct({
	style: ComicStyleSchema,
	title: Schema.String,
	characters: Schema.Array(AiCharacterSchema),
	panels: Schema.Array(AiPanelSchema),
});
export type InitialComic = typeof InitialComicSchema.Type;

/** A later part of a long comic (#1074): its panels, and only the characters it adds. */
export const MorePanelsAnswerSchema = Schema.Struct({
	characters: Schema.Array(AiCharacterSchema),
	panels: Schema.Array(AiPanelSchema),
});

/**
 * An image's metadata. A character's `description` is null unless the request's
 * instruction changed their look (REQ-412-2); strict mode needs the key either way.
 */
/** A custom style the model writes from the user's words (REQ-602-1); checked by the use case. */
/** The outline as the model writes it (#885); `outlineOf` keeps what a page may have. */
export const OutlineAnswerSchema = Schema.Struct({
	pages: Schema.Array(Schema.Struct({ line: Schema.String, panels: Schema.Finite })),
});

/** The story check as the model writes it (#886); `storyChecks` keeps what can be shown. */
const SpokenAnswerSchema = Schema.Struct({ speaker: Schema.String, text: Schema.String });
export const StoryCheckAnswerSchema = Schema.Struct({
	checks: Schema.Array(
		Schema.Struct({
			problem: Schema.String,
			why: Schema.String,
			fix: Schema.String,
			panel: Schema.Finite,
			captions: Schema.NullOr(Schema.Array(Schema.String)),
			dialogue: Schema.NullOr(Schema.Array(SpokenAnswerSchema)),
			scene: Schema.NullOr(Schema.String),
		}),
	),
});

/** Other ways to say a text as the model writes them (#887); `textSuggestions` keeps what can be shown. */
export const TextSuggestionsAnswerSchema = Schema.Struct({
	suggestions: Schema.Array(Schema.Struct({ text: Schema.String, note: Schema.String })),
});

export const StyleAnswerSchema = Schema.Struct({ name: Schema.String, description: Schema.String });

export const CreateImageSchema = Schema.Struct({
	alt: Schema.String,
	width: Schema.Finite,
	height: Schema.Finite,
	characters: Schema.Array(
		Schema.Struct({
			id: Schema.String,
			...CharacterBoxesSchema.fields,
			description: Schema.NullOr(CharacterDescriptionSchema),
		}),
	),
});
export type CreateImage = typeof CreateImageSchema.Type;

const invalid = (message: string) =>
	new InvalidAiResponseError({ code: 'invalid_ai_response', message });

const outputText = (output: OpenAiOutput) =>
	Option.fromNullishOr(
		output.output
			.find((item) => item.type === 'message')
			?.content?.find((part) => part.type === 'output_text')?.text,
	);

const AnswerSchema = Schema.fromJsonString(Schema.Struct({ data: Schema.Unknown }));

/** The `data` of the answer's text, decoded with `schema`; anything else is an invalid answer. */
export const readAnswer = <A, I>(schema: Schema.Codec<A, I>, output: OpenAiOutput) =>
	Option.match(outputText(output), {
		onNone: () => Effect.fail(invalid('the response has no text')),
		onSome: (text) =>
			Schema.decodeUnknownEffect(AnswerSchema)(text).pipe(
				Effect.flatMap(({ data }) => Schema.decodeUnknownEffect(schema)(data)),
				Effect.mapError(() => invalid('the response does not match the schema')),
			),
	});

/** The image the image tool drew, as base64 WebP; none when the model answered in text alone. */
export const imageOf = (output: OpenAiOutput) =>
	Option.fromNullishOr(output.output.find((item) => item.type === 'image_generation_call')?.result);
