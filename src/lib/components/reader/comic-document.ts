// The downloaded comic as one HTML document: no script, its pictures, fonts and styles in it,
// so it opens offline with no request (REQ-88-2). The browser builds it, with a stylesheet of
// the app's own tokens, reset, base and print rules and the Reader's modules, so it looks as
// the Reader does and follows the system colour scheme of whoever opens it (REQ-419-7).
import interFont from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?inline';
import bangersFont from '@fontsource/bangers/files/bangers-latin-400-normal.woff2?inline';
import base from '../../../styles/base.css?inline';
import print from '../../../styles/print.css?inline';
import reset from '../../../styles/reset.css?inline';
import tokens from '../../../styles/tokens.css?inline';
import looks from '../box-looks/box-looks.module.css?inline';
import storedImage from '../stored-image/stored-image.module.css?inline';
import reader from './reader.module.css?inline';

/** The two fonts the Reader uses, their Latin letters only (Swedish included). */
const fonts = `@layer base {
@font-face { font-family: 'Inter Variable'; font-style: normal; font-display: swap; font-weight: 100 900; src: url(${interFont}) format('woff2-variations'); }
@font-face { font-family: 'Bangers'; font-style: normal; font-display: swap; font-weight: 400; src: url(${bangersFont}) format('woff2'); }
}`;

const STYLESHEET = [
	'@layer reset, tokens, base, kit, components, utilities;',
	fonts,
	reset,
	tokens,
	base,
	print,
	storedImage,
	looks,
	reader,
].join('\n');

/** Nothing may load from elsewhere: only the pictures, fonts and styles inside it. */
const POLICY = "default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'";

const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);

/** Characters no file system takes in a name; each becomes "-" (REQ-88-1). */
const UNSAFE_IN_NAME = /[\\/:*?"<>|]/g;

/** The file's name: the comic's title, made safe, as an .html file (REQ-88-1). */
export const fileNameOf = (title: string) => `${title.replace(UNSAFE_IN_NAME, '-')}.html`;

/** The whole document around the comic's rendered markup. */
export const comicDocument = ({
	lang,
	title,
	body,
}: {
	readonly lang: string;
	readonly title: string;
	readonly body: string;
}) =>
	[
		'<!DOCTYPE html>',
		`<html lang="${escapeHtml(lang)}">`,
		'<head>',
		'<meta charset="utf-8">',
		`<meta http-equiv="Content-Security-Policy" content="${POLICY}">`,
		'<meta name="viewport" content="width=device-width, initial-scale=1">',
		'<meta name="color-scheme" content="light dark">',
		`<title>${escapeHtml(title)}</title>`,
		`<style>${STYLESHEET}</style>`,
		'</head>',
		`<body>${body}</body>`,
		'</html>',
	].join('\n');
