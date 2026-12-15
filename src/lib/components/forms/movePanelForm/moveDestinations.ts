import { encodeDestination } from '#lib/features/comics/contracts/movePanel.ts';
import { m } from '#lib/paraglide/messages.js';
import type { PlacedPage } from '#lib/types/comic-pages.ts';

/**
 * Every place the panel can move to: each page's slots, then its side, in page order. The place
 * the panel is in is left out, since moving there changes nothing.
 */
export function moveDestinations(pages: readonly PlacedPage[], panelId: string) {
	return pages.flatMap((page) => {
		const slots = page.slots.flatMap((placed, index) =>
			placed?.panel.id === panelId
				? []
				: [
						{
							value: encodeDestination({ page: page.number, slot: index + 1 }),
							label: m.moveToSlot({ page: page.number, slot: index + 1 }),
						},
					],
		);
		const onSide = page.side.some(({ panel }) => panel.id === panelId);
		return onSide
			? slots
			: [
					...slots,
					{
						value: encodeDestination({ page: page.number, side: true }),
						label: m.moveToSide({ page: page.number }),
					},
				];
	});
}
