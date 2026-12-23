// The installed app's first frame (#834): the icon's "T", as the phone's launch picture shows
// it, until the app is there. Vite writes it into index.html (vite.config.ts), ahead of the
// stylesheet and every script, so it needs nothing that isn't on the phone yet. That is why it
// repeats the header's colours, which `startup.feature` holds to the tokens.
import { readFileSync } from 'node:fs';
import { m } from '#lib/paraglide/messages.js';
import { localStorageKey } from '#lib/paraglide/runtime.js';
import { THEME_SCRIPT } from '../styles/theme-script';
import { LAUNCH_IMAGES } from './launch-images';

/** `--surface` and `--on-surface` (tokens.css), which the header and its text have. */
export const STARTUP_COLOURS = {
	light: { ground: '#ffffff', mark: '#18181b' },
	dark: { ground: '#09090b', mark: '#fafafa' },
} as const;

/** The icon's side in CSS pixels, in the launch pictures too, so the handover doesn't show. */
export const ICON_SIDE = 216;

/** The "T" in the icon. This module runs in Node only: as the page is built, and in tests. */
export const ICON_PATH = (() => {
	const [, path] = / d="([^"]+)"/.exec(readFileSync('static/icon.svg', 'utf8')) ?? [];
	if (path === undefined) {
		throw new Error('static/icon.svg has no path');
	}
	return path;
})();

const { light, dark } = STARTUP_COLOURS;
const GROUND = `light-dark(${light.ground},${dark.ground})`;

// The page's own rules are in the lowest layer, so the app's win as soon as they are there. The
// ground is the whole page's while the first frame exists: a browser tab, which doesn't show the
// frame, paints before the stylesheet arrives too, and must not flash white in dark. The frame's
// rules are in no layer: the app's reset arrives under it and must not move it.
const STYLE = `@layer startup{
:root{color-scheme:light dark}
:root[data-theme=light]{color-scheme:light}
:root[data-theme=dark]{color-scheme:dark}
:root:has(#startup){background:${GROUND}}
}
#startup{display:none;position:fixed;inset:0;z-index:1;background:${GROUND};color:light-dark(${light.mark},${dark.mark});font:1rem/1.5 system-ui,sans-serif;text-align:center}
#startup svg{position:absolute;inset:calc(var(--startup-up,0px)*-1) 0 0;margin:auto;width:${ICON_SIDE}px;height:${ICON_SIDE}px;fill:currentColor}
#startup p{position:absolute;inset:calc(50% + ${ICON_SIDE / 2}px) 1rem auto;margin:0}
#startup p:first-of-type{clip-path:inset(50%)}
#startup p:last-of-type{visibility:hidden;animation:startup-slow 0s 8s forwards}
#startup a{display:table;margin:1rem auto;padding:.625rem 1.25rem;border:1px solid;border-radius:.375rem;color:inherit;text-decoration:none}
#startup a:focus-visible{outline:3px solid;outline-offset:2px}
@media (display-mode:standalone){#startup{display:block}}
@keyframes startup-slow{to{visibility:visible}}`.replaceAll('\n', '');

const TEXTS = Object.fromEntries(
	(['en', 'sv-se'] as const).map((locale) => [
		locale,
		[m.openingTusch({}, { locale }), m.startupSlow({}, { locale }), m.reload({}, { locale })],
	]),
);

// The texts in the language the app will choose: the stored one, or the browser's first that
// it has (Paraglide's `localStorage` and `preferredLanguage`). They are written in after the
// live region exists, or a screen reader wouldn't announce them. An iPhone's page starts under
// the status bar and its launch picture doesn't: the "T" moves up by half the difference.
const SCRIPT = `(function(){var s=document.getElementById('startup'),t=${JSON.stringify(TEXTS)},l;try{l=localStorage.getItem(${JSON.stringify(localStorageKey)})}catch(e){}l=[l].concat(navigator.languages).map(function(x){x=String(x).toLowerCase();return t[x]?x:x.split('-')[0]}).filter(function(x){return t[x]})[0]||'en';if(navigator.standalone&&innerHeight>innerWidth)s.style.setProperty('--startup-up',screen.height-innerHeight+'px');s.lang=l;s.querySelector('a').textContent=t[l][2];s.querySelector('b').replaceWith(t[l][1]);setTimeout(function(){s.querySelector('p').textContent=t[l][0]})})()`;

// "Reload" is a plain link to this address, so it works when no script of the app's came.
const SCREEN = `<div id="startup"><svg viewBox="0 0 512 512" aria-hidden="true"><path d="${ICON_PATH}"/></svg><p role="status"></p><p role="status"><b></b><a href=""></a></p></div><script>${SCRIPT}</script>`;

const LINKS = LAUNCH_IMAGES.map(
	({ href, media }) => `<link rel="apple-touch-startup-image" media="${media}" href="${href}">`,
).join('');

/** Replaces `pattern`, or fails the build: index.html no longer has what this relies on. */
function swap(html: string, pattern: RegExp, by: (match: string) => string): string {
	if (!pattern.test(html)) {
		throw new Error(`index.html has no ${pattern}`);
	}
	return html.replace(pattern, by);
}

/**
 * Asks for a stylesheet from a script: a tag in <head> would hold back the first paint until it
 * arrives, and one in <body> would come after the styles of screens loaded later and win over
 * them. The app waits for it itself (`stylesLoaded`).
 */
const loader = (href: string) =>
	`<script>(function(l){l.rel='stylesheet';l.crossOrigin='';l.href=${JSON.stringify(href)};document.head.append(l)})(document.createElement('link'))</script>`;

/** index.html with the theme script, the launch pictures' links and the first frame in it. */
export function withStartup(html: string): string {
	const stylesheets = [...html.matchAll(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g)];
	const lean = stylesheets.reduce((page, [link]) => page.replace(link, ''), html);
	const loaders = stylesheets.map(([, href]) => loader(href ?? '')).join('');
	const headed = swap(
		lean,
		/<meta name="theme-color"[^>]*>/,
		(meta) => `${meta}<script>${THEME_SCRIPT}</script><style>${STYLE}</style>${loaders}${LINKS}`,
	);
	return swap(headed, /<div id="app">/, (app) => `${SCREEN}${app}`);
}
