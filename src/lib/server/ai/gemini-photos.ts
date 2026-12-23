// The photos attached to a panel image (REQ-551), kept in Gemini's Files API for as long as the
// requests that use them. Gemini deletes what is left after 48 hours.
import { Effect, Schema } from 'effect';
import { type HttpClient, HttpClientRequest } from 'effect/http';
import { BASE_URL, gatewayError, type Part, readJson, send, withKey } from './gemini-http';

const UPLOAD_URL = 'https://generativelanguage.googleapis.com/upload/v1beta/files';
const UPLOAD_AT_HEADER = 'x-goog-upload-url';
const PHOTO = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/s;

const StoredSchema = Schema.Struct({
	file: Schema.Struct({ name: Schema.String, mimeType: Schema.optionalKey(Schema.String) }),
});

/**
 * The id of a stored photo: its name in the Files API and its type, which a request needs as
 * well. It comes back from the browser and goes into an address, so nothing else is let in.
 */
const PHOTO_ID = /^(files\/[a-z0-9-]{1,40}):(image\/[a-z0-9.+-]+)$/;

const readId = Effect.fn('readId')(function* (fileId: string) {
	const [, name, mimeType] = PHOTO_ID.exec(fileId) ?? [];
	if (name === undefined || mimeType === undefined) {
		return yield* gatewayError('upstream', 'A photo id is not one Gemini gave');
	}
	return { url: new URL(`${BASE_URL}/${name}`), mimeType };
});

/** Stores a photo, a data URL: Gemini first gives an address, which then takes the bytes. */
export const uploadPhoto = (http: HttpClient.HttpClient, photo: string, apiKey: string) =>
	Effect.gen(function* () {
		const [, mimeType, base64] = PHOTO.exec(photo) ?? [];
		if (mimeType === undefined || base64 === undefined) {
			return yield* gatewayError('upstream', 'photo is not base64');
		}
		const bytes = yield* Schema.decodeUnknownEffect(Schema.Uint8ArrayFromBase64)(base64).pipe(
			Effect.mapError(() => gatewayError('upstream', 'photo is not base64')),
		);
		const started = yield* send(
			http,
			withKey(HttpClientRequest.post(UPLOAD_URL), apiKey).pipe(
				HttpClientRequest.setHeaders({
					'x-goog-upload-protocol': 'resumable',
					'x-goog-upload-command': 'start',
					'x-goog-upload-header-content-length': String(bytes.length),
					'x-goog-upload-header-content-type': mimeType,
				}),
				HttpClientRequest.bodyJsonUnsafe({ file: { displayName: 'photo' } }),
			),
		);
		const address = started.headers[UPLOAD_AT_HEADER];
		if (address === undefined) {
			return yield* gatewayError('upstream', 'Gemini gave no address for a photo');
		}
		const { file } = yield* send(
			http,
			HttpClientRequest.post(address).pipe(
				HttpClientRequest.setHeaders({
					'x-goog-upload-offset': '0',
					'x-goog-upload-command': 'upload, finalize',
				}),
				HttpClientRequest.bodyUint8Array(bytes, mimeType),
			),
		).pipe(Effect.flatMap(readJson(StoredSchema)));
		return `${file.name}:${file.mimeType ?? mimeType}`;
	});

export const deletePhoto = (http: HttpClient.HttpClient, fileId: string, apiKey: string) =>
	readId(fileId).pipe(
		Effect.flatMap(({ url }) => send(http, withKey(HttpClientRequest.delete(url), apiKey))),
		Effect.asVoid,
	);

/** Stored photos, as an image request refers to them: never the photos themselves. */
export const photoParts = (fileIds: ReadonlyArray<string>) =>
	Effect.forEach(fileIds, (fileId) =>
		readId(fileId).pipe(
			Effect.map(({ url, mimeType }): Part => ({ fileData: { mimeType, fileUri: url.href } })),
		),
	);
