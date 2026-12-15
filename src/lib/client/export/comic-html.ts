import {
	ComicBoxLooksSchema,
	type BoxBorder,
	type BoxColour,
	type BoxLook,
	type BoxShape,
	type ComicBoxLooks,
	ownTextColour,
} from '#lib/components/panelBoxes/boxLooks.ts';
import { SpeechLineSchema } from '#lib/components/panelBoxes/panelBoxesTypes.ts';
import { m } from '#lib/paraglide/messages.js';
import { isPhoneShaped } from '#lib/types/image-variants.ts';
import {
	ComicLayoutEnum,
	ImageFormatEnum,
	PageLayoutEnum,
	type ImageFormat,
	type PageLayout,
} from '#lib/types/index.ts';
import { z } from 'zod';
import appCss from '../../../app.css?raw';
import documentCss from './comic-document.css?raw';

// One embedded file: a `data:` URL plus the stored size, which reserves the box (as the viewer does).
const EmbeddedVariantSchema = z.object({
	src: z.string(),
	width: z.number(),
	height: z.number(),
});

/** A cover or panel image with every readable variant embedded; at least one is set. */
export const EmbeddedImageSchema = z.object({
	alt: z.string(),
	portrait: z.optional(EmbeddedVariantSchema),
	landscape: z.optional(EmbeddedVariantSchema),
});
export type EmbeddedImage = z.infer<typeof EmbeddedImageSchema>;

export const ExportedPanelSchema = z.object({
	/** The panel's number in the comic, which the file keeps even when a panel on the side is left out. */
	number: z.number().int(),
	captions: z.array(z.string()),
	dialogue: z.array(SpeechLineSchema),
	image: z.optional(EmbeddedImageSchema),
});

/** A page's slots in cell order: the panel in each, or null for an empty cell (REQ-593-1). */
export const ExportedPageSchema = z.object({
	layout: PageLayoutEnum,
	slots: z.array(ExportedPanelSchema.nullable()),
});

export const ExportedComicSchema = z.object({
	title: z.string(),
	lang: z.string(),
	imageFormat: ImageFormatEnum,
	looks: ComicBoxLooksSchema,
	/** A quick strip has no cover and its panels in one row (REQ-585-1). */
	layout: z.optional(ComicLayoutEnum),
	cover: z.optional(EmbeddedImageSchema),
	pages: z.array(ExportedPageSchema),
});
export type ExportedComic = z.infer<typeof ExportedComicSchema>;

/** Characters that aren't allowed in file names on common systems, and control characters. */
const UNSAFE_FILE_NAME_CHARACTERS = /[\\/:*?"<>|]|\p{Cc}/gu;

/** A download's file name: the title (or "Untitled comic") with unsafe characters replaced. */
export function comicFileName(title: string, extension: string = 'html'): string {
	const name = title.trim().replace(UNSAFE_FILE_NAME_CHARACTERS, '-') || m.untitledComic();
	return `${name}.${extension}`;
}

const HTML_ESCAPES: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&#39;',
};

export function escapeHtml(value: string): string {
	return value.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character] ?? character);
}

/**
 * `portraitOnScreen` is a grid cell too narrow for the landscape file: it shows the portrait
 * one on a landscape screen too (REQ-496-5), as PanelPicture does.
 */
function renderImage(image: EmbeddedImage, portraitOnScreen = false): string {
	const { alt, portrait, landscape } = image;
	if (portrait && landscape && !portraitOnScreen) {
		// The browser picks the file by orientation (REQ-103-5); `screen` keeps print on the
		// portrait file (REQ-89-4). The <img> is sized from the portrait file, as in the viewer,
		// so the box is reserved.
		return `<picture><source media="screen and (orientation: landscape)" srcset="${escapeHtml(landscape.src)}"><img src="${escapeHtml(portrait.src)}" width="${portrait.width}" height="${portrait.height}" alt="${escapeHtml(alt)}"></picture>`;
	}
	const only = portrait ?? landscape;
	if (!only) {
		return '';
	}
	return `<img src="${escapeHtml(only.src)}" width="${only.width}" height="${only.height}" alt="${escapeHtml(alt)}">`;
}

const COLOUR_VARS: Record<BoxColour, { background: string; text: string }> = {
	secondary: { background: 'var(--secondary)', text: 'var(--secondary-foreground)' },
	card: { background: 'var(--card)', text: 'var(--card-foreground)' },
	muted: { background: 'var(--muted)', text: 'var(--foreground)' },
	accent: { background: 'var(--accent)', text: 'var(--accent-foreground)' },
	ink: { background: 'var(--secondary-foreground)', text: 'var(--secondary)' },
};
const BORDER_WIDTHS: Record<BoxBorder, string> = {
	none: '0',
	thin: 'var(--doc-border-thin)',
	thick: 'var(--doc-border)',
};
const RADII: Record<BoxShape, string> = {
	square: '0',
	rounded: 'var(--doc-radius-bubble)',
	oval: 'var(--doc-radius-oval)',
};

/** A box's look as inline CSS, the same look the reader gives it with Tailwind (boxLooks.ts). */
function boxStyle(look: BoxLook): string {
	const { background, text } =
		look.ownColour === undefined
			? COLOUR_VARS[look.colour]
			: { background: look.ownColour, text: ownTextColour(look.ownColour) };
	const declarations = [
		`background:${background}`,
		`color:${text}`,
		`border-width:${BORDER_WIDTHS[look.border]}`,
		'border-style:solid',
		'border-color:var(--foreground)',
		`border-radius:${RADII[look.shape]}`,
	];
	if (look.italic) {
		declarations.push('font-style:italic');
	}
	if (look.capitals) {
		declarations.push('text-transform:uppercase');
	}
	if (look.bold) {
		declarations.push('font-weight:bold');
	}
	return declarations.join(';');
}

/** The title box's colours: the caption's, swapped (REQ-283-5), as the reader gives them. */
function titleBoxStyle(caption: BoxLook): string {
	const { background, text } =
		caption.ownColour === undefined
			? COLOUR_VARS[caption.colour]
			: { background: caption.ownColour, text: ownTextColour(caption.ownColour) };
	return `background:${text};color:${background}`;
}

/**
 * Captions top-left and speech bottom over the picture (as PanelBoxes). A panel with no image
 * still has its box, so a grid cell or a screen-tall panel keeps its shape.
 */
function renderBoxes(panel: z.infer<typeof ExportedPanelSchema>, looks: ComicBoxLooks): string {
	const captions =
		panel.captions.length > 0
			? `<ul class="captions">${panel.captions.map((caption) => `<li class="box" style="${boxStyle(looks.caption)}">${escapeHtml(caption)}</li>`).join('')}</ul>`
			: '';
	const speech =
		panel.dialogue.length > 0
			? `<ul class="speech">${panel.dialogue
					.map(
						({ speaker, text }) =>
							`<li class="box" style="${boxStyle(looks.speech)}">${speaker ? `<strong>${escapeHtml(speaker)}</strong> ` : ''}${escapeHtml(text)}</li>`,
					)
					.join('')}</ul>`
			: '';
	return `<div class="boxes overlay">${captions}${speech}</div>`;
}

/**
 * A grid cell's picture shape on a landscape screen and in print, by the cell's slot in its
 * page (pageLayoutClasses.ts). Mirrored in comic-document.css.
 */
type CellShape = 'wide' | 'tall' | 'square' | 'strip';
const CELL_SHAPES: Record<PageLayout, CellShape[]> = {
	one: [],
	'two-stacked': ['wide', 'wide'],
	'two-side-by-side': ['tall', 'tall'],
	'big-and-two-small': ['wide', 'tall', 'tall'],
	'four-grid': ['square', 'square', 'square', 'square'],
};

function renderPanel(
	panel: z.infer<typeof ExportedPanelSchema>,
	number: number,
	imageFormat: ImageFormat,
	looks: ComicBoxLooks,
	shape: CellShape | undefined,
): string {
	const heading = `<h2 class="visually-hidden">${escapeHtml(m.panel({ number }))}</h2>`;
	const section = shape ? `<section class="${shape}">` : '<section>';
	// A grid cell has its own shape, so it doesn't take the phone-shaped box of a lone panel.
	const phone = !shape && isPhoneShaped(panel.image, imageFormat) ? ' phone' : '';
	const image = panel.image
		? renderImage(panel.image, shape !== undefined && shape !== 'wide')
		: '';
	return `${section}${heading}<div class="picture${phone}">${image}${renderBoxes(panel, looks)}</div></section>`;
}

/**
 * The theme from app.css, for a file with no build step and no script (REQ-88-2): its light
 * `:root` block, and its dark block, which mode-watcher switches on in the app, as a media
 * query that follows the system scheme of whoever opens the file (REQ-419-7). Like the app's,
 * the dark values are for the screen only, so the file prints on light paper (REQ-89-2).
 */
function documentThemeCss(css: string): string {
	const light = /^:root \{[^}]*\}/m.exec(css)?.[0] ?? '';
	const dark = /^\t\.dark \{([^}]*)\}/m.exec(css)?.[1] ?? '';
	return `${light}\n@media screen and (prefers-color-scheme: dark) {\n:root {${dark}}\n}`;
}

/**
 * A cell with no panel: it keeps its place and shape in the grid, so the panels beside it stay
 * where they are, and it prints blank (REQ-593-1).
 */
function renderEmptyCell(shape: CellShape | undefined): string {
	const section = shape ? `<section class="${shape}">` : '<section>';
	return `${section}<div class="picture"></div></section>`;
}

/** A quick strip: its title, then every panel in one row, in reading order (REQ-585-1). */
function renderStrip(comic: ExportedComic, title: string): string {
	const panels = comic.pages.flatMap((page) =>
		page.slots.flatMap((panel) => (panel ? [panel] : [])),
	);
	const rendered = panels
		.map((panel) => renderPanel(panel, panel.number, comic.imageFormat, comic.looks, 'strip'))
		.join('');
	const titleStyle = titleBoxStyle(comic.looks.caption);
	return `<h1 style="${titleStyle}">${title}</h1>\n<div class="page page-strip">${rendered}</div>`;
}

/** A comic: its cover, then its pages (REQ-459, REQ-496). */
function renderComicBody(comic: ExportedComic, title: string): string {
	// A cover has a panel's shape (REQ-459); without one the file has no frame, as with a panel
	// that has no image.
	const cover = comic.cover ? renderImage(comic.cover) : '';
	const coverPhone = isPhoneShaped(comic.cover, comic.imageFormat) ? ' phone' : '';
	const coverBox = comic.cover ? ` picture${coverPhone}` : '';
	const coverTitleClass = comic.cover ? ' class="overlay"' : '';
	const { looks } = comic;
	const titleStyle = titleBoxStyle(looks.caption);
	const pages = comic.pages
		.map(({ layout, slots }) => {
			const shapes = CELL_SHAPES[layout];
			const rendered = slots
				.map((panel, slot) =>
					panel
						? renderPanel(panel, panel.number, comic.imageFormat, looks, shapes[slot])
						: renderEmptyCell(shapes[slot]),
				)
				.join('');
			return `<div class="page page-${layout}">${rendered}</div>`;
		})
		.join('');
	return `<div class="cover${coverBox}">${cover}<h1${coverTitleClass} style="${titleStyle}">${title}</h1></div>
${pages}`;
}

/**
 * One self-contained HTML document that looks like the viewer: no script, form, button or
 * link, every image a `data:` URL and the CSS inlined (REQ-88-2). Pure: it reads no storage.
 */
export function renderComicHtml(comic: ExportedComic): string {
	const title = escapeHtml(comic.title);
	const body =
		comic.layout === ComicLayoutEnum.enum.strip
			? renderStrip(comic, title)
			: renderComicBody(comic, title);

	return `<!doctype html>
<html lang="${escapeHtml(comic.lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>${documentThemeCss(appCss)}
${documentCss}</style>
</head>
<body class="reader">
<main>
${body}
</main>
</body>
</html>
`;
}
