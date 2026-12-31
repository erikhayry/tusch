// The AI gateway E2E runs against (`PLAYWRIGHT_TEST=true`): canned answers, and failures
// driven by markers in what a request sends (docs/rules/testing.md, "AI is always mocked").
// Markers are read per request, never from shared state: scenarios run in parallel.
import { Effect, Layer, Ref } from 'effect';
import { OPENAI_PROVIDER } from '#lib/features/settings/contracts/provider.ts';
import {
	type AiCredentials,
	AiGateway,
	AiGatewayError,
	type AiImageRequest,
	type AiTextRequest,
	IMAGE_SIZE,
	type OpenAiOutput,
	TEXT_SCHEMA,
} from './ai-gateway';
import {
	CANNED_COMIC_TITLE,
	createComicResponse,
	createPanelResponse,
	createStyleResponse,
	morePanelsResponse,
	INVALID_TEXT_RESPONSE,
	MOCK_GOOGLE_MODELS,
	MOCK_MODELS,
} from './mock/responses';
import {
	CREATE_COVER_IMAGE_RESPONSE,
	CREATE_PANEL_IMAGE_RESPONSE,
	createLandscapeImageResponse,
	createPanelImageResponse,
	IMAGE_WITHOUT_IMAGE_RESPONSE,
} from './mock/image-responses';
import {
	NO_QUESTIONS_RESPONSE,
	NO_STORY_QUESTIONS_RESPONSE,
	NO_OUTLINE_RESPONSE,
	NO_STORY_CHECK_RESPONSE,
	NO_TEXT_SUGGESTIONS_RESPONSE,
	ONE_STORY_CHECK_RESPONSE,
	OUTLINE_RESPONSE,
	STORY_CHECK_RESPONSE,
	TEXT_SUGGESTIONS_RESPONSE,
	STORY_QUESTIONS_RESPONSE,
	FRAMING_QUESTION_RESPONSE,
	NO_REVIEW_RESPONSE,
	PANEL_QUESTIONS_RESPONSE,
	REVIEW_MISS_RESPONSE,
	REVIEW_RIGHT_RESPONSE,
} from './mock/assistant-responses';
import { strictTextFormat } from './strict-text-format';
import {
	COVER_CLEAR_AREA_RULE,
	PANEL_CLEAR_AREAS_RULE,
	KIDS_SAFE_RULE,
	LOOK_UPDATE_RULE,
	SOURCE_URL_PREFIX,
} from '../generation/message-rules';
import {
	COVER_IMAGE,
	OTHER_SHAPE_KEEP,
	OTHER_SHAPE_PREFIX,
	STYLE_IMAGE_WHAT,
} from '../generation/image-messages';
import { EARLIER_CHARACTERS_PREFIX } from '../generation/comic-context';
import { STYLE_WORDS_PREFIX } from '../generation/messages';
import {
	ASK,
	EMPTY_TITLE,
	FRAME,
	FRAMING_REQUEST,
	INVALID_CROP,
	INVALID_TEXT,
	MISS,
	MOCK_FAILURES,
	NO_IMAGE,
	NO_IMAGE_ONCE,
	NO_PANELS,
	NO_SUGGESTIONS,
	NO_VARIANT_IMAGE,
	ONE_STORY_CHECK,
	OUTLINE,
	REVIEW,
	STORY_CHECK,
	fail,
} from './mock/markers';
import {
	type Box,
	DEFAULT_BOXES,
	cannedCharacters,
	charactersOnLine,
	currentBoxes,
	hasSoundStyle,
	requestedCharacterCount,
	requestedPanelCount,
	shrink,
} from './mock/read-request';

/** A key containing this is one either provider rejects (testing.md, "AI is always mocked"). */
const INVALID_KEY = 'invalid';

/**
 * Google serves only its own models, so an answer proves the provider and its models both
 * reached the server (#60). OpenAI's aren't checked: scripts name what they like.
 */
const serves = ({ provider, textModel, imageModel }: AiCredentials) =>
	provider === OPENAI_PROVIDER ||
	(textModel === MOCK_GOOGLE_MODELS[0] && imageModel === MOCK_GOOGLE_MODELS[1])
		? Effect.void
		: Effect.fail(new AiGatewayError(MOCK_FAILURES.upstream));

const answer = (data: unknown): OpenAiOutput => ({
	output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ data }) }] }],
});

function fixCropAnswer(messages: ReadonlyArray<string>, apiKey: string): OpenAiOutput {
	if ([apiKey, ...messages].join('\n').includes(INVALID_CROP)) {
		const outside: Box = { x: 5000, y: 5000, width: 100, height: 100 };
		return answer({ head: outside, full: outside });
	}
	const boxes = currentBoxes(messages) ?? DEFAULT_BOXES;
	return answer({ head: shrink(boxes.head), full: shrink(boxes.full) });
}

/**
 * A link the model can't open makes no panels (REQ-762-1): a create-comic request with a
 * source line but without web search gets none, so the link scenarios prove the flag.
 */
const cannotReadSource = ({ messages, webSearch }: AiTextRequest) =>
	webSearch !== true && messages.some((message) => message.startsWith(SOURCE_URL_PREFIX));

interface Asked {
	readonly text: string;
	readonly request: AiTextRequest;
}

/** What each kind of text request is answered with; words in the request pick the canned answer. */
const TEXT_ANSWERS: Partial<Record<AiTextRequest['schemaName'], (asked: Asked) => OpenAiOutput>> = {
	[TEXT_SCHEMA.styleDescription]: ({ request: { messages } }) => {
		const words = messages.find((message) => message.startsWith(STYLE_WORDS_PREFIX));
		return createStyleResponse(words?.slice(STYLE_WORDS_PREFIX.length) ?? '');
	},
	[TEXT_SCHEMA.initComic]: ({ text, request }) =>
		createComicResponse(
			text.includes(EMPTY_TITLE) ? '' : CANNED_COMIC_TITLE,
			text.includes(NO_PANELS) || cannotReadSource(request)
				? 0
				: requestedPanelCount(request.messages),
			requestedCharacterCount(text),
			charactersOnLine(request.messages, EARLIER_CHARACTERS_PREFIX) ?? [],
		),
	[TEXT_SCHEMA.morePanels]: ({ text, request }) =>
		morePanelsResponse(
			text.includes(NO_PANELS) || cannotReadSource(request)
				? 0
				: (requestedPanelCount(request.messages) ?? 0),
		),
	[TEXT_SCHEMA.storyQuestions]: ({ text }) =>
		text.includes(ASK) ? STORY_QUESTIONS_RESPONSE : NO_STORY_QUESTIONS_RESPONSE,
	[TEXT_SCHEMA.storyOutline]: ({ text }) =>
		text.includes(OUTLINE) ? OUTLINE_RESPONSE : NO_OUTLINE_RESPONSE,
	[TEXT_SCHEMA.storyCheck]: ({ text }) => {
		if (text.includes(ONE_STORY_CHECK)) {
			return ONE_STORY_CHECK_RESPONSE;
		}
		return text.includes(STORY_CHECK) ? STORY_CHECK_RESPONSE : NO_STORY_CHECK_RESPONSE;
	},
	[TEXT_SCHEMA.textSuggestions]: ({ text }) =>
		text.includes(NO_SUGGESTIONS) ? NO_TEXT_SUGGESTIONS_RESPONSE : TEXT_SUGGESTIONS_RESPONSE,
	[TEXT_SCHEMA.panelQuestions]: ({ text }) => {
		if (text.includes(FRAMING_REQUEST)) {
			return text.includes(FRAME) ? FRAMING_QUESTION_RESPONSE : NO_QUESTIONS_RESPONSE;
		}
		return text.includes(ASK) ? PANEL_QUESTIONS_RESPONSE : NO_QUESTIONS_RESPONSE;
	},
	[TEXT_SCHEMA.panelReview]: ({ text }) => {
		if (text.includes(MISS)) {
			return REVIEW_MISS_RESPONSE;
		}
		return text.includes(REVIEW) ? REVIEW_RIGHT_RESPONSE : NO_REVIEW_RESPONSE;
	},
};

function textAnswer(request: AiTextRequest): OpenAiOutput {
	const text = request.messages.join('\n');
	if (text.includes(INVALID_TEXT)) {
		return INVALID_TEXT_RESPONSE;
	}
	const answer = TEXT_ANSWERS[request.schemaName];
	return answer ? answer({ text, request }) : createPanelResponse();
}

function imageAnswer({ messages, size }: AiImageRequest): OpenAiOutput {
	// The prompt isn't visible in the UI: no image without the rule proves it is there.
	// A style's example picture has no text, so no clear areas; it still needs the style (REQ-602-1).
	if (messages[0] === STYLE_IMAGE_WHAT) {
		return hasSoundStyle(messages)
			? createLandscapeImageResponse([])
			: IMAGE_WITHOUT_IMAGE_RESPONSE;
	}
	// A picture attached from the other shape is drawn only with the rule about keeping it.
	const attachesOtherShape = messages.some((message) => message.startsWith(OTHER_SHAPE_PREFIX));
	if (attachesOtherShape && !messages.some((message) => message.includes(OTHER_SHAPE_KEEP))) {
		return IMAGE_WITHOUT_IMAGE_RESPONSE;
	}
	const isCover = messages[0] === COVER_IMAGE.WHAT;
	if (!messages.includes(isCover ? COVER_CLEAR_AREA_RULE : PANEL_CLEAR_AREAS_RULE)) {
		return IMAGE_WITHOUT_IMAGE_RESPONSE;
	}
	if (!hasSoundStyle(messages)) {
		return IMAGE_WITHOUT_IMAGE_RESPONSE;
	}
	// A kids panel swaps the look rule for the kid-safe one, so a panel needs one of them (#756).
	if (!isCover && !messages.includes(LOOK_UPDATE_RULE) && !messages.includes(KIDS_SAFE_RULE)) {
		return IMAGE_WITHOUT_IMAGE_RESPONSE;
	}
	if (isCover) {
		return size === IMAGE_SIZE.landscape
			? createLandscapeImageResponse([])
			: CREATE_COVER_IMAGE_RESPONSE;
	}
	const looks = cannedCharacters(messages);
	if (size === IMAGE_SIZE.landscape) {
		return createLandscapeImageResponse(looks ?? []);
	}
	return looks ? createPanelImageResponse(looks) : CREATE_PANEL_IMAGE_RESPONSE;
}

/**
 * Image calls per request, for `no-image-once`. The middleware decodes one credentials
 * value per HTTP request, so it stands for the request; nothing outlives it.
 */
const imageCalls = new WeakMap<AiCredentials, number>();

/**
 * Each mock Layer keeps its own stored photos: an image request that names a photo
 * the server has deleted fails, as the provider's would.
 */
export const MockGatewayLive = Layer.effect(
	AiGateway,
	Effect.gen(function* () {
		const uploads = yield* Ref.make(0);
		const stored = yield* Ref.make<ReadonlySet<string>>(new Set());
		return AiGateway.of({
			upload: (_photo, credentials) =>
				Effect.gen(function* () {
					yield* fail([credentials.apiKey]);
					const count = yield* Ref.updateAndGet(uploads, (n) => n + 1);
					const fileId = `file-mock-${count}`;
					yield* Ref.update(stored, (ids) => new Set([...ids, fileId]));
					return fileId;
				}),
			deleteFile: (fileId) =>
				Ref.update(stored, (ids) => new Set([...ids].filter((id) => id !== fileId))),
			models: (apiKey, provider) =>
				Effect.gen(function* () {
					yield* fail([apiKey]);
					if (apiKey.includes(INVALID_KEY)) {
						return yield* new AiGatewayError(MOCK_FAILURES.auth);
					}
					return provider === OPENAI_PROVIDER ? MOCK_MODELS : MOCK_GOOGLE_MODELS;
				}),
			text: (request, credentials) =>
				Effect.gen(function* () {
					// Built as the real gateway builds it: a schema strict mode rejects fails here too.
					strictTextFormat(request.schemaName, request.responseSchema);
					yield* serves(credentials);
					// The key and the text model count too (testing.md).
					yield* fail([credentials.apiKey, credentials.textModel, ...request.messages]);
					return request.schemaName === TEXT_SCHEMA.fixCharacterCrop
						? fixCropAnswer(request.messages, credentials.apiKey)
						: textAnswer(request);
				}),
			image: (request, credentials) =>
				Effect.gen(function* () {
					strictTextFormat(request.schemaName, request.responseSchema);
					yield* serves(credentials);
					// An image request is made by the text model, with the image model as its tool. The
					// key counts too, as a provider rejects a bad one on every request (#1056).
					yield* fail([
						credentials.apiKey,
						credentials.textModel,
						credentials.imageModel,
						...request.messages,
					]);
					const live = yield* Ref.get(stored);
					if ((request.fileIds ?? []).some((fileId) => !live.has(fileId))) {
						return yield* new AiGatewayError({
							kind: 'upstream',
							message: 'AI provider request failed (HTTP 404)',
						});
					}
					// The key counts for the no-image markers: a script has no user text (#316).
					const text = [credentials.apiKey, ...request.messages].join('\n');
					const calls = imageCalls.get(credentials) ?? 0;
					imageCalls.set(credentials, calls + 1);
					const withoutVariant = NO_VARIANT_IMAGE.some(
						({ marker, size }) => request.size === size && text.includes(marker),
					);
					const withoutImage = text.includes(NO_IMAGE_ONCE)
						? calls === 0
						: text.includes(NO_IMAGE) || withoutVariant;
					return withoutImage ? IMAGE_WITHOUT_IMAGE_RESPONSE : imageAnswer(request);
				}),
		});
	}),
);
