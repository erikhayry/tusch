// The use cases that draw: a cover, a panel's image in each variant its format asks for, and the
// photos sent with it.
import { Effect, Option } from 'effect';
import { AiNoImageError } from '#lib/api/api-error.ts';
import {
	type CreateCoverImageInput,
	CreateCoverImageResultSchema,
} from '#lib/features/comics/contracts/create-cover-image.ts';
import {
	type CreatePanelImageInput,
	CreatePanelImageResultSchema,
} from '#lib/features/panels/contracts/create-panel-image.ts';
import {
	type UploadPhotoInput,
	UploadPhotoResultSchema,
} from '#lib/features/panels/contracts/upload-photo.ts';
import type { ImageFormat, ImageVariant } from '#lib/types/comic.ts';
import {
	type AiCredentials,
	AiGateway,
	type AiImageRequest,
	IMAGE_SCHEMA,
	IMAGE_SIZE,
} from '../ai/ai-gateway';
import { type CreateImage, CreateImageSchema, imageOf, readAnswer } from './ai-output';
import { buildCoverImageMessages, buildPanelImageMessages } from './image-messages';
import { asResult, toGenerationError } from './results';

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
export const drawImage = Effect.fn('drawImage')(function* (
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
	request: (variant: ImageVariant, reference: string | undefined) => AiImageRequest,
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
		const result = yield* Effect.result(drawImage(request(variant, reference), credentials));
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
	const { image, failedVariant } = yield* drawVariants(
		input.imageFormat ?? 'both',
		input.existingImage,
		(variant, reference) => ({
			schemaName: IMAGE_SCHEMA,
			responseSchema: CreateImageSchema,
			messages: [
				...buildCoverImageMessages({
					comic: input.comic,
					customStyle: input.customStyle,
					globalInstructions: input.globalInstructions,
					comicInstructions: input.comicInstructions,
					kids: input.kids,
					drawn: reference ? variant : undefined,
				}),
				`USER INSTRUCTION: ${input.instructions}`,
			],
			size: IMAGE_SIZE[variant],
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
	const { image, primary, failedVariant } = yield* drawVariants(
		input.imageFormat ?? 'both',
		input.existingImage,
		(variant, reference) => ({
			schemaName: IMAGE_SCHEMA,
			responseSchema: CreateImageSchema,
			messages: buildPanelImageMessages({
				panel: input.panel,
				characters: input.characters,
				characterReferences: references,
				instructions: input.instructions,
				globalInstructions: input.globalInstructions,
				style: input.style,
				customStyle: input.customStyle,
				comicInstructions: input.comicInstructions,
				kids: input.kids,
				drawn: reference ? variant : undefined,
			}),
			size: IMAGE_SIZE[variant],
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
