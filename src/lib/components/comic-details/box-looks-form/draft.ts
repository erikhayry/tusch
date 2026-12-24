// The looks as the form shows them: what was changed here, over what is saved.
import { isColourCode, normaliseColourCode } from '#lib/features/comics/contracts/set-box-looks.ts';
import type { BoxLooks, Comic } from '#lib/types/comic.ts';
import { boxLookStylesOf } from '../../box-looks/box-looks';
import type { BoxLooksFormModel, LookKind } from './model';

const COLOUR_KEY = { caption: 'captionColour', speech: 'speechColour' } as const;
const RADIUS_KEY = { caption: 'captionRadius', speech: 'speechRadius' } as const;

/** The form's view of one box: what it shows now, saved or changed here. */
export const draftOf = (model: BoxLooksFormModel, saved: BoxLooks, kind: LookKind) => {
	const savedColour = saved[COLOUR_KEY[kind]];
	const own = model.own[kind] ?? savedColour !== undefined;
	const code = model.codes[kind] ?? savedColour ?? '';
	const look = model.picked[kind] ?? saved[kind];
	// The user's own radius, unless they chose the look's corners again (#786).
	const radius = model.lookRadius[kind]
		? undefined
		: (model.radii[kind] ?? saved[RADIUS_KEY[kind]]);
	return { look, own, code, radius };
};

/** The looks as they would be saved, with each own colour only while it is on and valid. */
export const draftLooks = (model: BoxLooksFormModel, comic: Comic): BoxLooks => {
	const saved = boxLookStylesOf(comic);
	const caption = draftOf(model, saved, 'caption');
	const speech = draftOf(model, saved, 'speech');
	const colour = (draft: typeof caption) =>
		draft.own && isColourCode(draft.code) ? normaliseColourCode(draft.code) : undefined;
	const captionColour = colour(caption);
	const speechColour = colour(speech);
	return {
		caption: caption.look,
		speech: speech.look,
		...(captionColour !== undefined && { captionColour }),
		...(speechColour !== undefined && { speechColour }),
		...(caption.radius !== undefined && { captionRadius: caption.radius }),
		...(speech.radius !== undefined && { speechRadius: speech.radius }),
	};
};
