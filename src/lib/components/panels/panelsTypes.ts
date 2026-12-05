import { CharacterSchema, ComicSchema, ComicStyleEnum, PanelSchema } from '#lib/types/index.ts';
import { z } from 'zod';
import { PanelPropsSchema } from '../panel/panelTypes';

export const PanelsPropsSchema = z.object({
	panels: z.array(PanelSchema),
	comicId: z.string(),
	comicTitle: z.string(),
	current: PanelPropsSchema.pick({ panel: true }).merge(
		z.object({
			index: z.number(),
		}),
	),
	style: ComicStyleEnum,
	customStyle: ComicSchema.shape.customStyle,
	comicInstructions: ComicSchema.shape.instructions,
	characters: z.array(CharacterSchema),
});

export type PanelsProps = z.infer<typeof PanelsPropsSchema>;
