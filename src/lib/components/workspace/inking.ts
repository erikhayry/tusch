// The panel whose new image is being inked and coloured on the canvas (#824): known from the
// drawing that ended and the pictures the panel had before it, so a drawing that failed or was
// cancelled, which left the pictures alone, has no effect.
import { Schema } from 'effect';
import type { Comic, PanelImageAsset } from '#lib/types/comic.ts';

/** A panel, and the files of the pictures it had as its drawing started. */
const BeforeSchema = Schema.Struct({
	panelId: Schema.String,
	pictures: Schema.Array(Schema.String),
});

export const InkingSchema = Schema.Struct({
	/** The panel being drawn. */
	drawn: Schema.NullOr(BeforeSchema),
	/** The panel whose drawing has just ended with a new picture. */
	inked: Schema.NullOr(BeforeSchema),
});
export type Inking = typeof InkingSchema.Type;

const picturesOf = (comic: Comic, panelId: string) => {
	const image = comic.panels.find(({ id }) => id === panelId)?.image;
	return [image?.portrait?.src, image?.landscape?.src].filter((src) => src !== undefined);
};

/** The effect as the editor opens, over a drawing that may already run. */
export const inkingFrom = (comic: Comic, drawing: string | null): Inking => ({
	drawn: drawing === null ? null : { panelId: drawing, pictures: picturesOf(comic, drawing) },
	inked: null,
});

/**
 * The effect after the comic, the drawing or the selection changed. A drawing that ended with a
 * new picture starts it; choosing something else, or drawing that panel again, ends it.
 */
export const inkingAfter = (
	{ drawn, inked }: Inking,
	comic: Comic,
	drawing: string | null,
	chose: boolean,
): Inking => {
	if (drawn !== null && drawn.panelId === drawing) {
		return { drawn, inked: chose ? null : inked };
	}
	const ended =
		drawn !== null && picturesOf(comic, drawn.panelId).some((src) => !drawn.pictures.includes(src));
	const kept = chose || inked?.panelId === drawing ? null : inked;
	return { ...inkingFrom(comic, drawing), inked: ended && !chose ? drawn : kept };
};

/** The picture a cell shows, if it is the one being inked: not one the panel had before. */
export const newPicture = (
	inked: Inking['inked'],
	panelId: string,
	shown: PanelImageAsset | undefined,
) =>
	inked?.panelId === panelId && shown !== undefined && !inked.pictures.includes(shown.src)
		? shown
		: undefined;
