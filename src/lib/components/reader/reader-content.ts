import { Schema } from 'effect';
import type { View } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { m } from '#lib/paraglide/messages.js';
import {
	ComicSchema,
	isPanelsComic,
	type Panel,
	type ResponsivePanelImage,
} from '#lib/types/comic.ts';
import { boxLookOf, bylineOf } from '../box-looks/box-looks';
import { StoredImage } from '../stored-image/stored-image';
import { ReaderPicture } from './reader-picture';
import {
	imageFormatOf,
	isPhoneShaped,
	isPortraitPanel,
	readPages,
	readPanels,
} from './reading-order';
import layouts from './pages.module.css';
import styles from './reader.module.css';

/** Adds a box look's inline style (a user's own colour), when it has one. */
const styled = <B extends { readonly attr: (name: 'style', value: string) => B }>(
	box: B,
	style: string | null,
) => (style === null ? box : box.attr('style', style));

/** An empty panel's frame colour, cycled by its number; the cover has its own. */
const TONES = [styles.tone1, styles.tone2, styles.tone3] as const;

/**
 * The comic as a reader sees it: the cover with the title over it, then each panel in
 * reading order (docs/v2/ux-proposal.md, "Reader"). Every picture is about a screen tall and
 * as wide as the Reader, cropped to fill; on a landscape screen a portrait-only picture is a
 * centred box in a phone's shape (REQ-417, REQ-459). Captions sit over the top of a picture
 * and speech over its bottom, in the comic's box looks (REQ-283, REQ-482). The Reader and the
 * downloaded file both draw it, so they match (REQ-88).
 */
export const ReaderContent = Html.component({
	name: 'ReaderContent',
	props: Schema.Struct({ title: Schema.String, comic: ComicSchema }),
	model: Schema.Struct({}),
	message: Schema.Never,
}).make({
	init: () => ({}),
	update: ($) => $.model,
	view: (h) => {
		const { comic, title } = h.props;
		const byline = bylineOf(comic);
		const format = imageFormatOf(comic);
		const panelsOnly = isPanelsComic(comic);

		const looks = {
			caption: boxLookOf(comic, 'caption'),
			speech: boxLookOf(comic, 'speech'),
			title: boxLookOf(comic, 'title'),
			writer: boxLookOf(comic, 'writer'),
		};

		/** A tall cell shows the portrait image on every screen; others pick by orientation. */
		const image = (picture: ResponsivePanelImage, tall: boolean) => {
			const { portrait, landscape, alt } = picture;
			if (portrait !== undefined && landscape !== undefined && !tall) {
				return ReaderPicture(h, {
					key: `${portrait.src}|${landscape.src}`,
					props: { portrait, landscape, alt },
				});
			}
			const shown = portrait ?? landscape;
			return shown === undefined
				? null
				: StoredImage(h, {
						key: shown.src,
						props: { src: shown.src, alt, width: shown.width, height: shown.height },
					});
		};

		/** A picture's box: its image, or an empty frame in `tone`, under what sits over it. */
		const frame = (
			picture: ResponsivePanelImage | undefined,
			tone: string,
			tall: boolean,
			...over: View.Children<never, never>
		) =>
			h.div
				.class(
					styles.frame,
					layouts.frame,
					(isPhoneShaped(picture, format) || (tall && panelsOnly)) && styles.phone,
				)
				.children(
					picture === undefined
						? h.div.class(styles.empty, tone).attr('aria-hidden', 'true')
						: image(picture, tall),
					...over,
				);

		const speakerOf = (characterId: string) =>
			comic.characters.find(({ id }) => id === characterId)?.name;

		/** Captions over the top, then speech over the bottom, in reading order (REQ-283-1). */
		const boxes = (panel: Panel) =>
			h.div.class(styles.boxes, layouts.boxes).children(
				panel.captions.length === 0
					? null
					: h.ul
							.class(styles.captions, layouts.captions)
							.children(
								...panel.captions.map((caption) =>
									styled(h.li.class(...looks.caption.classes), looks.caption.style).children(
										caption,
									),
								),
							),
				panel.dialogue.length === 0
					? null
					: h.ul.class(styles.speech).children(
							...panel.dialogue.map(({ characterId, text }) => {
								// A line of someone no longer in the comic shows its text alone (REQ-283-3).
								const speaker = speakerOf(characterId);
								return styled(h.li.class(...looks.speech.classes), looks.speech.style).children(
									speaker === undefined ? null : h.strong(speaker),
									speaker === undefined ? null : ' ',
									text,
								);
							}),
						),
			);

		const tone = (number: number) => TONES[(number - 1) % TONES.length] ?? styles.tone1;

		// A quick strip has no cover: its title sits above its panels, which share one row on a
		// wide screen and in print, and wrap on a phone (REQ-585-1 … REQ-585-4). Each shows its
		// portrait image.
		if (comic.layout === 'strip') {
			return h.div.class(styles.content).children(
				h.h1.class(styles.stripTitle).children(title),
				byline === null ? null : h.p.class(styles.stripWriter).children(byline),
				h.div.class(styles.strip).children(
					readPanels(comic).map(({ panel, number }) =>
						h.section
							.key(panel.id)
							.class(styles.stripPanel)
							.children(
								h.h2.class(styles.visuallyHidden).children(m.panelNumber({ number })),
								frame(panel.image, tone(number), true, boxes(panel)),
							),
					),
				),
			);
		}

		return h.div.class(styles.content).children(
			// The title is a box over the top of the cover, in the caption look's colours swapped
			// (REQ-283-5); without a cover, it sits over a frame in the cover's colour.
			h.div
				.class(styles.cover)
				.children(
					frame(
						comic.cover,
						styles.coverTone,
						false,
						h.div
							.class(styles.title)
							.children(
								styled(h.h1.class(...looks.title.classes), looks.title.style).children(title),
								byline === null
									? null
									: styled(h.p.class(...looks.writer.classes), looks.writer.style).children(byline),
							),
					),
				),
			// Each page holds its panels in its layout's cells, on every screen and in print
			// (REQ-496-5, REQ-496-7, #1029).
			...readPages(comic).map(({ layout, cells }) =>
				h.div
					.key(`page-${cells[0]?.panel.id ?? ''}`)
					.class(layouts.page)
					.attr('data-layout', layout)
					.children(
						cells.map(({ panel, number, slot }) =>
							h.section
								.key(panel.id)
								.class(styles.panel, layouts.panel)
								.attr('data-slot', String(slot))
								.children(
									h.h2.class(styles.visuallyHidden).children(m.panelNumber({ number })),
									frame(
										panel.image,
										tone(number),
										isPortraitPanel(comic, layout, slot),
										boxes(panel),
									),
								),
						),
					),
			),
		);
	},
});
