// The look of a caption, a speech bubble and the title box, per comic style (REQ-498-1). One
// table of token references: the stage, the page canvas, the Reader and the downloaded file
// all draw from it, so they match (docs/rules/styling.md, "Box looks").
import { Html } from 'effect/ui/html';
import { m } from '#lib/paraglide/messages.js';
import type { BoxLooks, Comic, PresetStyle } from '#lib/types/comic.ts';
import styles from './box-looks.module.css';

/** A colour role from the tokens; `ink` is a dark box with light text (Noir). */
type BoxColour = 'secondary' | 'surface' | 'muted' | 'accent' | 'ink';
type BoxShape = 'square' | 'rounded' | 'oval';
type BoxBorder = 'none' | 'thin' | 'thick';

type BoxLook = {
	readonly colour: BoxColour;
	readonly shape: BoxShape;
	readonly border: BoxBorder;
	readonly italic?: boolean;
	readonly capitals?: boolean;
	readonly bold?: boolean;
};

type ComicBoxLooks = { readonly caption: BoxLook; readonly speech: BoxLook };

/** What a box shows: a caption, a speech bubble, or the title or writer over the cover. */
export type BoxKind = 'caption' | 'speech' | 'title' | 'writer';

const CLASSIC_MARVEL: ComicBoxLooks = {
	caption: { colour: 'secondary', shape: 'square', border: 'thick' },
	speech: { colour: 'surface', shape: 'rounded', border: 'thick', italic: true },
};

const BOX_LOOKS: Record<PresetStyle, ComicBoxLooks> = {
	anime: {
		caption: { colour: 'surface', shape: 'square', border: 'thin' },
		speech: { colour: 'surface', shape: 'oval', border: 'thin' },
	},
	'classic-marvel': CLASSIC_MARVEL,
	'franco-belgian': {
		caption: { colour: 'secondary', shape: 'square', border: 'thin' },
		speech: { colour: 'surface', shape: 'rounded', border: 'thin' },
	},
	manga: {
		caption: { colour: 'surface', shape: 'square', border: 'thin' },
		speech: { colour: 'surface', shape: 'oval', border: 'thick' },
	},
	noir: {
		caption: { colour: 'ink', shape: 'square', border: 'none' },
		speech: { colour: 'surface', shape: 'square', border: 'thin' },
	},
	'newspaper-strip': {
		caption: { colour: 'surface', shape: 'square', border: 'thin', capitals: true },
		speech: { colour: 'surface', shape: 'rounded', border: 'thin', capitals: true },
	},
	watercolour: {
		caption: { colour: 'muted', shape: 'rounded', border: 'none' },
		speech: { colour: 'surface', shape: 'rounded', border: 'thin' },
	},
	webtoon: {
		caption: { colour: 'accent', shape: 'rounded', border: 'none' },
		speech: { colour: 'surface', shape: 'oval', border: 'none' },
	},
	'pop-art': {
		caption: { colour: 'secondary', shape: 'square', border: 'thick', capitals: true, bold: true },
		speech: { colour: 'surface', shape: 'oval', border: 'thick', capitals: true, bold: true },
	},
	'ukiyo-e': {
		caption: { colour: 'muted', shape: 'square', border: 'thick' },
		speech: { colour: 'surface', shape: 'square', border: 'thick' },
	},
	'pencil-sketch': {
		caption: { colour: 'surface', shape: 'rounded', border: 'thin' },
		speech: { colour: 'surface', shape: 'oval', border: 'thin' },
	},
	linocut: {
		caption: { colour: 'ink', shape: 'square', border: 'none', capitals: true },
		speech: { colour: 'surface', shape: 'square', border: 'thick', bold: true },
	},
	engraving: {
		caption: { colour: 'surface', shape: 'square', border: 'thin', italic: true },
		speech: { colour: 'surface', shape: 'rounded', border: 'thin', italic: true },
	},
	'pixel-art': {
		caption: { colour: 'accent', shape: 'square', border: 'thick', capitals: true },
		speech: { colour: 'surface', shape: 'square', border: 'thick' },
	},
	'art-nouveau': {
		caption: { colour: 'muted', shape: 'rounded', border: 'thin', italic: true },
		speech: { colour: 'surface', shape: 'oval', border: 'thin', italic: true },
	},
	risograph: {
		caption: { colour: 'secondary', shape: 'square', border: 'none', capitals: true, bold: true },
		speech: { colour: 'surface', shape: 'rounded', border: 'none' },
	},
	crayon: {
		caption: { colour: 'secondary', shape: 'rounded', border: 'thick' },
		speech: { colour: 'surface', shape: 'oval', border: 'thick' },
	},
	graffiti: {
		caption: { colour: 'accent', shape: 'rounded', border: 'thick', capitals: true, bold: true },
		speech: { colour: 'surface', shape: 'oval', border: 'thick', capitals: true, bold: true },
	},
	'stained-glass': {
		caption: { colour: 'muted', shape: 'square', border: 'thick', bold: true },
		speech: { colour: 'surface', shape: 'rounded', border: 'thick' },
	},
};

/**
 * The preset each box takes its look from, and the user's own colours. A comic that never
 * chose uses its own style's look; a custom style's is Classic Marvel's, since its text is
 * the user's own words.
 */
export const boxLookStylesOf = (comic: Pick<Comic, 'style' | 'boxLooks'>): BoxLooks => {
	const own: PresetStyle = comic.style === 'custom' ? 'classic-marvel' : comic.style;
	return {
		caption: comic.boxLooks?.caption ?? own,
		speech: comic.boxLooks?.speech ?? own,
		...(comic.boxLooks?.captionColour !== undefined && {
			captionColour: comic.boxLooks.captionColour,
		}),
		...(comic.boxLooks?.speechColour !== undefined && {
			speechColour: comic.boxLooks.speechColour,
		}),
		...(comic.boxLooks?.captionRadius !== undefined && {
			captionRadius: comic.boxLooks.captionRadius,
		}),
		...(comic.boxLooks?.speechRadius !== undefined && {
			speechRadius: comic.boxLooks.speechRadius,
		}),
	};
};

/** Each shape's corners in px, as the radius slider shows them (#786): an oval stays a pill. */
const SHAPE_RADIUS: Record<BoxShape, number> = { square: 0, rounded: 12, oval: 24 };

/** The corners a box of `kind` has by its look, before any radius of the user's own. */
export const lookRadiusOf = (looks: BoxLooks, kind: 'caption' | 'speech') =>
	SHAPE_RADIUS[BOX_LOOKS[looks[kind]][kind].shape];

/**
 * Black or white, whichever has the higher WCAG contrast on `hex` (REQ-540-1), so the text
 * stays readable on any colour the user picks.
 */
export const ownTextColour = (hex: string): '#000000' | '#ffffff' => {
	const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) => {
		const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
		return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
	});
	const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
	return (luminance + 0.05) / 0.05 >= 1.05 / (luminance + 0.05) ? '#000000' : '#ffffff';
};

// Each token's class, named here so every class in the module is used.
const COLOURS: Record<BoxColour, string> = {
	secondary: styles.secondary,
	surface: styles.surface,
	muted: styles.muted,
	accent: styles.accent,
	ink: styles.ink,
};
const SHAPES: Record<BoxShape, string> = {
	square: styles.square,
	rounded: styles.rounded,
	oval: styles.oval,
};
const BORDERS: Record<BoxBorder, string | null> = {
	none: null,
	thin: styles.thin,
	thick: styles.thick,
};

/**
 * The classes and the inline style of a box in the comic's look for `kind`, for a box drawn
 * as another element (the Reader's title is its `h1`). The title box is the caption look with
 * its colours swapped (REQ-498-5), and the writer's under it is the same (#1030). A user's own colour is an inline background that stays the
 * same in dark mode, with black or white text (REQ-540), and their own radius an inline
 * `--box-radius` the shape classes read (#786).
 */
export const boxLookOf = (comic: Pick<Comic, 'style' | 'boxLooks'>, kind: BoxKind) => {
	const chosen = boxLookStylesOf(comic);
	const speech = kind === 'speech';
	const look = BOX_LOOKS[speech ? chosen.speech : chosen.caption][speech ? 'speech' : 'caption'];
	const own = speech ? chosen.speechColour : chosen.captionColour;
	// The title box takes the caption's radius, as it takes its colour (REQ-498-5).
	const radius = speech ? chosen.speechRadius : chosen.captionRadius;
	const declarations = [
		own === undefined ? null : `--box-colour: ${own}; --box-text: ${ownTextColour(own)}`,
		radius === undefined ? null : `--box-radius: ${radius}px`,
	].filter((declaration) => declaration !== null);
	return {
		classes: [
			styles.box,
			COLOURS[look.colour],
			SHAPES[look.shape],
			BORDERS[look.border],
			look.italic === true && styles.italic,
			look.capitals === true && styles.capitals,
			look.bold === true && styles.bold,
			kind === 'title' && styles.title,
			kind === 'writer' && styles.writer,
		],
		style: declarations.length === 0 ? null : declarations.join('; '),
	};
};

/** "By Erik", under the title on the cover; null for a comic with no writer (#1030). */
export const bylineOf = ({ writer }: Pick<Comic, 'writer'>) =>
	writer === undefined ? null : m.byWriter({ writer });

/** A box in the comic's look for `kind`, holding `text` (`boxLookOf`). */
export const lookBox = <M>(
	h: Html.H<M>,
	comic: Pick<Comic, 'style' | 'boxLooks'>,
	kind: BoxKind,
	text: string,
) => {
	const { classes, style } = boxLookOf(comic, kind);
	const box = h.p.class(...classes);
	return (style === null ? box : box.attr('style', style)).children(text);
};
