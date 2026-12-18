// The built-in styles' names and descriptions, shared by the composer and the Library.
import { m } from '#lib/paraglide/messages.js';
import type { ComicStyle, PresetStyle } from '#lib/types/comic.ts';

/** Each built-in style's name and one-line description, in their order. */
export const STYLES: Record<PresetStyle, { name: () => string; description: () => string }> = {
	anime: { name: m.styleAnime, description: m.styleAnimeDescription },
	'classic-marvel': { name: m.styleClassicMarvel, description: m.styleClassicMarvelDescription },
	'franco-belgian': { name: m.styleFrancoBelgian, description: m.styleFrancoBelgianDescription },
	manga: { name: m.styleManga, description: m.styleMangaDescription },
	noir: { name: m.styleNoir, description: m.styleNoirDescription },
	'newspaper-strip': {
		name: m.styleNewspaperStrip,
		description: m.styleNewspaperStripDescription,
	},
	watercolour: { name: m.styleWatercolour, description: m.styleWatercolourDescription },
	webtoon: { name: m.styleWebtoon, description: m.styleWebtoonDescription },
	'pop-art': { name: m.stylePopArt, description: m.stylePopArtDescription },
	'ukiyo-e': { name: m.styleUkiyoE, description: m.styleUkiyoEDescription },
	'pencil-sketch': { name: m.stylePencilSketch, description: m.stylePencilSketchDescription },
	linocut: { name: m.styleLinocut, description: m.styleLinocutDescription },
	engraving: { name: m.styleEngraving, description: m.styleEngravingDescription },
	'pixel-art': { name: m.stylePixelArt, description: m.stylePixelArtDescription },
	'art-nouveau': { name: m.styleArtNouveau, description: m.styleArtNouveauDescription },
	risograph: { name: m.styleRisograph, description: m.styleRisographDescription },
	crayon: { name: m.styleCrayon, description: m.styleCrayonDescription },
	graffiti: { name: m.styleGraffiti, description: m.styleGraffitiDescription },
	'stained-glass': { name: m.styleStainedGlass, description: m.styleStainedGlassDescription },
};

/** What a comic's style is called: its preset's name, or "Custom" for the user's own. */
export const styleName = (style: ComicStyle) =>
	style === 'custom' ? m.styleCustomName() : STYLES[style].name();
