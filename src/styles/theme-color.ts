// The browser's bar matches the header (REQ-479-4): `theme-color` takes the header's
// surface colour in the scheme the page shows now. The colour comes from the tokens, read
// through a probe, so tokens.css stays its one source.

const SURFACE = 'var(--surface)';

/** The header's surface colour as the browser resolves it now, as hex. */
function surfaceColour(): string {
	const probe = document.createElement('div');
	probe.style.display = 'none';
	probe.style.backgroundColor = SURFACE;
	document.body.append(probe);
	const colour = getComputedStyle(probe).backgroundColor;
	probe.remove();
	return toHex(colour);
}

/**
 * The tokens are OKLCH, which not every browser reads in `theme-color`: a canvas turns
 * any CSS colour into sRGB.
 */
function toHex(colour: string): string {
	const context = document.createElement('canvas').getContext('2d');
	if (!context) {
		return colour;
	}
	context.fillStyle = colour;
	context.fillRect(0, 0, 1, 1);
	const [r = 0, g = 0, b = 0] = context.getImageData(0, 0, 1, 1).data;
	return `#${[r, g, b].map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

function themeColorMeta(): HTMLMetaElement {
	const existing = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
	if (existing) {
		return existing;
	}
	const meta = document.createElement('meta');
	meta.name = 'theme-color';
	document.head.append(meta);
	return meta;
}

/**
 * Sets `theme-color` now, and again whenever the scheme changes: the system's, or the
 * user's choice in Settings, which the theme script writes as `data-theme` on <html>.
 */
export function followThemeColor(): void {
	const meta = themeColorMeta();
	const update = () => {
		meta.content = surfaceColour();
	};
	update();
	matchMedia('(prefers-color-scheme: dark)').addEventListener('change', update);
	new MutationObserver(update).observe(document.documentElement, {
		attributes: true,
		attributeFilter: ['data-theme'],
	});
}
