// The prompts that draw: a cover, a panel's image and the example picture of a custom style; and
// the one that finds a character in an image again.
import type { CoverPrompt } from '#lib/features/comics/contracts/create-cover-image.ts';
import type { CharacterPrompt } from '#lib/features/comics/contracts/prompts.ts';
import type { CharacterBoxes, ComicStyle, ImageVariant } from '#lib/types/comic.ts';
import {
	COVER_CLEAR_AREA_RULE,
	GLOBAL_HOWS,
	KIDS_SAFE_RULE,
	LOOK_UPDATE_RULE,
	PANEL_CLEAR_AREAS_RULE,
	type PanelMeta,
	buildComicInstructions,
	buildGlobalInstructions,
	buildStyleInstruction,
	panelMeta,
} from './message-rules';

export const COVER_IMAGE = {
	WHAT: 'Generate a cover image for the comic based on the attached comic characters, panels, and style.',
	HOWS: [...GLOBAL_HOWS.IMAGE, COVER_CLEAR_AREA_RULE],
};

export const IMAGE = {
	WHAT: 'Generate a detailed visual prompt and metadata for rendering a single comic panel image.',
	HOWS: [...GLOBAL_HOWS.IMAGE, PANEL_CLEAR_AREAS_RULE],
};

/**
 * A picture drawn from its other shape gets that picture attached as a reference (REQ-1073). The
 * fact line always comes with it, so the mock gateway can tell an attached picture from a redraw
 * (`includeImage`) without the rule; the rule is the instruction about what to keep.
 */
export const OTHER_SHAPE_PREFIX = 'ATTACHED OTHER SHAPE: ';
export const OTHER_SHAPE_KEEP = 'keep what is in it';

/** The rule for the picture drawn as `drawn` from the other shape, before the user's instruction. */
function otherShapeMessages(subject: 'panel' | 'cover', drawn: ImageVariant): string[] {
	const attached = subject === 'cover' ? 'cover' : drawn === 'landscape' ? 'portrait' : 'landscape';
	const shape = drawn === 'landscape' ? 'wider' : 'taller';
	const against = subject === 'cover' ? 'comic' : 'scene';
	return [
		`${OTHER_SHAPE_PREFIX}${attached}`,
		`The attached ${attached} is the picture to draw again, in the ${shape} shape: ${OTHER_SHAPE_KEEP}, add nothing it lacks, and follow the picture where it differs from the ${against}. The USER INSTRUCTION below still wins: a framing answer or a fix from a check asks for a change on purpose.`,
	];
}

/** The example picture of a custom style: no text, so it needs no clear areas (REQ-602-1). */
export const STYLE_IMAGE_WHAT =
	'WHAT: Draw one example picture of a comic scene in the MANDATORY CUSTOM STYLE below. No text, letters or speech bubbles.';

export function buildStyleImageMessages(
	description: string,
	globalInstructions: string | undefined,
): string[] {
	return [
		STYLE_IMAGE_WHAT,
		...buildStyleInstruction('custom', description),
		...buildGlobalInstructions(globalInstructions ?? ''),
	];
}

export function buildCoverImageMessages({
	comic,
	customStyle,
	globalInstructions = '',
	comicInstructions = '',
	kids = false,
	drawn,
}: {
	comic: CoverPrompt;
	customStyle?: string | undefined;
	globalInstructions?: string | undefined;
	comicInstructions?: string | undefined;
	kids?: boolean | undefined;
	/** The shape drawn while the other one is attached as a reference (REQ-1073). */
	drawn?: ImageVariant | undefined;
}): string[] {
	return [
		COVER_IMAGE.WHAT,
		...COVER_IMAGE.HOWS,
		...(kids ? [KIDS_SAFE_RULE] : []),
		...buildStyleInstruction(comic.style, customStyle),
		`CHARACTERS: ${JSON.stringify(comic.characters)}`,
		`PANELS: ${JSON.stringify(comic.panels)}`,
		...buildGlobalInstructions(globalInstructions),
		...buildComicInstructions(comicInstructions),
		...(drawn ? otherShapeMessages('cover', drawn) : []),
	];
}

export function buildPanelImageMessages({
	panel,
	instructions,
	characters,
	characterReferences = [],
	style,
	customStyle,
	globalInstructions = '',
	comicInstructions = '',
	kids = false,
	drawn,
}: {
	panel: PanelMeta;
	instructions: string;
	characters: ReadonlyArray<CharacterPrompt>;
	characterReferences?: ReadonlyArray<{ characterId: string; characterName: string }> | undefined;
	style: ComicStyle;
	customStyle?: string | undefined;
	globalInstructions?: string | undefined;
	comicInstructions?: string | undefined;
	/** A kids comic: kid-safe, and the child's looks are never rewritten (#756). */
	kids?: boolean | undefined;
	/** The shape drawn while the other one is attached as a reference (REQ-1073). */
	drawn?: ImageVariant | undefined;
}): string[] {
	const meta = panelMeta(panel);

	meta.push(`Characters in comic: ${JSON.stringify(characters)}`);
	// Each reference image is one attached in the same order; the name says whose look it shows.
	for (const { characterId, characterName } of characterReferences) {
		meta.push(
			`CHARACTER REFERENCE: The attached full-body image of "${characterName}" (id ${characterId}) shows that character. Take their hair and clothes from the reference, not from the description.`,
		);
	}

	return [
		IMAGE.WHAT,
		...meta,
		...IMAGE.HOWS,
		...(kids ? [KIDS_SAFE_RULE] : [LOOK_UPDATE_RULE]),
		...buildStyleInstruction(style, customStyle),
		...buildGlobalInstructions(globalInstructions),
		...buildComicInstructions(comicInstructions),
		...(drawn ? otherShapeMessages('panel', drawn) : []),
		`USER INSTRUCTION: ${instructions}`,
	];
}

/** Prefix of the hint line; the mock gateway reads the boxes back from it. */
export const CURRENT_BOXES_PREFIX = 'Current boxes, may be wrong: ';

const FIX_CROP = {
	WHAT: 'Find one character in the attached comic panel image and return the pixel boxes of the head and of the full body.',
	HOWS: [
		'COORDINATES: Boxes are pixels of the attached image, origin at the top left. Every box MUST lie inside the image: x and y at least 0, x + width at most the image width, y + height at most the image height.',
		'HEAD: The head box covers the whole head, including hair.',
		'FULL BODY: The full box covers the whole body, from the top of the head to the feet.',
		'IDENTITY: Use the character description to tell the character apart from the others in the image.',
	],
};

export function buildFixCharacterCropMessages({
	character,
	width,
	height,
	current,
}: {
	character: CharacterPrompt;
	width: number;
	height: number;
	current?: CharacterBoxes | undefined;
}): string[] {
	return [
		FIX_CROP.WHAT,
		`Image size: ${width}x${height}`,
		`Character: ${JSON.stringify(character)}`,
		...(current ? [`${CURRENT_BOXES_PREFIX}${JSON.stringify(current)}`] : []),
		...FIX_CROP.HOWS,
	];
}
