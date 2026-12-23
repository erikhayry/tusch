// The generation use cases that write: a comic, a panel and a custom style. Each builds its prompt,
// asks the gateway, and reads the answer into its contract's result.
import { Effect } from 'effect';
import { AiNoPanelsError } from '#lib/api/api-error.ts';
import {
	type CreateComicInput,
	CreateComicResultSchema,
	STRIP_PANEL_MAX,
} from '#lib/features/comics/contracts/create-comic.ts';
import { toCoverPrompt } from '#lib/features/comics/contracts/create-cover-image.ts';
import type { CharacterPrompt } from '#lib/features/comics/contracts/prompts.ts';
import {
	type GenerateStyleInput,
	GenerateStyleResultSchema,
} from '#lib/features/comics/contracts/generate-style.ts';
import {
	type CreatePanelInput,
	CreatePanelResultSchema,
} from '#lib/features/panels/contracts/create-panel.ts';
import type { Comic } from '#lib/types/comic.ts';
import {
	type AiCredentials,
	AiGateway,
	IMAGE_SCHEMA,
	IMAGE_SIZE,
	TEXT_SCHEMA,
} from '../ai/ai-gateway';
import { ServerIds } from '../ids';
import {
	AiPanelSchema,
	CreateImageSchema,
	InitialComicSchema,
	readAnswer,
	StyleAnswerSchema,
} from './ai-output';
import {
	buildInitialMessages,
	buildPanelMessages,
	buildStyleDescriptionMessages,
} from './messages';
import { buildStyleImageMessages } from './image-messages';
import { asResult, toGenerationError } from './results';
import { pagesFromOutline } from './story';
import { createCoverImage, drawImage } from './images';

/**
 * The earlier comic's characters come first, exactly as given: the model may echo them
 * back changed, and the new comic keeps their looks (REQ-499-6). The characters it adds
 * follow, with ids the earlier comic doesn't have.
 */
function keepCharacters(
	previous: ReadonlyArray<CharacterPrompt>,
	generated: ReadonlyArray<CharacterPrompt>,
): Comic['characters'] {
	const known = new Set(previous.map(({ id }) => id));
	return [...previous, ...generated.filter(({ id }) => !known.has(id))].map((character) => ({
		...character,
		images: [],
	}));
}

export const createComic = Effect.fn('createComic')(function* (
	input: CreateComicInput,
	credentials: AiCredentials,
) {
	const gateway = yield* AiGateway;
	const ids = yield* ServerIds;
	// Only a custom style keeps its description; a preset comic never stores one (REQ-97-3).
	const ownStyle = input.style === 'custom' ? input.customStyle : undefined;
	const imageFormat = input.imageFormat ?? 'portrait';
	const output = yield* gateway
		.text(
			{
				schemaName: TEXT_SCHEMA.initComic,
				responseSchema: InitialComicSchema,
				messages: buildInitialMessages(
					input,
					input.style,
					ownStyle,
					input.globalInstructions,
					input.comicInstructions,
				),
				// A link is read by the model itself, so it can see the article (REQ-762-1).
				webSearch: input.url !== undefined,
			},
			credentials,
		)
		.pipe(Effect.mapError(toGenerationError));
	const initial = yield* readAnswer(InitialComicSchema, output);
	// Checked here, not in the schema: a stored comic may have no panels (REQ-762-2).
	if (initial.panels.length === 0) {
		return yield* new AiNoPanelsError({ code: 'ai_no_panels', message: 'the comic has no panels' });
	}
	// A quick strip keeps at most 4 panels, whatever the model returned (REQ-583).
	const panels =
		input.layout === 'strip' ? initial.panels.slice(0, STRIP_PANEL_MAX) : initial.panels;
	const withIds = yield* Effect.forEach(panels, (panel) =>
		Effect.map(ids.next, (id) => ({ ...panel, id })),
	);
	const comic: Comic = {
		id: yield* ids.next,
		title: initial.title,
		...(input.url !== undefined && { source: input.url }),
		...(input.story !== undefined && { story: input.story }),
		// The style the user chose wins over whatever the model echoes back.
		style: input.style,
		...(ownStyle !== undefined && { customStyle: ownStyle }),
		...(input.comicInstructions && { instructions: input.comicInstructions }),
		imageFormat,
		...(input.layout && { layout: input.layout }),
		characters: keepCharacters(input.previousCharacters ?? [], initial.characters),
		panels: withIds,
		...(input.outline !== undefined && {
			pages: pagesFromOutline(
				input.outline,
				withIds.map(({ id }) => id),
			),
		}),
	};
	// A quick strip has no cover: its panel images are made one request each (REQ-583).
	if (input.layout === 'strip') {
		return yield* asResult(CreateComicResultSchema, { comic });
	}
	// A comic's cover has the variants its format asks for (REQ-006, REQ-416-2).
	const { image, failedVariant } = yield* createCoverImage(
		{
			comic: toCoverPrompt(comic),
			instructions: '',
			imageFormat,
			...(ownStyle !== undefined && { customStyle: ownStyle }),
			...(input.globalInstructions !== undefined && {
				globalInstructions: input.globalInstructions,
			}),
			...(input.comicInstructions !== undefined && { comicInstructions: input.comicInstructions }),
		},
		credentials,
	);
	return yield* asResult(CreateComicResultSchema, {
		comic: { ...comic, cover: image },
		...(failedVariant && { failedVariant }),
	});
});

export const createPanel = Effect.fn('createPanel')(function* (
	input: CreatePanelInput,
	credentials: AiCredentials,
) {
	const gateway = yield* AiGateway;
	const output = yield* gateway
		.text(
			{
				schemaName: TEXT_SCHEMA.createPanel,
				responseSchema: AiPanelSchema,
				messages: buildPanelMessages(
					input.index,
					input.panels,
					input.globalInstructions,
					input.comicInstructions,
					input.instruction,
				),
			},
			credentials,
		)
		.pipe(Effect.mapError(toGenerationError));
	const panel = yield* readAnswer(AiPanelSchema, output);
	return yield* asResult(CreatePanelResultSchema, {
		comicId: input.comicId,
		index: input.index,
		panel,
	});
});

/**
 * A custom style from the user's few words: the model writes its name and description, then
 * draws one example picture of it. A picture that can't be made leaves the description
 * standing (REQ-602-6); a description outside 10 to 500 characters is no style (REQ-97-2).
 */
export const generateStyle = Effect.fn('generateStyle')(function* (
	input: GenerateStyleInput,
	credentials: AiCredentials,
) {
	const gateway = yield* AiGateway;
	const output = yield* gateway
		.text(
			{
				schemaName: TEXT_SCHEMA.styleDescription,
				responseSchema: StyleAnswerSchema,
				messages: buildStyleDescriptionMessages(input.words),
			},
			credentials,
		)
		.pipe(Effect.mapError(toGenerationError));
	const answer = yield* readAnswer(StyleAnswerSchema, output);
	const style = yield* asResult(GenerateStyleResultSchema, answer);
	const picture = yield* drawImage(
		{
			schemaName: IMAGE_SCHEMA,
			responseSchema: CreateImageSchema,
			messages: buildStyleImageMessages(style.description, input.globalInstructions),
			size: IMAGE_SIZE.landscape,
			imageUrls: [],
		},
		credentials,
	).pipe(
		Effect.map(({ src }) => src),
		Effect.catchTags({
			AiNoImageError: () => Effect.succeed(undefined),
			InvalidAiResponseError: () => Effect.succeed(undefined),
		}),
	);
	return { ...style, ...(picture !== undefined && { picture }) };
});
