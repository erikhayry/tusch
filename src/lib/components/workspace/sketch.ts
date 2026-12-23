// Which ready-made sketch a panel with no image shows (#830). The app can't sketch the real
// scene without the AI, so it has three: a place, one person, and people together.
import type { Panel } from '#lib/types/comic.ts';

export const SKETCHES = ['place', 'one', 'together'] as const;
export type Sketch = (typeof SKETCHES)[number];

/**
 * The sketch for `panel`, by how many characters it has: those who speak in it and, in a kids
 * comic, those it is drawn with. It reads nothing else, so a panel keeps its sketch.
 */
export const sketchOf = (panel: Pick<Panel, 'dialogue' | 'characterIds'>): Sketch => {
	const characters = new Set([
		...panel.dialogue.map(({ characterId }) => characterId),
		...(panel.characterIds ?? []),
	]);
	if (characters.size === 0) {
		return 'place';
	}
	return characters.size === 1 ? 'one' : 'together';
};
