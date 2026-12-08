import type { BoxLook } from './boxLooks.ts';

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

/** The full class string for one box, from its look. */
export function boxLookClasses(look: BoxLook): string {
	return [
		BOX_CLASS,
		COLOURS[look.colour],
		SHAPES[look.shape],
		BORDERS[look.border],
		look.italic && 'italic',
		look.capitals && 'uppercase',
		look.bold && 'font-bold',
	]
		.filter(Boolean)
		.join(' ');
}
