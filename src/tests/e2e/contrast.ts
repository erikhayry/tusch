/**
 * WCAG relative luminance and contrast helpers for computed colours: `rgb()` / `rgba()`, and
 * `oklch()` / `oklab()`, which the browser keeps for the shadcn-svelte theme's colours (#451).
 */

const NUMBER = String.raw`(-?\d*\.?\d+(?:e-?\d+)?)(%?)`;

/** OKLab to 0–255 sRGB (Björn Ottosson's matrices), clamped to the sRGB gamut. */
function oklabToRgb(l: number, a: number, b: number): [number, number, number] {
	const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
	const linear = [
		4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
		-1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
		-0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
	];
	const [r, g, bl] = linear.map((value) => {
		const encoded = value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
		return Math.round(Math.min(1, Math.max(0, encoded)) * 255);
	});
	return [r, g, bl];
}

export function parseRgb(color: string): [number, number, number] {
	const rgb = color.match(/rgba?\(\s*(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)/);
	if (rgb) {
		return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
	}
	const ok = color.match(
		new RegExp(String.raw`^(oklch|oklab)\(\s*${NUMBER}\s+${NUMBER}\s+${NUMBER}`),
	);
	if (ok) {
		const [, space, l, lPercent, x, , y] = ok;
		const lightness = Number(l) / (lPercent ? 100 : 1);
		if (space === 'oklab') {
			return oklabToRgb(lightness, Number(x), Number(y));
		}
		const hue = (Number(y) * Math.PI) / 180;
		return oklabToRgb(lightness, Number(x) * Math.cos(hue), Number(x) * Math.sin(hue));
	}
	throw new Error(`Not an rgb() or oklch() colour: ${color}`);
}

export function luminance(color: string): number {
	const [r, g, b] = parseRgb(color).map((channel) => {
		const value = channel / 255;
		return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
	const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (lighter + 0.05) / (darker + 0.05);
}
