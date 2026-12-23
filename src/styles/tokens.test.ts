import { assert, describe, it } from '@effect/vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';

type Oklch = { l: number; c: number; h: number };
type Scheme = 'light' | 'dark';

const OKLCH = /oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)/g;

/** Each colour token's light and dark value, read from the `:root` block of tokens.css. */
function readColours(): Map<string, Record<Scheme, Oklch>> {
	const css = readFileSync(path.join(import.meta.dirname, 'tokens.css'), 'utf8');
	const colours = new Map<string, Record<Scheme, Oklch>>();
	postcss.parse(css).walkDecls(/^--/, (decl) => {
		const values = [...decl.value.matchAll(OKLCH)].map(([, l, c, h]) => ({
			l: Number(l),
			c: Number(c),
			h: Number(h),
		}));
		const [light, dark = light] = values;
		if (light && dark) {
			colours.set(decl.prop.slice(2), { light, dark });
		}
	});
	return colours;
}

/** OKLCH to linear sRGB (Björn Ottosson's OKLab matrices), clipped to the sRGB gamut. */
function toLinearSrgb({ l, c, h }: Oklch): [number, number, number] {
	const a = c * Math.cos((h * Math.PI) / 180);
	const b = c * Math.sin((h * Math.PI) / 180);
	const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
	const clip = (value: number) => Math.min(1, Math.max(0, value));
	return [
		clip(4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_),
		clip(-1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_),
		clip(-0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_),
	];
}

/** WCAG 2 relative luminance, from linear sRGB. */
function luminance(colour: Oklch): number {
	const [r, g, b] = toLinearSrgb(colour);
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Oklch, b: Oklch): number {
	const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

const colours = readColours();
const ROLES = [
	'paper',
	'ink',
	'surface',
	'card',
	'muted',
	'primary',
	'secondary',
	'accent',
	'danger',
	'focus',
	'border',
	'print-paper',
] as const;
const SCHEMES: Scheme[] = ['light', 'dark'];
/** What a comic draws with (its boxes, title box, page and empty frames), apart from the app. */
const COMIC_ROLES = [
	'comic-paper',
	'comic-white',
	'comic-cream',
	'comic-yellow',
	'comic-cyan',
	'comic-dark',
] as const;
const COMIC_FRAMES = ['comic-frame-1', 'comic-frame-3', 'comic-frame-4', 'comic-frame-5'] as const;

function ratio(foreground: string, background: string, scheme: Scheme): number {
	const fg = colours.get(foreground)?.[scheme];
	const bg = colours.get(background)?.[scheme];
	assert.isDefined(fg, `--${foreground} is not a colour token`);
	assert.isDefined(bg, `--${background} is not a colour token`);
	return fg && bg ? contrast(fg, bg) : 0;
}

describe('tokens.css contrast (REQ-035, REQ-038)', () => {
	describe.each(SCHEMES)('%s scheme', (scheme) => {
		it.each(ROLES)('--on-%s is at least 4.5:1 on --%s', (role) => {
			const value = ratio(`on-${role}`, role, scheme);
			assert.isAtLeast(value, 4.5, `--on-${role} on --${role}: ${value.toFixed(2)}:1`);
		});

		it.each(['paper', 'surface'])('muted text is at least 4.5:1 on --%s', (background) => {
			const value = ratio('on-muted', background, scheme);
			assert.isAtLeast(value, 4.5, `--on-muted on --${background}: ${value.toFixed(2)}:1`);
		});

		it.each(['paper', 'surface', 'muted'])(
			'the focus ring is at least 3:1 on --%s',
			(background) => {
				const value = ratio('focus', background, scheme);
				assert.isAtLeast(value, 3, `--focus on --${background}: ${value.toFixed(2)}:1`);
			},
		);

		it.each(['paper', 'surface'])('borders are at least 3:1 on --%s', (background) => {
			const value = ratio('border', background, scheme);
			assert.isAtLeast(value, 3, `--border on --${background}: ${value.toFixed(2)}:1`);
		});

		it.each(['paper', 'surface', 'card', 'muted'])(
			'accent text is at least 4.5:1 on --%s',
			(background) => {
				const value = ratio('accent-text', background, scheme);
				assert.isAtLeast(value, 4.5, `--accent-text on --${background}: ${value.toFixed(2)}:1`);
			},
		);

		it.each(['danger', 'positive'])('--%s is at least 3:1 on --paper', (role) => {
			const value = ratio(role, 'paper', scheme);
			assert.isAtLeast(value, 3, `--${role} on --paper: ${value.toFixed(2)}:1`);
		});

		it.each(COMIC_ROLES)('--on-%s is at least 4.5:1 on --%s', (role) => {
			const value = ratio(`on-${role}`, role, scheme);
			assert.isAtLeast(value, 4.5, `--on-${role} on --${role}: ${value.toFixed(2)}:1`);
		});

		it.each(COMIC_FRAMES)('comic text on --%s is at least 4.5:1', (frame) => {
			const value = ratio('on-comic-paper', frame, scheme);
			assert.isAtLeast(value, 4.5, `--on-comic-paper on --${frame}: ${value.toFixed(2)}:1`);
		});

		it.each(['comic-paper', 'comic-white'])(
			'comic borders are at least 3:1 on --%s',
			(background) => {
				const value = ratio('comic-border', background, scheme);
				assert.isAtLeast(value, 3, `--comic-border on --${background}: ${value.toFixed(2)}:1`);
			},
		);
	});

	// A pack is one scheme whatever the appearance setting: Noir dark, the others light (#822).
	describe.each([
		['manga', 'light'],
		['noir', 'dark'],
		['pop-art', 'light'],
		['watercolour', 'light'],
		['newspaper-strip', 'light'],
	] as const)('the %s style pack (REQ-822-6)', (pack, scheme) => {
		const token = (name: string) => `pack-${pack}-${name}`;

		it.each([
			['text', 'paper'],
			['text', 'muted'],
			['on-accent', 'accent'],
			['accent-text', 'paper'],
			['accent-text', 'muted'],
		])('its %s is at least 4.5:1 on its %s', (foreground, background) => {
			const value = ratio(token(foreground), token(background), scheme);
			assert.isAtLeast(value, 4.5, `${foreground} on ${background}: ${value.toFixed(2)}:1`);
		});

		// The focus ring is the accent as text.
		it.each(['border', 'accent-text'])('its %s is at least 3:1 on its paper', (line) => {
			const value = ratio(token(line), token('paper'), scheme);
			assert.isAtLeast(value, 3, `${line} on paper: ${value.toFixed(2)}:1`);
		});

		// The app's own danger colour follows the user's scheme, so a pack names its scheme's.
		it('its danger colour is at least 4.5:1 on its paper, and so is the text on it', () => {
			const value = ratio(`pack-danger-on-${scheme}`, token('paper'), scheme);
			assert.isAtLeast(value, 4.5, `danger on paper: ${value.toFixed(2)}:1`);
			const on = ratio(`pack-on-danger-on-${scheme}`, `pack-danger-on-${scheme}`, scheme);
			assert.isAtLeast(on, 4.5, `on-danger on danger: ${on.toFixed(2)}:1`);
		});
	});

	describe.each([
		['manga', 'light'],
		['noir', 'dark'],
		['pop-art', 'light'],
		['watercolour', 'light'],
		['newspaper-strip', 'light'],
	] as const)('the %s style pack in the editor (REQ-827-5)', (pack, canvasScheme) => {
		const token = (name: string) => `pack-${pack}-${name}`;

		// The side panels keep the app's paper, in the scheme the user chose.
		describe.each(SCHEMES)('in %s', (scheme) => {
			it.each(['paper', 'card', 'muted'])(
				'its accent as text is at least 4.5:1 on %s',
				(ground) => {
					const value = ratio(token('editor-accent-text'), ground, scheme);
					assert.isAtLeast(value, 4.5, `accent text on ${ground}: ${value.toFixed(2)}:1`);
				},
			);

			it('the text on its accent is at least 4.5:1', () => {
				const value = ratio(token('editor-on-accent'), token('editor-accent'), scheme);
				assert.isAtLeast(value, 4.5, `on-accent on accent: ${value.toFixed(2)}:1`);
			});

			it('its accent is at least 3:1 on paper', () => {
				const value = ratio(token('editor-accent'), 'paper', scheme);
				assert.isAtLeast(value, 3, `accent on paper: ${value.toFixed(2)}:1`);
			});
		});

		// The canvas takes the pack's scheme and colours, whatever the user chose.
		it('its text is at least 4.5:1 on its canvas, and so is its danger colour', () => {
			for (const text of [token('text'), `pack-danger-on-${canvasScheme}`]) {
				const value = ratio(text, token('canvas-ground'), canvasScheme);
				assert.isAtLeast(value, 4.5, `${text} on the canvas: ${value.toFixed(2)}:1`);
			}
		});

		it.each(['accent-text', 'border'])(
			'its %s, for selection, focus and lines, is at least 3:1 on its canvas',
			(line) => {
				const value = ratio(token(line), token('canvas-ground'), canvasScheme);
				assert.isAtLeast(value, 3, `${line} on the canvas: ${value.toFixed(2)}:1`);
			},
		);
	});

	it('measures a known pair: black on white is 21:1', () => {
		const black = { l: 0, c: 0, h: 0 };
		const white = { l: 1, c: 0, h: 0 };
		assert.closeTo(contrast(black, white), 21, 0.01);
	});
});

describe('tokens.css motion (REQ-301-6)', () => {
	it('stills every duration token, the AI activity card pulse included, under reduced motion', () => {
		const css = readFileSync(path.join(import.meta.dirname, 'tokens.css'), 'utf8');
		const durations = new Set<string>();
		const stilled = new Map<string, string>();
		postcss.parse(css).walkDecls(/^--duration-/, (decl) => {
			const media = decl.parent?.parent;
			const reduced =
				media?.type === 'atrule' &&
				(media as postcss.AtRule).params.includes('prefers-reduced-motion: reduce');
			if (reduced) {
				stilled.set(decl.prop, decl.value);
			} else {
				durations.add(decl.prop);
			}
		});
		assert.include([...durations], '--duration-pulse');
		for (const name of durations) {
			assert.strictEqual(stilled.get(name), '0ms', `${name} under reduced motion`);
		}
	});
});
