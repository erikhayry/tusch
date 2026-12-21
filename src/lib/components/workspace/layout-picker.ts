// A page's layout picker, as the workspace's right panel and page mode draw it: a Kit toggle
// group with a small picture of each layout's cells (REQ-595-1, #798).
import type { Html } from 'effect/ui/html';
import { makeToggleGroup } from 'effect/ui/kit';
import {
	type Comic,
	type PageLayout,
	PageLayoutSchema,
	PANELS_PER_LAYOUT,
} from '#lib/types/comic.ts';
import { LAYOUT_NAMES, layoutsFor } from './page-layouts';
import styles from './layout-picker.module.css';
import kit from '../kit/controls.module.css';

const LayoutGroup = makeToggleGroup({ value: PageLayoutSchema });

/**
 * The layouts the comic's images fit, the page's own pressed. A layout they no longer fit is
 * pressed by none, and the misfit note says why (REQ-595-2). Pressing the pressed one emits no
 * layout, which the owner ignores, so a page always keeps one.
 */
export const layoutPicker = <M>(
	h: Html.H<M>,
	options: {
		readonly key: string;
		readonly comic: Pick<Comic, 'imageFormat'>;
		readonly layout: PageLayout;
		readonly label: string;
		readonly onPick: (layout: PageLayout | undefined) => M;
	},
) => {
	const layouts = layoutsFor(options.comic);
	return LayoutGroup(h, {
		key: options.key,
		props: {
			value: layouts.includes(options.layout) ? [options.layout] : [],
			items: layouts.map((value) => ({ value })),
		},
		onEmit: ({ value: [layout] }) => options.onPick(layout),
		view: (group) =>
			group.root(h.div.class(styles.choices).attr('aria-label', options.label)).children(
				layouts.map((layout) =>
					group.item({ element: h.button.class(kit.button), value: layout }).children(
						h.span
							.class(styles.icon)
							.attrs({ 'data-layout': layout, 'aria-hidden': 'true' })
							.children(
								Array.from({ length: PANELS_PER_LAYOUT[layout] }, (_, cell) =>
									h.span.key(String(cell)).class(styles.iconCell),
								),
							),
						LAYOUT_NAMES[layout](),
					),
				),
			),
	});
};
