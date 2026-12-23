// Gemini's pictures and photos (#777, part 2 of #60) against a fake client that answers as its
// REST API does.
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';
import { CreateImageSchema, imageOf, readAnswer } from '../generation/ai-output';
import { type AiGatewayError, type AiImageRequest, IMAGE_SCHEMA, IMAGE_SIZE } from './ai-gateway';
import {
	apiError,
	credentials,
	failureOf,
	hasKey,
	type Json,
	json,
	type Reply,
	type Responder,
	type Seen,
	withGemini,
} from './gemini-fake';

/** The start of a file is all the gateway reads: its type and its size. */
const pngOf = (width: number, height: number) => {
	const bytes = Buffer.alloc(33);
	bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
	bytes.writeUInt32BE(width, 16);
	bytes.writeUInt32BE(height, 20);
	return bytes.toString('base64');
};
/** A JPEG with one table before its frame header, as real ones have. */
const jpegOf = (width: number, height: number) => {
	const frame = Buffer.from([0xff, 0xc0, 0, 8, 8, 0, 0, 0, 0, 0]);
	frame.writeUInt16BE(height, 5);
	frame.writeUInt16BE(width, 7);
	return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0, 4, 1, 1]), frame]).toString(
		'base64',
	);
};

const PICTURE = pngOf(848, 1264);
const DESCRIBED = {
	alt: 'A worker on a road',
	width: 1,
	height: 1,
	characters: [
		{
			id: 'worker',
			head: { x: 10, y: 10, width: 100, height: 100 },
			full: { x: 0, y: 0, width: 400, height: 800 },
			description: null,
		},
	],
};
const PHOTO = `data:image/webp;base64,${Buffer.from('RIFF a photo').toString('base64')}`;
const PHOTO_IDS = ['a1', 'b2', 'c3', 'd4'].map((name) => `files/${name}:image/webp`);

const answer = (parts: ReadonlyArray<Json>, finishReason = 'STOP') =>
	json({ candidates: [{ content: { role: 'model', parts }, finishReason }] });
const drawn = (data = PICTURE, mimeType = 'image/png') =>
	answer([{ text: 'Here it is.' }, { inlineData: { mimeType, data } }]);

const isDrawing = ({ url }: Seen) => url.pathname.includes(credentials.imageModel);

/** Draws with one model and describes with the other, as Gemini does. */
const draws =
	(
		picture: () => Reply = drawn,
		described: () => Reply = () => answer([{ text: JSON.stringify({ data: DESCRIBED }) }]),
	): Responder =>
	(seen) =>
		isDrawing(seen) ? picture() : described();

const request = (extra: Partial<AiImageRequest> = {}): AiImageRequest => ({
	schemaName: IMAGE_SCHEMA,
	responseSchema: CreateImageSchema,
	messages: ['Draw a worker.', 'In ink.'],
	size: IMAGE_SIZE.portrait,
	imageUrls: [],
	...extra,
});
const draw = (respond: Responder, extra?: Partial<AiImageRequest>) =>
	withGemini(respond, (gateway) => gateway.image(request(extra), credentials));

const partsOf = (seen: Seen | undefined) =>
	((seen?.body?.contents as ReadonlyArray<{ parts: ReadonlyArray<Json> }>)[0]?.parts ??
		[]) as ReadonlyArray<Json>;

describe('Gemini gateway images (#777)', () => {
	it.effect('a picture reaches the readers with its description and its real size', () =>
		Effect.gen(function* () {
			const { result, seen } = yield* draw(draws());
			assert.deepStrictEqual(imageOf(result), Option.some(PICTURE));
			assert.deepStrictEqual(yield* readAnswer(CreateImageSchema, result), {
				...DESCRIBED,
				width: 848,
				height: 1264,
			});
			assert.lengthOf(seen, 2);
			assert.isTrue(seen.every(hasKey));
			const [drawing, describing] = seen;
			assert.deepStrictEqual(partsOf(drawing), [{ text: 'Draw a worker.' }, { text: 'In ink.' }]);
			assert.include(describing?.url.pathname, `/models/${credentials.textModel}:generateContent`);
			assert.include(JSON.stringify(describing?.body), '848 pixels wide and 1264 high');
			assert.deepInclude(partsOf(describing), {
				inlineData: { mimeType: 'image/png', data: PICTURE },
			});
		}),
	);

	it.effect('reads the size of a JPEG too', () =>
		Effect.gen(function* () {
			const { result } = yield* draw(draws(() => drawn(jpegOf(1264, 848), 'image/jpeg')));
			const { width, height } = yield* readAnswer(CreateImageSchema, result);
			assert.deepStrictEqual([width, height], [1264, 848]);
		}),
	);

	for (const [size, aspectRatio] of [
		[IMAGE_SIZE.portrait, '2:3'],
		[IMAGE_SIZE.landscape, '3:2'],
	] as const) {
		it.effect(`REQ-103-2: ${size} is asked for as ${aspectRatio}`, () =>
			Effect.gen(function* () {
				const { seen } = yield* draw(draws(), { size });
				assert.deepInclude(seen[0]?.body?.generationConfig, { imageConfig: { aspectRatio } });
			}),
		);
	}

	it.effect('sends the reference images, by the type their bytes have', () =>
		Effect.gen(function* () {
			// The app calls every drawn picture WebP; this one is a PNG.
			const { seen } = yield* draw(draws(), {
				imageUrls: [`data:image/webp;base64,${PICTURE}`],
			});
			assert.deepStrictEqual(partsOf(seen[0]).slice(-1), [
				{ inlineData: { mimeType: 'image/png', data: PICTURE } },
			]);
		}),
	);

	it.effect('an answer with no image has none for the reader, so the server asks again', () =>
		Effect.gen(function* () {
			for (const reason of ['STOP', 'NO_IMAGE']) {
				const { result, seen } = yield* draw(
					draws(() => answer([{ text: 'I would rather not.' }], reason)),
				);
				assert.isTrue(Option.isNone(imageOf(result)));
				assert.lengthOf(seen, 1);
			}
		}),
	);

	it.effect('keeps the picture when its description fails once', () =>
		Effect.gen(function* () {
			let failed = false;
			const { result, seen } = yield* draw((entry) => {
				if (!isDrawing(entry) && !failed) {
					failed = true;
					return apiError(503, 'UNAVAILABLE');
				}
				return draws()(entry);
			});
			assert.isTrue(Option.isSome(imageOf(result)));
			assert.lengthOf(seen.filter(isDrawing), 1);
		}),
	);

	const failures: ReadonlyArray<readonly [string, () => Reply, AiGatewayError['kind']]> = [
		['a picture stopped for safety', () => answer([], 'IMAGE_SAFETY'), 'refused'],
		['a prohibited picture', () => answer([], 'IMAGE_PROHIBITED_CONTENT'), 'refused'],
		[
			'a blocked prompt',
			() => json({ promptFeedback: { blockReason: 'PROHIBITED_CONTENT' } }),
			'refused',
		],
		['a rate limit', () => apiError(429, 'RESOURCE_EXHAUSTED'), 'rate-limit'],
	];
	for (const [name, reply, kind] of failures) {
		it.effect(`${name} fails as ${kind}`, () =>
			Effect.gen(function* () {
				const { result } = yield* withGemini(draws(reply), (gateway) =>
					failureOf(gateway.image(request(), credentials)),
				);
				assert.strictEqual(result.kind, kind);
			}),
		);
	}
});

describe('Gemini gateway photos (#777)', () => {
	const ADDRESS = 'https://generativelanguage.googleapis.com/upload/v1beta/files?upload_id=1';
	const stores: Responder = ({ headers }) =>
		headers['x-goog-upload-command'] === 'start'
			? new Response(null, { headers: { 'x-goog-upload-url': ADDRESS } })
			: json({ file: { name: 'files/a1', mimeType: 'image/webp', state: 'ACTIVE' } });

	it.effect('REQ-354-8: stores a photo, and answers the id a request refers to it by', () =>
		Effect.gen(function* () {
			const { result, seen } = yield* withGemini(stores, (gateway) =>
				gateway.upload(PHOTO, credentials),
			);
			assert.strictEqual(result, PHOTO_IDS[0]);
			const [start, bytes] = seen;
			assert.isTrue(hasKey(start as Seen));
			assert.strictEqual(start?.headers['x-goog-upload-header-content-type'], 'image/webp');
			assert.strictEqual(bytes?.url.href, ADDRESS);
			assert.strictEqual(new TextDecoder().decode(bytes?.bytes), 'RIFF a photo');
		}),
	);

	it.effect('REQ-354-9: a request refers to four photos, and never holds one', () =>
		Effect.gen(function* () {
			const { seen } = yield* draw(draws(), { fileIds: PHOTO_IDS });
			assert.deepStrictEqual(
				partsOf(seen[0]).flatMap(({ fileData }) => (fileData ? [fileData] : [])),
				['a1', 'b2', 'c3', 'd4'].map((name) => ({
					mimeType: 'image/webp',
					fileUri: `https://generativelanguage.googleapis.com/v1beta/files/${name}`,
				})),
			);
		}),
	);

	it.effect('REQ-354-8: deletes a photo', () =>
		Effect.gen(function* () {
			const { seen } = yield* withGemini(
				() => json({}),
				(gateway) => gateway.deleteFile('files/a1:image/webp', credentials),
			);
			assert.strictEqual(seen[0]?.method, 'DELETE');
			assert.strictEqual(seen[0]?.url.pathname, '/v1beta/files/a1');
			assert.isTrue(hasKey(seen[0] as Seen));
		}),
	);

	it.effect('sends nothing for an id Gemini never gave', () =>
		Effect.gen(function* () {
			for (const id of ['files/../models/x:image/webp', 'file-openai', 'files/a1?x=1:image/webp']) {
				const deleted = yield* withGemini(
					() => json({}),
					(gateway) => failureOf(gateway.deleteFile(id, credentials)),
				);
				const used = yield* withGemini(draws(), (gateway) =>
					failureOf(gateway.image(request({ fileIds: [id] }), credentials)),
				);
				assert.strictEqual(deleted.result.kind, 'upstream');
				assert.strictEqual(used.result.kind, 'upstream');
				assert.lengthOf([...deleted.seen, ...used.seen], 0);
			}
		}),
	);

	it.effect('a failed upload or delete fails as any other call', () =>
		Effect.gen(function* () {
			const upload = yield* withGemini(
				() => apiError(403, 'PERMISSION_DENIED'),
				(gateway) => failureOf(gateway.upload(PHOTO, credentials)),
			);
			const noAddress = yield* withGemini(
				() => json({}),
				(gateway) => failureOf(gateway.upload(PHOTO, credentials)),
			);
			const deleted = yield* withGemini(
				() => apiError(429, 'RESOURCE_EXHAUSTED'),
				(gateway) => failureOf(gateway.deleteFile('files/a1:image/webp', credentials)),
			);
			assert.deepStrictEqual(
				[upload, noAddress, deleted].map(({ result }) => result.kind),
				['permission', 'upstream', 'rate-limit'],
			);
		}),
	);
});
