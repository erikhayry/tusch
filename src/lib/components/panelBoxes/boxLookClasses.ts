import { ownTextColour, type BoxColour, type BoxLook } from './boxLooks.ts';

// Tailwind classes for a box look (REQ-482-1). Each token's classes are written out in full
// here, so Tailwind finds them in this file.

/** The classes every box shares: tight as its text, no ring. */
export const BOX_CLASS = 'max-w-full gap-0 p-2 text-sm wrap-anywhere ring-0 border-foreground';

const COLOURS = {
	secondary: 'bg-secondary text-secondary-foreground',
	card: 'bg-card text-card-foreground',
	muted: 'bg-muted text-foreground',
	accent: 'bg-accent text-accent-foreground',
	ink: 'bg-secondary-foreground text-secondary',
} as const;
const SHAPES = { square: 'rounded-none', rounded: 'rounded-2xl', oval: 'rounded-full' } as const;
const BORDERS = { none: 'border-0', thin: 'border', thick: 'border-3' } as const;

// The title box takes the caption's colours swapped (REQ-283-5), so its contrast is the
// caption's, reversed. Written out in full for Tailwind, as above.
const TITLE_COLOURS: Record<BoxColour, string> = {
	secondary: 'bg-secondary-foreground text-secondary',
	card: 'bg-card-foreground text-card',
	muted: 'bg-foreground text-muted',
	accent: 'bg-accent-foreground text-accent',
	ink: 'bg-secondary text-secondary-foreground',
};

/**
 * The colour classes of the title box over a comic whose captions have this look. An own
 * colour has no class: `titleColourStyle` gives it inline (REQ-540-1).
 */
export function titleColourClasses(caption: BoxLook): string {
	return caption.ownColour === undefined ? TITLE_COLOURS[caption.colour] : '';
}

/** The title box's inline colours for an own caption colour: the colour as text, swapped. */
export function titleColourStyle(caption: BoxLook): string | undefined {
	if (caption.ownColour === undefined) {
		return undefined;
	}
	return `background-color:${ownTextColour(caption.ownColour)};color:${caption.ownColour}`;
}

/**
 * The box's own colour inline, outside the theme tokens so it stays the same in dark mode
 * (REQ-540-3). Undefined when the look uses a theme colour.
 */
export function boxLookStyle(look: BoxLook): string | undefined {
	if (look.ownColour === undefined) {
		return undefined;
	}
	return `background-color:${look.ownColour};color:${ownTextColour(look.ownColour)}`;
}

/** The full class string for one box, from its look. */
export function boxLookClasses(look: BoxLook): string {
	return [
		BOX_CLASS,
		look.ownColour === undefined && COLOURS[look.colour],
		SHAPES[look.shape],
		BORDERS[look.border],
		look.italic && 'italic',
		look.capitals && 'uppercase',
		look.bold && 'font-bold',
	]
		.filter(Boolean)
		.join(' ');
}
