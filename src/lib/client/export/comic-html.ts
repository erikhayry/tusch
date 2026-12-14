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
import { ImageFormatEnum, type ImageFormat } from '#lib/types/index.ts';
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
	captions: z.array(z.string()),
	dialogue: z.array(SpeechLineSchema),
	image: z.optional(EmbeddedImageSchema),
});

export const ExportedComicSchema = z.object({
	title: z.string(),
	lang: z.string(),
	imageFormat: ImageFormatEnum,
	looks: ComicBoxLooksSchema,
	cover: z.optional(EmbeddedImageSchema),
	panels: z.array(ExportedPanelSchema),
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

function renderImage(image: EmbeddedImage): string {
	const { alt, portrait, landscape } = image;
	if (portrait && landscape) {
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

/** Captions top-left and speech bottom over the picture, or stacked below it (as PanelBoxes). */
function renderBoxes(
	panel: z.infer<typeof ExportedPanelSchema>,
	overlay: boolean,
	looks: ComicBoxLooks,
): string {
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
	return `<div class="boxes${overlay ? ' overlay' : ''}">${captions}${speech}</div>`;
}

function renderPanel(
	panel: z.infer<typeof ExportedPanelSchema>,
	number: number,
	imageFormat: ImageFormat,
	looks: ComicBoxLooks,
): string {
	const heading = `<h2 class="visually-hidden">${escapeHtml(m.panel({ number }))}</h2>`;
	if (!panel.image) {
		return `<section>${heading}${renderBoxes(panel, false, looks)}</section>`;
	}
	const phone = isPhoneShaped(panel.image, imageFormat) ? ' phone' : '';
	return `<section>${heading}<div class="picture${phone}">${renderImage(panel.image)}${renderBoxes(panel, true, looks)}</div></section>`;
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
 * One self-contained HTML document that looks like the viewer: no script, form, button or
 * link, every image a `data:` URL and the CSS inlined (REQ-88-2). Pure: it reads no storage.
 */
export function renderComicHtml(comic: ExportedComic): string {
	const title = escapeHtml(comic.title);
	// A cover has a panel's shape (REQ-459); without one the file has no frame, as with a panel
	// that has no image.
	const cover = comic.cover ? renderImage(comic.cover) : '';
	const coverPhone = isPhoneShaped(comic.cover, comic.imageFormat) ? ' phone' : '';
	const coverBox = comic.cover ? ` picture${coverPhone}` : '';
	const coverTitleClass = comic.cover ? ' class="overlay"' : '';
	const { looks } = comic;
	const titleStyle = titleBoxStyle(looks.caption);
	const panels = comic.panels
		.map((panel, index) => renderPanel(panel, index + 1, comic.imageFormat, looks))
		.join('');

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
<div class="cover${coverBox}">${cover}<h1${coverTitleClass} style="${titleStyle}">${title}</h1></div>
${panels}
</main>
</body>
</html>
`;
}
