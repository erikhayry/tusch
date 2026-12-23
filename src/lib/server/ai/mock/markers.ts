// The markers a request sends to choose the mock gateway's answer or failure (docs/rules/testing.md,
// "AI is always mocked").
import { Effect } from 'effect';
import { AiGatewayError, IMAGE_SIZE } from '../ai-gateway';

/** A request whose scope holds `mock-error:<kind>` fails with that gateway error. */
export const MOCK_FAILURES = {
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

/** What every failure marker starts with. */
export const MARKER_PREFIX = 'mock-error:';
export const NO_IMAGE = 'mock-error:no-image';
/** Contains `NO_IMAGE`, so it is checked first. */
export const NO_IMAGE_ONCE = 'mock-error:no-image-once';
export const INVALID_TEXT = 'mock-error:invalid-text';
/** A crop fix answered with boxes outside the image (REQ-219-4); read from the API key too. */
export const INVALID_CROP = 'mock-error:invalid-crop';
/** A create-comic request answered with an empty title (REQ-236-3). */
export const EMPTY_TITLE = 'mock-error:empty-title';
/** A create-comic request answered with no characters, or only one (REQ-297-1). */
export const NO_CHARACTERS = 'mock-error:no-characters';
export const ONE_CHARACTER = 'mock-error:one-character';
/** A create-comic request answered with no panels (REQ-762-2). */
export const NO_PANELS = 'mock-error:no-panels';
/** A questions request with this in what it sends is answered with questions (#880). */
export const ASK = 'mock-ask';
/** A story check with this in the comic's instructions reports three things (#886). */
export const STORY_CHECK = 'mock-story-check';
/** And with this, one. */
export const ONE_STORY_CHECK = 'mock-story-check-one';
/** A suggestions request for a text with this in it gets none (#887). */
export const NO_SUGGESTIONS = 'mock-no-suggestions';
/** An outline request with this in what it sends is answered with an outline (#885). */
export const OUTLINE = 'mock-outline';
/**
 * A review request with one of these in what it sends reports: every check a match, or one
 * miss (#881). With neither there is nothing to report, so no card shows.
 */
export const REVIEW = 'mock-review';
/** A question about a landscape's framing is asked only with this in what is sent (#882). */
export const FRAME = 'mock-frame';
/** The prompt's own words for that request, which `mock-ask` alone never answers. */
export const FRAMING_REQUEST = 'A landscape version will be drawn from it';
export const MISS = 'mock-miss';
/** One variant of a two-variant image gets no image, on every attempt (REQ-103-3). */
export const NO_VARIANT_IMAGE = [
	{ marker: 'mock-error:no-portrait', size: IMAGE_SIZE.portrait },
	{ marker: 'mock-error:no-landscape', size: IMAGE_SIZE.landscape },
] as const;

export const fail = (scope: ReadonlyArray<string>) => {
	const text = scope.join('\n');
	const failure = Object.entries(MOCK_FAILURES).find(([kind]) =>
		text.includes(`mock-error:${kind}`),
	);
	return failure ? Effect.fail(new AiGatewayError(failure[1])) : Effect.void;
};
