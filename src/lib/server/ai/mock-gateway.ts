// The AI gateway E2E runs against (`PLAYWRIGHT_TEST=true`): canned answers, and failures
// driven by markers in what a request sends (docs/rules/testing.md, "AI is always mocked").
// Markers are read per request, never from shared state: scenarios run in parallel.
import { Effect, Layer, Ref, Schema } from 'effect';
import { CharacterPromptSchema } from '#lib/features/comics/contracts/prompts.ts';
import { OPENAI_PROVIDER } from '#lib/features/settings/contracts/provider.ts';
import { type CharacterBoxes, CharacterBoxesSchema } from '#lib/types/comic.ts';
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
	type CannedCharacter,
	CREATE_COVER_IMAGE_RESPONSE,
	CREATE_PANEL_IMAGE_RESPONSE,
	createComicResponse,
	createLandscapeImageResponse,
	createPanelImageResponse,
	createPanelResponse,
	createStyleResponse,
	IMAGE_WITHOUT_IMAGE_RESPONSE,
	INVALID_TEXT_RESPONSE,
	MOCK_GOOGLE_MODELS,
	MOCK_MODELS,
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
} from './mock/responses';
import { strictTextFormat } from './strict-text-format';
import {
	COVER_CLEAR_AREA_RULE,
	COVER_IMAGE,
	CURRENT_BOXES_PREFIX,
	EARLIER_CHARACTERS_PREFIX,
	PANEL_CLEAR_AREAS_RULE,
	KIDS_SAFE_RULE,
	LOOK_UPDATE_RULE,
	PANEL_COUNT_AUTO_RULE,
	PANEL_COUNT_PREFIX,
	SOURCE_URL_PREFIX,
	STRIP_PANEL_COUNT_RULE,
	STYLE_IMAGE_WHAT,
	STYLE_WORDS_PREFIX,
} from '../generation/messages';

/** A request whose scope holds `mock-error:<kind>` fails with that gateway error. */
const MOCK_FAILURES = {
	auth: { kind: 'auth', message: 'API key is invalid or rejected' },
	'rate-limit': {
		kind: 'rate-limit',
		message: 'AI provider rate limit reached, try again shortly',
	},
	permission: {
		kind: 'permission',
		message: 'This key may not use the chosen model',
	},
	upstream: { kind: 'upstream', message: 'AI provider request failed (HTTP 500)' },
	refused: { kind: 'refused', message: "AI provider's safety system refused the request" },
} as const;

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

/** What every failure marker starts with. */
const MARKER_PREFIX = 'mock-error:';
const NO_IMAGE = 'mock-error:no-image';
/** Contains `NO_IMAGE`, so it is checked first. */
const NO_IMAGE_ONCE = 'mock-error:no-image-once';
const INVALID_TEXT = 'mock-error:invalid-text';
/** A crop fix answered with boxes outside the image (REQ-219-4); read from the API key too. */
const INVALID_CROP = 'mock-error:invalid-crop';
/** A create-comic request answered with an empty title (REQ-236-3). */
const EMPTY_TITLE = 'mock-error:empty-title';
/** A create-comic request answered with no characters, or only one (REQ-297-1). */
const NO_CHARACTERS = 'mock-error:no-characters';
const ONE_CHARACTER = 'mock-error:one-character';
/** A create-comic request answered with no panels (REQ-762-2). */
const NO_PANELS = 'mock-error:no-panels';
/** A questions request with this in what it sends is answered with questions (#880). */
const ASK = 'mock-ask';
/** A story check with this in the comic's instructions reports three things (#886). */
const STORY_CHECK = 'mock-story-check';
/** And with this, one. */
const ONE_STORY_CHECK = 'mock-story-check-one';
/** A suggestions request for a text with this in it gets none (#887). */
const NO_SUGGESTIONS = 'mock-no-suggestions';
/** An outline request with this in what it sends is answered with an outline (#885). */
const OUTLINE = 'mock-outline';
/**
 * A review request with one of these in what it sends reports: every check a match, or one
 * miss (#881). With neither there is nothing to report, so no card shows.
 */
const REVIEW = 'mock-review';
/** A question about a landscape's framing is asked only with this in what is sent (#882). */
const FRAME = 'mock-frame';
/** The prompt's own words for that request, which `mock-ask` alone never answers. */
const FRAMING_REQUEST = 'A landscape version will be drawn from it';
const MISS = 'mock-miss';
/** One variant of a two-variant image gets no image, on every attempt (REQ-103-3). */
const NO_VARIANT_IMAGE = [
	{ marker: 'mock-error:no-portrait', size: IMAGE_SIZE.portrait },
	{ marker: 'mock-error:no-landscape', size: IMAGE_SIZE.landscape },
] as const;

/** The panels a quick strip gets: the model's pick within the 3 or 4 its rule asks for. */
const STRIP_PANEL_COUNT = 3;

const CUSTOM_STYLE_PREFIX = 'MANDATORY CUSTOM STYLE: ';
const PRESET_STYLE_PREFIXES = ['MANDATORY MASTER PROMPT PREFIX: ', 'STYLE PRESET: '];
const GLOBAL_INSTRUCTIONS_PREFIX = 'USER GLOBAL INSTRUCTIONS: ';
const USER_INSTRUCTION_PREFIX = 'USER INSTRUCTION: ';
const CHARACTERS_PREFIX = 'Characters in comic: ';

const fail = (scope: ReadonlyArray<string>) => {
	const text = scope.join('\n');
	const failure = Object.entries(MOCK_FAILURES).find(([kind]) =>
		text.includes(`mock-error:${kind}`),
	);
	return failure ? Effect.fail(new AiGatewayError(failure[1])) : Effect.void;
};

const isStyleLine = (message: string) =>
	message.startsWith(CUSTOM_STYLE_PREFIX) ||
	PRESET_STYLE_PREFIXES.some((prefix) => message.startsWith(prefix));

/**
 * An image prompt carries exactly one style block, with any global instructions after it;
 * otherwise no image, so a scenario that sees the image proves the style is in the prompt
 * (REQ-97-3).
 */
function hasSoundStyle(messages: ReadonlyArray<string>): boolean {
	const styles = messages.filter(isStyleLine);
	const [style] = styles;
	const custom = style?.startsWith(CUSTOM_STYLE_PREFIX);
	const description = style?.slice(CUSTOM_STYLE_PREFIX.length).replace(/^"|"$/g, '').trim();
	if (styles.length !== 1 || (custom && !description)) {
		return false;
	}
	const global = messages.findIndex((message) => message.startsWith(GLOBAL_INSTRUCTIONS_PREFIX));
	return global === -1 || global > messages.findIndex(isStyleLine);
}

const decodeCharacters = Schema.decodeUnknownOption(
	Schema.fromJsonString(Schema.Array(CharacterPromptSchema)),
);

/** The characters JSON on the line starting with `prefix`; none when it is missing or broken. */
function charactersOnLine(messages: ReadonlyArray<string>, prefix: string) {
	const line = messages.find((message) => message.startsWith(prefix));
	if (line === undefined) {
		return undefined;
	}
	const decoded = decodeCharacters(line.slice(prefix.length));
	return decoded._tag === 'Some' ? decoded.value : [];
}

/**
 * The looks a non-empty USER INSTRUCTION changes: the first character's hair and top take
 * the instruction, and the others keep theirs (REQ-412-2). A failure marker is no look: kept
 * in a description, it would fail every later request of the comic too.
 */
function cannedCharacters(messages: ReadonlyArray<string>): CannedCharacter[] | undefined {
	const characters = charactersOnLine(messages, CHARACTERS_PREFIX);
	const instruction = messages
		.find((message) => message.startsWith(USER_INSTRUCTION_PREFIX))
		?.slice(USER_INSTRUCTION_PREFIX.length)
		.trim();
	return characters?.map(({ id, description }, index) => ({
		id,
		description:
			index === 0 && instruction && !instruction.includes(MARKER_PREFIX) && description
				? {
						...description,
						facialFeatures: { ...description.facialFeatures, hairStyleAndColor: instruction },
						defaultOutfit: { ...description.defaultOutfit, top: instruction },
					}
				: null,
	}));
}

/**
 * The panel count a create-comic request asks for. With the AI's choice the canned panels
 * come back only when that rule is in the prompt (REQ-506-1); otherwise none.
 */
function requestedPanelCount(messages: ReadonlyArray<string>): number | undefined {
	const line = messages.find((message) => message.startsWith(PANEL_COUNT_PREFIX));
	if (line === undefined) {
		if (messages.includes(STRIP_PANEL_COUNT_RULE)) {
			return STRIP_PANEL_COUNT;
		}
		return messages.includes(PANEL_COUNT_AUTO_RULE) ? undefined : 0;
	}
	const count = Number.parseInt(line.slice(PANEL_COUNT_PREFIX.length), 10);
	return Number.isNaN(count) ? undefined : count;
}

function requestedCharacterCount(text: string): number | undefined {
	if (text.includes(NO_CHARACTERS)) {
		return 0;
	}
	return text.includes(ONE_CHARACTER) ? 1 : undefined;
}

/** Used when a crop fix has no boxes to start from. */
const DEFAULT_BOXES: CharacterBoxes = {
	head: { x: 190, y: 220, width: 170, height: 200 },
	full: { x: 32, y: 220, width: 445, height: 1290 },
};

const decodeBoxes = Schema.decodeUnknownOption(Schema.fromJsonString(CharacterBoxesSchema));

/** The boxes a crop fix says are current (the hint `buildFixCharacterCropMessages` adds). */
const currentBoxes = (messages: ReadonlyArray<string>) => {
	const line = messages.find((message) => message.startsWith(CURRENT_BOXES_PREFIX));
	const decoded =
		line === undefined ? undefined : decodeBoxes(line.slice(CURRENT_BOXES_PREFIX.length));
	return decoded?._tag === 'Some' ? decoded.value : undefined;
};

type Box = CharacterBoxes['head'];

/**
 * A box 10% smaller on every side: the sizes change on every fix, a second fix starts from the
 * first (REQ-228-1), and it stays inside the box it started from, so inside the image too.
 */
const shrink = ({ x, y, width, height }: Box): Box => ({
	x: Math.round(x + width * 0.1),
	y: Math.round(y + height * 0.1),
	width: Math.round(width * 0.8),
	height: Math.round(height * 0.8),
});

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

function textAnswer(request: AiTextRequest): OpenAiOutput {
	const { schemaName, messages } = request;
	const text = messages.join('\n');
	if (text.includes(INVALID_TEXT)) {
		return INVALID_TEXT_RESPONSE;
	}
	if (schemaName === TEXT_SCHEMA.styleDescription) {
		const words = messages.find((message) => message.startsWith(STYLE_WORDS_PREFIX));
		return createStyleResponse(words?.slice(STYLE_WORDS_PREFIX.length) ?? '');
	}
	if (schemaName === TEXT_SCHEMA.initComic) {
		return createComicResponse(
			text.includes(EMPTY_TITLE) ? '' : CANNED_COMIC_TITLE,
			text.includes(NO_PANELS) || cannotReadSource(request) ? 0 : requestedPanelCount(messages),
			requestedCharacterCount(text),
			charactersOnLine(messages, EARLIER_CHARACTERS_PREFIX) ?? [],
		);
	}
	if (schemaName === TEXT_SCHEMA.storyQuestions) {
		return text.includes(ASK) ? STORY_QUESTIONS_RESPONSE : NO_STORY_QUESTIONS_RESPONSE;
	}
	if (schemaName === TEXT_SCHEMA.storyOutline) {
		return text.includes(OUTLINE) ? OUTLINE_RESPONSE : NO_OUTLINE_RESPONSE;
	}
	if (schemaName === TEXT_SCHEMA.storyCheck) {
		if (text.includes(ONE_STORY_CHECK)) {
			return ONE_STORY_CHECK_RESPONSE;
		}
		return text.includes(STORY_CHECK) ? STORY_CHECK_RESPONSE : NO_STORY_CHECK_RESPONSE;
	}
	if (schemaName === TEXT_SCHEMA.textSuggestions) {
		return text.includes(NO_SUGGESTIONS) ? NO_TEXT_SUGGESTIONS_RESPONSE : TEXT_SUGGESTIONS_RESPONSE;
	}
	if (schemaName === TEXT_SCHEMA.panelQuestions) {
		if (text.includes(FRAMING_REQUEST)) {
			return text.includes(FRAME) ? FRAMING_QUESTION_RESPONSE : NO_QUESTIONS_RESPONSE;
		}
		return text.includes(ASK) ? PANEL_QUESTIONS_RESPONSE : NO_QUESTIONS_RESPONSE;
	}
	if (schemaName === TEXT_SCHEMA.panelReview) {
		if (text.includes(MISS)) {
			return REVIEW_MISS_RESPONSE;
		}
		return text.includes(REVIEW) ? REVIEW_RIGHT_RESPONSE : NO_REVIEW_RESPONSE;
	}
	return createPanelResponse();
}

function imageAnswer({ messages, size }: AiImageRequest): OpenAiOutput {
	// The prompt isn't visible in the UI: no image without the rule proves it is there (REQ-423).
	// A style's example picture has no text, so no clear areas; it still needs the style (REQ-602-1).
	if (messages[0] === STYLE_IMAGE_WHAT) {
		return hasSoundStyle(messages)
			? createLandscapeImageResponse([])
			: IMAGE_WITHOUT_IMAGE_RESPONSE;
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
 * Each mock Layer keeps its own stored photos (REQ-551): an image request that names a photo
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
					// An image request is made by the text model, with the image model as its tool.
					yield* fail([credentials.textModel, credentials.imageModel, ...request.messages]);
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
