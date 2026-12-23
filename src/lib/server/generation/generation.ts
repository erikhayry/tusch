// The generation use cases behind the API: each builds its prompt, asks the gateway, and
// reads the answer into its contract's result. Provider failures become API errors here,
// in one place (`toApiError`).
import { Effect, Option, Schema } from 'effect';
import {
	AiNoImageError,
	AiNoPanelsError,
	AiRefusedError,
	InvalidAiResponseError,
	ProviderAuthError,
	ProviderError,
	ProviderPermissionError,
	RateLimitedError,
} from '#lib/api/api-error.ts';
import {
	type CreateComicInput,
	CreateComicResultSchema,
	STRIP_PANEL_MAX,
} from '#lib/features/comics/contracts/create-comic.ts';
import {
	type CreateCoverImageInput,
	CreateCoverImageResultSchema,
	toCoverPrompt,
} from '#lib/features/comics/contracts/create-cover-image.ts';
import type { CharacterPrompt } from '#lib/features/comics/contracts/prompts.ts';
import {
	type GenerateStyleInput,
	GenerateStyleResultSchema,
} from '#lib/features/comics/contracts/generate-style.ts';
import {
	type CreatePanelImageInput,
	CreatePanelImageResultSchema,
} from '#lib/features/panels/contracts/create-panel-image.ts';
import { askable } from '#lib/features/comics/contracts/questions.ts';
import {
	type StoryCheckInput,
	type StoryCheckResult,
	storyChecks,
} from '#lib/features/comics/contracts/story-check.ts';
import {
	type TextSuggestionsInput,
	type TextSuggestionsResult,
	textSuggestions,
} from '#lib/features/panels/contracts/text-suggestions.ts';
import {
	OUTLINE_LAYOUTS,
	outlineOf,
	type StoryOutline,
	type StoryOutlineResult,
} from '#lib/features/comics/contracts/story-outline.ts';
import {
	type StoryQuestionsResult,
	StoryQuestionsResultSchema,
} from '#lib/features/comics/contracts/story-questions.ts';
import {
	type PanelQuestionsInput,
	type PanelQuestionsResult,
	PanelQuestionsResultSchema,
} from '#lib/features/panels/contracts/panel-questions.ts';
import {
	type PanelReviewInput,
	type PanelReviewResult,
	PanelReviewResultSchema,
	reportable,
} from '#lib/features/panels/contracts/panel-review.ts';
import {
	type FixCharacterCropInput,
	FixCharacterCropResultSchema,
} from '#lib/features/panels/contracts/fix-character-crop.ts';
import {
	type CreatePanelInput,
	CreatePanelResultSchema,
} from '#lib/features/panels/contracts/create-panel.ts';
import {
	type UploadPhotoInput,
	UploadPhotoResultSchema,
} from '#lib/features/panels/contracts/upload-photo.ts';
import {
	type Comic,
	type ComicPage,
	CharacterBoxesSchema,
	type ImageFormat,
	type ImageVariant,
} from '#lib/types/comic.ts';
import {
	type AiCredentials,
	AiGateway,
	type AiGatewayError,
	type AiImageRequest,
	IMAGE_SCHEMA,
	IMAGE_SIZE,
	TEXT_SCHEMA,
} from '../ai/ai-gateway';
import { ServerIds } from '../ids';
import {
	AiPanelSchema,
	type CreateImage,
	CreateImageSchema,
	imageOf,
	InitialComicSchema,
	OutlineAnswerSchema,
	StoryCheckAnswerSchema,
	readAnswer,
	StyleAnswerSchema,
	TextSuggestionsAnswerSchema,
} from './ai-output';
import {
	buildCoverImageMessages,
	buildFixCharacterCropMessages,
	buildInitialMessages,
	buildPanelImageMessages,
	buildPanelMessages,
	buildPanelQuestionsMessages,
	buildStoryQuestionsMessages,
	buildStoryCheckMessages,
	buildStoryOutlineMessages,
	buildTextSuggestionsMessages,
	buildPanelReviewMessages,
	buildStyleDescriptionMessages,
	buildStyleImageMessages,
} from './messages';

/** The one place a provider failure becomes what the API answers. */
export function toApiError({ kind, message }: AiGatewayError) {
	switch (kind) {
		case 'auth':
			return new ProviderAuthError({ code: 'provider_auth', message });
		case 'permission':
			return new ProviderPermissionError({ code: 'provider_permission', message });
		case 'rate-limit':
			return new RateLimitedError({ code: 'rate_limited', message });
		default:
			return new ProviderError({ code: 'provider_error', message });
	}
}

/** A generation request may also be refused by the provider's safety system (#756). */
const toGenerationError = (error: AiGatewayError) =>
	error.kind === 'refused'
		? new AiRefusedError({ code: 'content_refused', message: error.message })
		: toApiError(error);

const invalid = (message: string) =>
	new InvalidAiResponseError({ code: 'invalid_ai_response', message });

/** A result that doesn't fit its contract is the provider's answer at fault, not the request. */
const asResult = <A, I>(schema: Schema.Codec<A, I>, value: unknown) =>
	Schema.decodeUnknownEffect(schema)(value).pipe(
		Effect.mapError(() => invalid('the answer does not make a valid result')),
	);

/** The variants a format asks for, portrait first: the landscape one is drawn from it. */
const VARIANTS: Record<ImageFormat, ReadonlyArray<ImageVariant>> = {
	both: ['portrait', 'landscape'],
	portrait: ['portrait'],
	landscape: ['landscape'],
};

/**
 * The model sometimes answers without an image even when the tool is forced, and a second
 * request usually works, so an image request gets one retry (REQ-185-1).
 */
const drawImage = Effect.fn('drawImage')(function* (
	request: AiImageRequest,
	credentials: AiCredentials,
) {
	const gateway = yield* AiGateway;
	for (let attempt = 0; attempt < 2; attempt++) {
		const output = yield* gateway
			.image(request, credentials)
			.pipe(Effect.mapError(toGenerationError));
		const src = imageOf(output);
		if (Option.isSome(src)) {
			const data = yield* readAnswer(CreateImageSchema, output);
			return { src: src.value, data };
		}
	}
	return yield* new AiNoImageError({ code: 'ai_no_image', message: 'the response has no image' });
});

type Drawn = { readonly src: string; readonly data: CreateImage };

const asAsset = ({ src, data }: Drawn) => ({
	src,
	width: data.width,
	height: data.height,
	characters: data.characters.map(({ id, head, full }) => ({ id, head, full })),
});

/**
 * One request per variant. A failed variant doesn't stop the other (REQ-103-3), and the
 * landscape one is drawn from the portrait one so the two match; when only one is made,
 * `existingImage` (the other variant) is its reference (REQ-279-1).
 */
const drawVariants = Effect.fn('drawVariants')(function* (
	format: ImageFormat,
	existingImage: string | undefined,
	request: (size: AiImageRequest['size'], reference: string | undefined) => AiImageRequest,
	credentials: AiCredentials,
) {
	const drawn: Partial<Record<ImageVariant, Drawn>> = {};
	const failures: { variant: ImageVariant; error: Effect.Error<ReturnType<typeof drawImage>> }[] =
		[];
	for (const variant of VARIANTS[format]) {
		const reference =
			variant === 'landscape' && drawn.portrait
				? `data:image/webp;base64,${drawn.portrait.src}`
				: existingImage;
		const result = yield* Effect.result(
			drawImage(request(IMAGE_SIZE[variant], reference), credentials),
		);
		if (result._tag === 'Success') {
			drawn[variant] = result.success;
		} else {
			failures.push({ variant, error: result.failure });
		}
	}
	const primary = drawn.portrait ?? drawn.landscape;
	const [firstFailure] = failures;
	if (!primary) {
		// Nothing to save: answer with the first failure, as a single request would.
		if (firstFailure) {
			return yield* firstFailure.error;
		}
		return yield* new AiNoImageError({ code: 'ai_no_image', message: 'no image was requested' });
	}
	return {
		image: {
			alt: primary.data.alt,
			...(drawn.portrait && { portrait: asAsset(drawn.portrait) }),
			...(drawn.landscape && { landscape: asAsset(drawn.landscape) }),
		},
		primary,
		...(firstFailure && { failedVariant: firstFailure.variant }),
	};
});

export const createCoverImage = Effect.fn('createCoverImage')(function* (
	input: CreateCoverImageInput,
	credentials: AiCredentials,
) {
	const messages = [
		...buildCoverImageMessages({
			comic: input.comic,
			customStyle: input.customStyle,
			globalInstructions: input.globalInstructions,
			comicInstructions: input.comicInstructions,
			kids: input.kids,
		}),
		`USER INSTRUCTION: ${input.instructions}`,
	];
	const { image, failedVariant } = yield* drawVariants(
		input.imageFormat ?? 'both',
		input.existingImage,
		(size, reference) => ({
			schemaName: IMAGE_SCHEMA,
			responseSchema: CreateImageSchema,
			messages,
			size,
			imageUrls: [
				...(input.includeImage && input.image ? [input.image] : []),
				...(reference ? [reference] : []),
			],
		}),
		credentials,
	);
	return yield* asResult(CreateCoverImageResultSchema, {
		comicId: input.comic.id,
		image,
		...(failedVariant && { failedVariant }),
	});
});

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

/** A photo is stored at the provider for these requests only, so it goes once they are done (REQ-354-8). */
export const uploadPhoto = Effect.fn('uploadPhoto')(function* (
	input: UploadPhotoInput,
	credentials: AiCredentials,
) {
	const gateway = yield* AiGateway;
	const fileId = yield* gateway
		.upload(input.photo, credentials)
		.pipe(Effect.mapError(toGenerationError));
	return yield* asResult(UploadPhotoResultSchema, { fileId });
});

export const createPanelImage = Effect.fn('createPanelImage')(function* (
	input: CreatePanelImageInput,
	credentials: AiCredentials,
) {
	const gateway = yield* AiGateway;
	const references = input.characterReferences ?? [];
	const photoIds = input.photoIds ?? [];
	const messages = buildPanelImageMessages({
		panel: input.panel,
		characters: input.characters,
		characterReferences: references,
		instructions: input.instructions,
		globalInstructions: input.globalInstructions,
		style: input.style,
		customStyle: input.customStyle,
		comicInstructions: input.comicInstructions,
		kids: input.kids,
	});
	const { image, primary, failedVariant } = yield* drawVariants(
		input.imageFormat ?? 'both',
		input.existingImage,
		(size, reference) => ({
			schemaName: IMAGE_SCHEMA,
			responseSchema: CreateImageSchema,
			messages,
			size,
			imageUrls: [
				...(input.includeImage && input.image ? [input.image] : []),
				...references.map(({ image: url }) => url),
				...(input.photoImage ? [input.photoImage] : []),
				...(reference ? [reference] : []),
			],
			fileIds: photoIds,
		}),
		credentials,
	).pipe(
		// Both variants are done, or failed, before the photos go (REQ-354-8). A photo the delete
		// misses expires at the provider anyway, so its failure is not an error here.
		Effect.ensuring(
			Effect.forEach(
				photoIds,
				(fileId) => gateway.deleteFile(fileId, credentials).pipe(Effect.ignore),
				{ discard: true },
			),
		),
	);
	// Without an instruction nothing can change a look, so the looks are left alone (REQ-412-4).
	const characterLooks =
		input.instructions.trim() === ''
			? []
			: primary.data.characters.flatMap(({ id, description }) =>
					description ? [{ id, description }] : [],
				);
	return yield* asResult(CreatePanelImageResultSchema, {
		panelId: input.panel.id,
		comicId: input.comicId,
		image,
		...(failedVariant && { failedVariant }),
		characterLooks,
	});
});

const NOTHING_TO_ASK: PanelQuestionsResult = { plan: '', questions: [] };

/**
 * The questions before a drawing (#880). An answer that can't be read counts as nothing to
 * ask, never as an error: the empty plan tells the box that the brief couldn't be read (#980).
 */
export const askPanelQuestions = Effect.fn('askPanelQuestions')(function* (
	input: PanelQuestionsInput,
	credentials: AiCredentials,
) {
	const gateway = yield* AiGateway;
	const output = yield* gateway
		.text(
			{
				schemaName: TEXT_SCHEMA.panelQuestions,
				responseSchema: PanelQuestionsResultSchema,
				messages: buildPanelQuestionsMessages(input),
				...(input.image !== undefined && { imageUrls: [input.image] }),
			},
			credentials,
		)
		.pipe(Effect.mapError(toGenerationError));
	const { plan, questions } = yield* readAnswer(PanelQuestionsResultSchema, output).pipe(
		Effect.orElseSucceed(() => NOTHING_TO_ASK),
	);
	// Before a landscape only the framing is open, and it is asked about once (#882).
	return { plan, questions: askable(questions).slice(0, input.framing ? 1 : undefined) };
});

const NO_STORY_QUESTIONS: StoryQuestionsResult = { found: '', questions: [] };

/**
 * The questions before a comic is written (#884): the model reads the source, a link by
 * itself as when it writes, and asks about the story. An answer that can't be read counts as
 * nothing to ask, never as a failure the user sees.
 */
export const askStoryQuestions = Effect.fn('askStoryQuestions')(function* (
	input: CreateComicInput,
	credentials: AiCredentials,
) {
	const gateway = yield* AiGateway;
	const output = yield* gateway
		.text(
			{
				schemaName: TEXT_SCHEMA.storyQuestions,
				responseSchema: StoryQuestionsResultSchema,
				messages: buildStoryQuestionsMessages(input),
				webSearch: input.url !== undefined,
			},
			credentials,
		)
		.pipe(Effect.mapError(toGenerationError));
	const { found, questions } = yield* readAnswer(StoryQuestionsResultSchema, output).pipe(
		Effect.orElseSucceed(() => NO_STORY_QUESTIONS),
	);
	return { found, questions: askable(questions) };
});

/**
 * The outline before a comic is written (#885): one line per page with its number of panels.
 * An answer that can't be read is no outline, never a failure the user sees.
 */
export const outlineStory = Effect.fn('outlineStory')(function* (
	input: CreateComicInput,
	credentials: AiCredentials,
) {
	const gateway = yield* AiGateway;
	const output = yield* gateway
		.text(
			{
				schemaName: TEXT_SCHEMA.storyOutline,
				responseSchema: OutlineAnswerSchema,
				messages: buildStoryOutlineMessages(input),
				webSearch: input.url !== undefined,
			},
			credentials,
		)
		.pipe(Effect.mapError(toGenerationError));
	const { pages } = yield* readAnswer(OutlineAnswerSchema, output).pipe(
		Effect.orElseSucceed(() => ({ pages: [] })),
	);
	return { pages: outlineOf(pages) } satisfies StoryOutlineResult;
});

/**
 * The pages an outline gives a comic (#885): each page's layout by its count, filled with the
 * panels in order. Panels the model wrote beyond the outline get a page each, and a page it
 * wrote too few for keeps empty places.
 */
const pagesFromOutline = (outline: StoryOutline, panelIds: ReadonlyArray<string>): ComicPage[] => {
	let next = 0;
	const pages = outline.map(({ panels }): ComicPage => {
		const slots = Array.from({ length: panels }, (_, at) => panelIds[next + at] ?? null);
		next += panels;
		return { layout: OUTLINE_LAYOUTS[panels], slots, side: [] };
	});
	return [
		...pages.filter(({ slots }) => slots.some((id) => id !== null)),
		...panelIds.slice(next).map((id): ComicPage => ({ layout: 'one', slots: [id], side: [] })),
	];
};

/**
 * The check after a comic is written (#886): the model reads its panels and points out what a
 * reader would notice, each with one panel's new text. An answer that can't be read counts
 * as nothing to report, never as a failure the user sees.
 */
export const checkStory = Effect.fn('checkStory')(function* (
	input: StoryCheckInput,
	credentials: AiCredentials,
) {
	const gateway = yield* AiGateway;
	const output = yield* gateway
		.text(
			{
				schemaName: TEXT_SCHEMA.storyCheck,
				responseSchema: StoryCheckAnswerSchema,
				messages: buildStoryCheckMessages(input),
			},
			credentials,
		)
		.pipe(Effect.mapError(toGenerationError));
	const { checks } = yield* readAnswer(StoryCheckAnswerSchema, output).pipe(
		Effect.orElseSucceed(() => ({ checks: [] })),
	);
	return { checks: storyChecks(checks, input) } satisfies StoryCheckResult;
});

/**
 * Other ways to say a caption, a line or a scene (#887). An answer that can't be read counts
 * as no suggestions, never as a failure the user sees.
 */
export const suggestTexts = Effect.fn('suggestTexts')(function* (
	input: TextSuggestionsInput,
	credentials: AiCredentials,
) {
	const gateway = yield* AiGateway;
	const output = yield* gateway
		.text(
			{
				schemaName: TEXT_SCHEMA.textSuggestions,
				responseSchema: TextSuggestionsAnswerSchema,
				messages: buildTextSuggestionsMessages(input),
			},
			credentials,
		)
		.pipe(Effect.mapError(toGenerationError));
	const { suggestions } = yield* readAnswer(TextSuggestionsAnswerSchema, output).pipe(
		Effect.orElseSucceed(() => ({ suggestions: [] })),
	);
	return {
		suggestions: textSuggestions(suggestions, input.text),
	} satisfies TextSuggestionsResult;
});

const NOTHING_TO_REPORT: PanelReviewResult = { checks: [] };

/**
 * The check after a drawing (#881): the model looks at the new image against its brief. An
 * answer that can't be read counts as nothing to report, never as a failure the user sees.
 */
export const reviewPanelImage = Effect.fn('reviewPanelImage')(function* (
	input: PanelReviewInput,
	credentials: AiCredentials,
) {
	const gateway = yield* AiGateway;
	const output = yield* gateway
		.text(
			{
				schemaName: TEXT_SCHEMA.panelReview,
				responseSchema: PanelReviewResultSchema,
				messages: buildPanelReviewMessages({
					...input,
					fromPortrait: input.portrait !== undefined,
				}),
				imageUrls: [input.image, ...(input.portrait === undefined ? [] : [input.portrait])],
			},
			credentials,
		)
		.pipe(Effect.mapError(toGenerationError));
	const { checks } = yield* readAnswer(PanelReviewResultSchema, output).pipe(
		Effect.orElseSucceed(() => NOTHING_TO_REPORT),
	);
	return { checks: reportable(checks) };
});

type Box = {
	readonly x: number;
	readonly y: number;
	readonly width: number;
	readonly height: number;
};

/**
 * The crop is cut from the image in the browser, so a box outside the picture would give an
 * empty or shifted crop. Whole pixels only, like the stored sizes.
 */
const isInsideImage = (box: Box, width: number, height: number) =>
	[box.x, box.y, box.width, box.height].every(Number.isInteger) &&
	box.x >= 0 &&
	box.y >= 0 &&
	box.width > 0 &&
	box.height > 0 &&
	box.x + box.width <= width &&
	box.y + box.height <= height;

/** Asks for new boxes only; the browser crops its stored panel image (REQ-219-1). */
export const fixCharacterCrop = Effect.fn('fixCharacterCrop')(function* (
	input: FixCharacterCropInput,
	credentials: AiCredentials,
) {
	const gateway = yield* AiGateway;
	const output = yield* gateway
		.text(
			{
				schemaName: TEXT_SCHEMA.fixCharacterCrop,
				responseSchema: CharacterBoxesSchema,
				messages: buildFixCharacterCropMessages(input),
				imageUrls: [input.image],
			},
			credentials,
		)
		.pipe(Effect.mapError(toGenerationError));
	const boxes = yield* readAnswer(CharacterBoxesSchema, output);
	if (
		!isInsideImage(boxes.head, input.width, input.height) ||
		!isInsideImage(boxes.full, input.width, input.height)
	) {
		return yield* invalid('the boxes lie outside the image');
	}
	return yield* asResult(FixCharacterCropResultSchema, boxes);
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
