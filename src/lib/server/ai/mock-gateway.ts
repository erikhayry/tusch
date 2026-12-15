import {
	CharacterPromptSchema,
	type CharacterPrompt,
} from '#lib/features/comics/contracts/prompts.ts';
import type { Crop } from '#lib/types/index.ts';
import {
	CharacterBoxesSchema,
	SchemaName,
	type CharacterBoxes,
	type OpenAiOutput,
} from '#lib/utils/ai/aiTypes.ts';
import {
	COVER_CLEAR_AREA_RULE,
	COVER_IMAGE,
	CURRENT_BOXES_PREFIX,
	EARLIER_CHARACTERS_PREFIX,
	PANEL_CLEAR_AREAS_RULE,
	PANEL_COUNT_AUTO_RULE,
	PANEL_COUNT_PREFIX,
	STRIP_PANEL_COUNT_RULE,
	STYLE_IMAGE,
	STYLE_WORDS_PREFIX,
} from '#lib/utils/ai/utils/messages.ts';
import { getSchemaAsTextFormat } from '#lib/utils/ai/utils/format.ts';
import { IMAGE_SIZE } from '#lib/utils/ai/utils/settings.ts';
import {
	CANNED_COMIC_TITLE,
	type CannedCharacter,
	createComicResponse,
	CREATE_COVER_IMAGE_RESPONSE,
	CREATE_PANEL_IMAGE_RESPONSE,
	createLandscapeImageResponse,
	createPanelImageResponse,
	createPanelResponse,
	createStyleDescriptionResponse,
	IMAGE_WITHOUT_IMAGE_RESPONSE,
	INVALID_TEXT_RESPONSE,
	MODELS_RESPONSE,
} from '../../../tests/mock/openAi/openAiResponse';
import { AiGatewayError, type AiCredentials, type AiGateway } from './ai-gateway';

/** Keys containing this marker are rejected by the mock, to exercise the invalid-key flow. */
export const MOCK_INVALID_KEY_MARKER = 'invalid';

/**
 * A request whose messages contain `mock-error:<kind>` fails with that gateway
 * error, so E2E tests can drive provider failures through the real UI.
 */
export const MOCK_ERRORS = {
	auth: new AiGatewayError('auth', 'API key is invalid or rejected', 401),
	'rate-limit': new AiGatewayError(
		'rate-limit',
		'AI provider rate limit reached, try again shortly',
		429,
	),
	upstream: new AiGatewayError('upstream', 'AI provider request failed (HTTP 500): boom', 500),
} as const;

/**
 * Response markers (`docs/rules/testing.md`). `no-image-once` contains `no-image`,
 * so it is checked first.
 */
const NO_IMAGE = 'mock-error:no-image';
const NO_IMAGE_ONCE = 'mock-error:no-image-once';
const INVALID_TEXT = 'mock-error:invalid-text';
/** A create-comic request answered with an empty title (REQ-236-3). */
const EMPTY_TITLE = 'mock-error:empty-title';
/** A create-comic request answered with no characters (REQ-236-2, REQ-297-1). */
const NO_CHARACTERS = 'mock-error:no-characters';
/** A create-comic request answered with one character: the singular counts (REQ-297-1). */
const ONE_CHARACTER = 'mock-error:one-character';
/** A create-comic request answered with no panels (REQ-373-1). */
const NO_PANELS = 'mock-error:no-panels';
/** A crop fix answered with boxes outside the image (REQ-219-4). Read from the API key too. */
const INVALID_CROP = 'mock-error:invalid-crop';
/**
 * One variant of a "Portrait and landscape" panel image gets no image, told apart by
 * the size the request asks for (REQ-103-3). Checked on every attempt, so the retry fails too.
 */
const NO_VARIANT_IMAGE = [
	{ marker: 'mock-error:no-portrait', size: IMAGE_SIZE.PORTRAIT },
	{ marker: 'mock-error:no-landscape', size: IMAGE_SIZE.LANDSCAPE },
] as const;

/**
 * The style block of an image prompt (`buildStyleInstruction`) and the global instructions after it.
 * A request whose style is not exactly one block, or whose global instructions come before it, gets
 * no image, so a scenario that sees the image proves the prompt carries the comic's style (REQ-97-3).
 */
const CUSTOM_STYLE_PREFIX = 'MANDATORY CUSTOM STYLE: ';
const PRESET_STYLE_PREFIXES = ['MANDATORY MASTER PROMPT PREFIX: ', 'STYLE PRESET: '];
const GLOBAL_INSTRUCTIONS_PREFIX = 'USER GLOBAL INSTRUCTIONS: ';

function isStyleLine(message: string): boolean {
	return (
		message.startsWith(CUSTOM_STYLE_PREFIX) ||
		PRESET_STYLE_PREFIXES.some((prefix) => message.startsWith(prefix))
	);
}

function hasSoundStyle(messages: string[]): boolean {
	const styles = messages.filter(isStyleLine);
	const [style] = styles;
	const description = style?.slice(CUSTOM_STYLE_PREFIX.length).replace(/^"|"$/g, '').trim();
	const isCustom = style?.startsWith(CUSTOM_STYLE_PREFIX);
	if (styles.length !== 1 || (isCustom && !description)) {
		return false;
	}
	const global = messages.findIndex((message) => message.startsWith(GLOBAL_INSTRUCTIONS_PREFIX));
	return global === -1 || global > messages.findIndex(isStyleLine);
}

/** Used when the request has no boxes to start from (a character the panel image doesn't place). */
const DEFAULT_BOXES: CharacterBoxes = {
	head: { x: 190, y: 220, width: 170, height: 200 },
	full: { x: 32, y: 220, width: 445, height: 1290 },
};

function failIfRequested(messages: string[]): void {
	const text = messages.join('\n');
	for (const [kind, error] of Object.entries(MOCK_ERRORS)) {
		if (text.includes(`mock-error:${kind}`)) {
			throw error;
		}
	}
}

/** The characters JSON on the line that starts with `prefix`; none when the line is missing or broken. */
function charactersOnLine(messages: string[], prefix: string): CharacterPrompt[] {
	const line = messages.find((message) => message.startsWith(prefix));
	if (!line) {
		return [];
	}
	try {
		const parsed: unknown = JSON.parse(line.slice(prefix.length));
		if (!Array.isArray(parsed)) {
			return [];
		}
		return parsed.flatMap((character) => {
			const result = CharacterPromptSchema.safeParse(character);
			return result.success ? [result.data] : [];
		});
	} catch {
		return [];
	}
}

/**
 * The comic's characters from the panel image prompt, so crops are made for any comic
 * (created or example), like the real model does.
 */
function charactersInPrompt(messages: string[]): CharacterPrompt[] | undefined {
	const line = messages.find((message) => message.startsWith('Characters in comic: '));
	return line ? charactersOnLine(messages, 'Characters in comic: ') : undefined;
}

/**
 * The look a non-empty USER INSTRUCTION changes: the first character's hair and clothes take
 * the instruction, and the others keep theirs (REQ-412-2). Without an instruction, nobody's look
 * changes. Shown by `testing.md`, "AI is always mocked".
 */
function cannedCharacters(messages: string[], characters: CharacterPrompt[]): CannedCharacter[] {
	const prefix = 'USER INSTRUCTION: ';
	const instruction = messages
		.find((message) => message.startsWith(prefix))
		?.slice(prefix.length)
		.trim();

	return characters.map(({ id, description }, index) => ({
		id,
		description:
			index === 0 && instruction && description
				? {
						...description,
						facialFeatures: { ...description.facialFeatures, hairStyleAndColor: instruction },
						defaultOutfit: { ...description.defaultOutfit, top: instruction },
					}
				: null,
	}));
}

/** The panels a quick strip gets back: the model's pick within the 3 or 4 the rule asks for (REQ-583). */
const STRIP_MOCK_PANEL_COUNT = 3;

/**
 * The panel count the create-comic request asks for (`buildInitialMessages`). With no count
 * the AI picks it, so the canned panels come back only when that rule is in the prompt
 * (REQ-506-1); otherwise the comic has no panels and the server rejects it.
 */
function requestedPanelCount(messages: string[]): number | undefined {
	const line = messages.find((message) => message.startsWith(PANEL_COUNT_PREFIX));
	if (line === undefined) {
		if (messages.includes(STRIP_PANEL_COUNT_RULE)) {
			return STRIP_MOCK_PANEL_COUNT;
		}
		return messages.includes(PANEL_COUNT_AUTO_RULE) ? undefined : 0;
	}
	const count = Number.parseInt(line.slice(PANEL_COUNT_PREFIX.length), 10);
	return Number.isNaN(count) ? undefined : count;
}

/** How many of the canned characters a create-comic request gets; undefined is all of them. */
function requestedCharacterCount(text: string): number | undefined {
	if (text.includes(NO_CHARACTERS)) {
		return 0;
	}
	return text.includes(ONE_CHARACTER) ? 1 : undefined;
}

/** The boxes the request says are current (the hint from `buildFixCharacterCropMessages`). */
function currentBoxes(messages: string[]): CharacterBoxes | undefined {
	const line = messages.find((message) => message.startsWith(CURRENT_BOXES_PREFIX));
	if (!line) {
		return undefined;
	}

	const parsed = CharacterBoxesSchema.safeParse(
		JSON.parse(line.slice(CURRENT_BOXES_PREFIX.length)),
	);
	return parsed.success ? parsed.data : undefined;
}

/**
 * A box 10% smaller on every side, moved a little: the sizes change on every fix,
 * and it stays inside the box it started from, so inside the image too.
 */
function shrink({ x, y, width, height }: Crop): Crop {
	return {
		x: x + Math.round(width * 0.1),
		y: y + Math.round(height * 0.1),
		width: Math.round(width * 0.8),
		height: Math.round(height * 0.8),
	};
}

function cropOutput(boxes: CharacterBoxes): OpenAiOutput {
	return {
		output: [
			{
				type: 'message',
				content: [{ type: 'output_text', text: JSON.stringify({ data: boxes }) }],
			},
		],
	};
}

function fixCropResponse(messages: string[]): OpenAiOutput {
	if (messages.join('\n').includes(INVALID_CROP)) {
		const outside: Crop = { x: 5000, y: 5000, width: 100, height: 100 };
		return cropOutput({ head: outside, full: outside });
	}

	const boxes = currentBoxes(messages) ?? DEFAULT_BOXES;
	return cropOutput({ head: shrink(boxes.head), full: shrink(boxes.full) });
}

/** The words a generate-style request was sent, so its description can hold them (REQ-602-1). */
function styleWords(messages: string[]): string {
	const line = messages.find((message) => message.startsWith(STYLE_WORDS_PREFIX));
	return line?.slice(STYLE_WORDS_PREFIX.length) ?? '';
}

const mockAiGateway: AiGateway = {
	text: async ({ schemaName, messages }) => {
		// Build the format as the real gateway does: it throws for a schema OpenAI's strict mode rejects (REQ-349-1).
		getSchemaAsTextFormat(schemaName);
		failIfRequested(messages);
		if (messages.join('\n').includes(INVALID_TEXT)) {
			return INVALID_TEXT_RESPONSE;
		}
		if (schemaName === SchemaName.enum.styleDescription) {
			return createStyleDescriptionResponse(styleWords(messages));
		}
		if (schemaName === SchemaName.enum.initComic) {
			const text = messages.join('\n');
			const title = text.includes(EMPTY_TITLE) ? '' : CANNED_COMIC_TITLE;
			const panelCount = text.includes(NO_PANELS) ? 0 : requestedPanelCount(messages);
			const earlier = charactersOnLine(messages, EARLIER_CHARACTERS_PREFIX);
			return createComicResponse(title, panelCount, requestedCharacterCount(text), earlier);
		}
		return createPanelResponse();
	},
	image: async (request) => {
		const { messages } = request;
		failIfRequested(messages);
		// An example picture has no text, so it needs no clear areas; it still needs the style (REQ-602-1).
		if (messages[0] === STYLE_IMAGE.WHAT) {
			return hasSoundStyle(messages)
				? createLandscapeImageResponse([])
				: IMAGE_WITHOUT_IMAGE_RESPONSE;
		}
		// The prompt isn't visible in the UI: no image without the rule proves the request has it (REQ-423).
		const isCover = messages[0] === COVER_IMAGE.WHAT;
		if (!messages.includes(isCover ? COVER_CLEAR_AREA_RULE : PANEL_CLEAR_AREAS_RULE)) {
			return IMAGE_WITHOUT_IMAGE_RESPONSE;
		}
		if (!hasSoundStyle(messages)) {
			return IMAGE_WITHOUT_IMAGE_RESPONSE;
		}
		if (isCover) {
			return request.size === IMAGE_SIZE.LANDSCAPE
				? createLandscapeImageResponse([])
				: CREATE_COVER_IMAGE_RESPONSE;
		}
		const characters = charactersInPrompt(messages);
		const looks = cannedCharacters(messages, characters ?? []);
		if (request.size === IMAGE_SIZE.LANDSCAPE) {
			return createLandscapeImageResponse(looks);
		}
		return characters ? createPanelImageResponse(looks) : CREATE_PANEL_IMAGE_RESPONSE;
	},
	ping: async () => ({ success: true, message: 'test' }),
	models: async () => MODELS_RESPONSE.data.map(({ id }) => id),
};

/** Canned provider responses for Playwright runs (`PLAYWRIGHT_TEST=true`). */
export function createMockAiGateway({
	apiKey,
	textModel = '',
	imageModel = '',
}: AiCredentials = {}): AiGateway {
	// One gateway per request (`getAiGateway`), so this counts one request's image calls.
	let imageCalls = 0;

	return {
		...mockAiGateway,
		text: async (request) => {
			// The API key and the model are part of the scope too, as documented in testing.md.
			const scope = [apiKey ?? '', textModel, ...request.messages];
			failIfRequested(scope);
			if (request.schemaName === SchemaName.enum.fixCharacterCrop) {
				return fixCropResponse(scope);
			}
			return mockAiGateway.text(request);
		},
		image: async (request) => {
			// An image request is made by the text model with the image model as its tool.
			failIfRequested([textModel, imageModel, ...request.messages]);
			// The key counts for the no-image markers too: a script has no user text to put them in (#316).
			const text = [apiKey ?? '', ...request.messages].join('\n');
			const isFirstCall = imageCalls === 0;
			imageCalls += 1;
			const withoutVariant = NO_VARIANT_IMAGE.some(
				({ marker, size }) => request.size === size && text.includes(marker),
			);
			const withoutImage = text.includes(NO_IMAGE_ONCE)
				? isFirstCall
				: text.includes(NO_IMAGE) || withoutVariant;
			if (withoutImage) {
				return IMAGE_WITHOUT_IMAGE_RESPONSE;
			}
			return mockAiGateway.image(request);
		},
		models: async () => {
			failIfRequested([apiKey ?? '']);
			return mockAiGateway.models();
		},
		ping: async () => {
			failIfRequested([apiKey ?? '']);
			return apiKey?.includes(MOCK_INVALID_KEY_MARKER)
				? { success: false, message: 'API key is invalid or rejected' }
				: { success: true, message: 'test' };
		},
	};
}
