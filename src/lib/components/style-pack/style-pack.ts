import { Schema } from 'effect';
import { m } from '#lib/paraglide/messages.js';

/**
 * The comic styles the app dresses up for (docs/canvas-editor/playful/design.md, "Style
 * packs"): a pack's name is its style's, and is what `data-pack` is set to (styles/packs.css).
 */
const StylePackSchema = Schema.Literals([
	'manga',
	'noir',
	'pop-art',
	'watercolour',
	'newspaper-strip',
]);
export type StylePack = typeof StylePackSchema.Type;

/** A style's pack, or none: every other style, a custom or saved one too, stays neutral. */
export const stylePackOf = (style: string): StylePack | null => {
	const pack = Schema.decodeUnknownOption(StylePackSchema)(style);
	return pack._tag === 'Some' ? pack.value : null;
};

/** What Blot says in each pack: decoration, so a screen reader never hears it. */
export const PACK_LINES: Record<StylePack, () => string> = {
	manga: () => m.packLineManga(),
	noir: () => m.packLineNoir(),
	'pop-art': () => m.packLinePopArt(),
	watercolour: () => m.packLineWatercolour(),
	'newspaper-strip': () => m.packLineNewspaperStrip(),
};
