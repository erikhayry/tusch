// Drawing with Gemini takes two calls. Its image models answer with a picture and can't also fill
// in a response schema, so the text model then looks at the picture and writes what the readers
// need of it: its description and where each character is.
import { Effect, Schema } from 'effect';
import type { HttpClient } from 'effect/http';
import {
	type AiCredentials,
	type AiImageRequest,
	IMAGE_SIZE,
	type ImageSize,
	type OpenAiOutput,
} from './ai-gateway';
import { answerIn, generate, generateText, imagePart, imageParts, messageOf } from './gemini-http';
import { sizeOfImage } from './gemini-image-bytes';
import { geminiJsonSchema } from './gemini-json-schema';
import { photoParts } from './gemini-photos';

/** Gemini takes a shape, not a size in pixels: the ones `IMAGE_SIZE` has (REQ-103-2). */
const ASPECT_RATIO: Record<ImageSize, string> = {
	[IMAGE_SIZE.portrait]: '2:3',
	[IMAGE_SIZE.landscape]: '3:2',
};

const DescribedSchema = Schema.fromJsonString(
	Schema.Struct({ data: Schema.Record(Schema.String, Schema.Unknown) }),
);

/** The answer with the picture's real size in it, which the boxes are measured against. */
const withSize = (text: string, size: { width: number; height: number } | undefined) =>
	size === undefined
		? Effect.succeed(text)
		: Schema.decodeUnknownEffect(DescribedSchema)(text).pipe(
				Effect.map(({ data }) => JSON.stringify({ data: { ...data, ...size } })),
				// The readers say what is wrong with an answer they can't read.
				Effect.orElseSucceed(() => text),
			);

export const drawImage = (
	http: HttpClient.HttpClient,
	{ schemaName, responseSchema, messages, imageUrls, fileIds = [], size }: AiImageRequest,
	{ apiKey, imageModel, textModel }: AiCredentials,
) =>
	Effect.gen(function* () {
		const photos = yield* photoParts(fileIds);
		const references = [...imageParts(imageUrls), ...photos];
		const drawn = yield* generate(http, apiKey, imageModel, {
			contents: [
				{
					role: 'user',
					// Not every image model takes a system instruction, so the messages are the request.
					parts: [
						...messages.map((text) => ({ text })),
						...(references.length > 0
							? [{ text: 'Use attached images as reference to user instruction' }, ...references]
							: []),
					],
				},
			],
			generationConfig: {
				responseModalities: ['TEXT', 'IMAGE'],
				imageConfig: { aspectRatio: ASPECT_RATIO[size] },
			},
		});
		const picture = drawn.find(({ inlineData }) => inlineData?.mimeType.startsWith('image/'));
		if (picture?.inlineData === undefined) {
			// No image is an answer, as OpenAI's is: the server asks once more (REQ-185-1).
			return messageOf(drawn.map(({ text }) => text ?? '').join(''));
		}
		const { mimeType, data } = picture.inlineData;
		const pixels = sizeOfImage(data);
		const measured = pixels ? ` It is ${pixels.width} pixels wide and ${pixels.height} high.` : '';
		const described = yield* generateText(http, apiKey, textModel, {
			systemInstruction: { parts: messages.map((text) => ({ text })) },
			contents: [
				{
					role: 'user',
					parts: [
						{
							text: `The attached image was drawn for these instructions.${measured} Answer about it as instructed. Boxes are pixels of the attached image, origin at the top left.`,
						},
						imagePart(mimeType, data),
					],
				},
			],
			generationConfig: answerIn(geminiJsonSchema(schemaName, responseSchema)),
		}).pipe(
			// The picture is paid for already: one failed reading of it isn't worth losing it.
			Effect.retry({ times: 1 }),
		);
		const answer = messageOf(yield* withSize(described, pixels));
		return {
			output: [...answer.output, { type: 'image_generation_call', result: data }],
		} satisfies OpenAiOutput;
	});
