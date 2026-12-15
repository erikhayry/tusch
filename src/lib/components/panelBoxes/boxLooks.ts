import {
	HexColourSchema,
	type BoxLooks,
	type Comic,
	type ComicStyle,
	type PresetComicStyle,
} from '#lib/types/index.ts';
import { z } from 'zod';

// The look of a caption and a speech bubble, per comic style (REQ-482-1). The reader maps
// each token to Tailwind classes and the downloaded file to inline CSS, so both read this
// one table and the values never drift apart.

/** A theme colour; `ink` is a dark box with light text (Noir). */
export const BoxColourEnum = z.enum(['secondary', 'card', 'muted', 'accent', 'ink']);
export const BoxShapeEnum = z.enum(['square', 'rounded', 'oval']);
export const BoxBorderEnum = z.enum(['none', 'thin', 'thick']);
export type BoxColour = z.infer<typeof BoxColourEnum>;
export type BoxShape = z.infer<typeof BoxShapeEnum>;
export type BoxBorder = z.infer<typeof BoxBorderEnum>;

export const BoxLookSchema = z.object({
	colour: BoxColourEnum,
	shape: BoxShapeEnum,
	border: BoxBorderEnum,
	italic: z.optional(z.boolean()),
	capitals: z.optional(z.boolean()),
	bold: z.optional(z.boolean()),
	/** The user's own colour for the box (REQ-540-1), which replaces the look's colour token. */
	ownColour: z.optional(HexColourSchema),
});
export type BoxLook = z.infer<typeof BoxLookSchema>;

export const ComicBoxLooksSchema = z.object({
	caption: BoxLookSchema,
	speech: BoxLookSchema,
});
export type ComicBoxLooks = z.infer<typeof ComicBoxLooksSchema>;

// Custom's text is the user's own words, so it has no preset look: it shares Classic Marvel's.
const CLASSIC_MARVEL: ComicBoxLooks = {
	caption: { colour: 'secondary', shape: 'square', border: 'thick' },
	speech: { colour: 'card', shape: 'rounded', border: 'thick', italic: true },
};

export const BOX_LOOKS: Record<ComicStyle, ComicBoxLooks> = {
	anime: {
		caption: { colour: 'card', shape: 'square', border: 'thin' },
		speech: { colour: 'card', shape: 'oval', border: 'thin' },
	},
	'classic-marvel': CLASSIC_MARVEL,
	'franco-belgian': {
		caption: { colour: 'secondary', shape: 'square', border: 'thin' },
		speech: { colour: 'card', shape: 'rounded', border: 'thin' },
	},
	manga: {
		caption: { colour: 'card', shape: 'square', border: 'thin' },
		speech: { colour: 'card', shape: 'oval', border: 'thick' },
	},
	noir: {
		caption: { colour: 'ink', shape: 'square', border: 'none' },
		speech: { colour: 'card', shape: 'square', border: 'thin' },
	},
	'newspaper-strip': {
		caption: { colour: 'card', shape: 'square', border: 'thin', capitals: true },
		speech: { colour: 'card', shape: 'rounded', border: 'thin', capitals: true },
	},
	watercolour: {
		caption: { colour: 'muted', shape: 'rounded', border: 'none' },
		speech: { colour: 'card', shape: 'rounded', border: 'thin' },
	},
	webtoon: {
		caption: { colour: 'accent', shape: 'rounded', border: 'none' },
		speech: { colour: 'card', shape: 'oval', border: 'none' },
	},
	'pop-art': {
		caption: {
			colour: 'secondary',
			shape: 'square',
			border: 'thick',
			capitals: true,
			bold: true,
		},
		speech: { colour: 'card', shape: 'oval', border: 'thick', capitals: true, bold: true },
	},
	'ukiyo-e': {
		caption: { colour: 'muted', shape: 'square', border: 'thick' },
		speech: { colour: 'card', shape: 'square', border: 'thick' },
	},
	'pencil-sketch': {
		caption: { colour: 'card', shape: 'rounded', border: 'thin' },
		speech: { colour: 'card', shape: 'oval', border: 'thin' },
	},
	linocut: {
		caption: { colour: 'ink', shape: 'square', border: 'none', capitals: true },
		speech: { colour: 'card', shape: 'square', border: 'thick', bold: true },
	},
	engraving: {
		caption: { colour: 'card', shape: 'square', border: 'thin', italic: true },
		speech: { colour: 'card', shape: 'rounded', border: 'thin', italic: true },
	},
	'pixel-art': {
		caption: { colour: 'accent', shape: 'square', border: 'thick', capitals: true },
		speech: { colour: 'card', shape: 'square', border: 'thick' },
	},
	'art-nouveau': {
		caption: { colour: 'muted', shape: 'rounded', border: 'thin', italic: true },
		speech: { colour: 'card', shape: 'oval', border: 'thin', italic: true },
	},
	risograph: {
		caption: {
			colour: 'secondary',
			shape: 'square',
			border: 'none',
			capitals: true,
			bold: true,
		},
		speech: { colour: 'card', shape: 'rounded', border: 'none' },
	},
	crayon: {
		caption: { colour: 'secondary', shape: 'rounded', border: 'thick' },
		speech: { colour: 'card', shape: 'oval', border: 'thick' },
	},
	graffiti: {
		caption: {
			colour: 'accent',
			shape: 'rounded',
			border: 'thick',
			capitals: true,
			bold: true,
		},
		speech: { colour: 'card', shape: 'oval', border: 'thick', capitals: true, bold: true },
	},
	'stained-glass': {
		caption: { colour: 'muted', shape: 'square', border: 'thick', bold: true },
		speech: { colour: 'card', shape: 'rounded', border: 'thick' },
	},
	custom: CLASSIC_MARVEL,
};

/**
 * The preset each box takes its look from. A comic that never chose, and a custom one, use
 * their own style's look (a custom style's is Classic Marvel's, as in BOX_LOOKS).
 */
export function boxLookStylesOf(comic: Pick<Comic, 'style' | 'boxLooks'>): BoxLooks {
	const own: PresetComicStyle = comic.style === 'custom' ? 'classic-marvel' : comic.style;
	return {
		caption: comic.boxLooks?.caption ?? own,
		speech: comic.boxLooks?.speech ?? own,
		captionColour: comic.boxLooks?.captionColour,
		speechColour: comic.boxLooks?.speechColour,
	};
}

/** The looks the reader, the title box and the download use for a comic. */
export function boxLooksOf(comic: Pick<Comic, 'style' | 'boxLooks'>): ComicBoxLooks {
	const styles = boxLookStylesOf(comic);
	return {
		caption: withOwnColour(BOX_LOOKS[styles.caption].caption, styles.captionColour),
		speech: withOwnColour(BOX_LOOKS[styles.speech].speech, styles.speechColour),
	};
}

function withOwnColour(look: BoxLook, ownColour: string | undefined): BoxLook {
	return ownColour === undefined ? look : { ...look, ownColour };
}

/**
 * Black or white, whichever has the higher WCAG contrast on the colour (REQ-540-1), so the
 * text stays readable for any colour the user picks.
 */
export function ownTextColour(hex: string): '#000000' | '#ffffff' {
	const [red, green, blue] = [1, 3, 5].map((start) => {
		const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
		return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
	});
	const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
	const contrastWithBlack = (luminance + 0.05) / 0.05;
	const contrastWithWhite = 1.05 / (luminance + 0.05);
	return contrastWithBlack >= contrastWithWhite ? '#000000' : '#ffffff';
}
