import { readString } from '#lib/forms/form-data.ts';
import { PanelDestinationSchema, type PanelDestination } from '#lib/types/comic-pages.ts';
import { z, type ZodSafeParseResult } from 'zod';

/** The destination select's name; its value is `encodeDestination` of the place. */
export const DESTINATION_VALUE_KEY = 'destination';

/** "2-1" is slot 1 of page 2, "2-side" the side of page 2. */
export function encodeDestination(destination: PanelDestination): string {
	return 'side' in destination
		? `${destination.page}-side`
		: `${destination.page}-${destination.slot}`;
}

export function decodeDestination(value: string | undefined): PanelDestination | undefined {
	const match = /^(\d+)-(side|\d+)$/.exec(value ?? '');
	if (!match) {
		return undefined;
	}
	const page = Number(match[1]);
	return match[2] === 'side' ? { page, side: true } : { page, slot: Number(match[2]) };
}

export const MovePanelValuesSchema = z.object({
	comicId: z.string().min(1),
	panelId: z.string().min(1),
	destination: PanelDestinationSchema,
});
export type MovePanelValues = z.output<typeof MovePanelValuesSchema>;

export function decodeMovePanelValues(formData: FormData) {
	return {
		comicId: readString(formData, 'comicId'),
		panelId: readString(formData, 'panelId'),
		destination: decodeDestination(readString(formData, DESTINATION_VALUE_KEY)),
	};
}

export function getMovePanelValues(formData: FormData): ZodSafeParseResult<MovePanelValues> {
	return MovePanelValuesSchema.safeParse(decodeMovePanelValues(formData));
}
