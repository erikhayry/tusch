// What the mock gateway reads back from a prompt's lines: the style, the characters, the number of
// panels and a crop's boxes.
import { Schema } from 'effect';
import { CharacterPromptSchema } from '#lib/features/comics/contracts/prompts.ts';
import { type CharacterBoxes, CharacterBoxesSchema } from '#lib/types/comic.ts';
import type { CannedCharacter } from './image-responses';
import { CURRENT_BOXES_PREFIX } from '../../generation/image-messages';
import {
	PANEL_COUNT_AUTO_RULE,
	PANEL_COUNT_PREFIX,
	STRIP_PANEL_COUNT_RULE,
} from '../../generation/messages';
import { MARKER_PREFIX, NO_CHARACTERS, ONE_CHARACTER } from './markers';

/** The panels a quick strip gets: the model's pick within the 3 or 4 its rule asks for. */
const STRIP_PANEL_COUNT = 3;

const CUSTOM_STYLE_PREFIX = 'MANDATORY CUSTOM STYLE: ';
const PRESET_STYLE_PREFIXES = ['MANDATORY MASTER PROMPT PREFIX: ', 'STYLE PRESET: '];
const GLOBAL_INSTRUCTIONS_PREFIX = 'USER GLOBAL INSTRUCTIONS: ';
const USER_INSTRUCTION_PREFIX = 'USER INSTRUCTION: ';
const CHARACTERS_PREFIX = 'Characters in comic: ';

const isStyleLine = (message: string) =>
	message.startsWith(CUSTOM_STYLE_PREFIX) ||
	PRESET_STYLE_PREFIXES.some((prefix) => message.startsWith(prefix));

/**
 * An image prompt carries exactly one style block, with any global instructions after it;
 * otherwise no image, so a scenario that sees the image proves the style is in the prompt
 * (REQ-97-3).
 */
export function hasSoundStyle(messages: ReadonlyArray<string>): boolean {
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
export function charactersOnLine(messages: ReadonlyArray<string>, prefix: string) {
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
export function cannedCharacters(messages: ReadonlyArray<string>): CannedCharacter[] | undefined {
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
export function requestedPanelCount(messages: ReadonlyArray<string>): number | undefined {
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

export function requestedCharacterCount(text: string): number | undefined {
	if (text.includes(NO_CHARACTERS)) {
		return 0;
	}
	return text.includes(ONE_CHARACTER) ? 1 : undefined;
}

/** Used when a crop fix has no boxes to start from. */
export const DEFAULT_BOXES: CharacterBoxes = {
	head: { x: 190, y: 220, width: 170, height: 200 },
	full: { x: 32, y: 220, width: 445, height: 1290 },
};

const decodeBoxes = Schema.decodeUnknownOption(Schema.fromJsonString(CharacterBoxesSchema));

/** The boxes a crop fix says are current (the hint `buildFixCharacterCropMessages` adds). */
export const currentBoxes = (messages: ReadonlyArray<string>) => {
	const line = messages.find((message) => message.startsWith(CURRENT_BOXES_PREFIX));
	const decoded =
		line === undefined ? undefined : decodeBoxes(line.slice(CURRENT_BOXES_PREFIX.length));
	return decoded?._tag === 'Some' ? decoded.value : undefined;
};

export type Box = CharacterBoxes['head'];

/**
 * A box 10% smaller on every side: the sizes change on every fix, a second fix starts from the
 * first (REQ-228-1), and it stays inside the box it started from, so inside the image too.
 */
export const shrink = ({ x, y, width, height }: Box): Box => ({
	x: Math.round(x + width * 0.1),
	y: Math.round(y + height * 0.1),
	width: Math.round(width * 0.8),
	height: Math.round(height * 0.8),
});
