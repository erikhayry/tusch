// The launch pictures iOS shows from the tap on the icon until the page draws (#834). It has
// one per screen size, and shows plain white for a size that isn't listed: these are the
// iPhones and iPads sold since December 2021, in CSS pixels. After a change here, or of the
// icon, run `node scripts/launch-images.mjs`.

type Screen = readonly [width: number, height: number, ratio: 2 | 3];

const SCREENS: readonly Screen[] = [
	[375, 667, 2], // iPhone SE 2 and 3
	[375, 812, 3], // iPhone 13 mini
	[390, 844, 3], // iPhone 12, 13, 14, 16e, 17e
	[393, 852, 3], // iPhone 14 Pro, 15, 15 Pro, 16
	[402, 874, 3], // iPhone 16 Pro, 17, 17 Pro, 18 Pro
	[414, 896, 2], // iPhone 11
	[420, 912, 3], // iPhone Air
	[428, 926, 3], // iPhone 13 Pro Max, 14 Plus
	[430, 932, 3], // iPhone 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
	[440, 956, 3], // iPhone 16, 17 and 18 Pro Max
	[466, 678, 3], // iPhone Duo, folded
	[669, 951, 3], // iPhone Duo, open
	[744, 1133, 2], // iPad mini 6, A17 Pro
	[756, 1158, 2], // iPad mini A20 Pro
	[810, 1080, 2], // iPad 9
	[820, 1180, 2], // iPad 10, A16, Air 11"
	[834, 1194, 2], // iPad Pro 11", to the fourth
	[834, 1210, 2], // iPad Pro 11", M4 and M5
	[1024, 1366, 2], // iPad Pro 12.9", Air 13"
	[1032, 1376, 2], // iPad Pro 13", M4 and M5
];

const SCHEMES = ['light', 'dark'] as const;

/** Where they are served. The service worker leaves them out: only the system reads them. */
export const LAUNCH_DIR = '/launch';

/** Every launch picture: its file, its size in pixels and the media query that picks it. */
export const LAUNCH_IMAGES = SCREENS.flatMap(([width, height, ratio]) =>
	(['portrait', 'landscape'] as const).flatMap((orientation) =>
		SCHEMES.map((scheme) => {
			const upright = orientation === 'portrait';
			const pixels = {
				width: (upright ? width : height) * ratio,
				height: (upright ? height : width) * ratio,
			};
			return {
				...pixels,
				ratio,
				scheme,
				href: `${LAUNCH_DIR}/${pixels.width}x${pixels.height}-${scheme}.png`,
				// iOS keeps the upright width and height whichever way the phone is held.
				media: `screen and (device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: ${orientation}) and (prefers-color-scheme: ${scheme})`,
			};
		}),
	),
);
