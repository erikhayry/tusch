// Where, how large and with which settings a round of the stress test starts (stress-test.mjs).

/** The narrowest width supported, a phone, two small tablets, a tablet, a small window, a desktop. */
const SIZES = [
	[320, 640],
	[1280, 800],
	[390, 844],
	[744, 1133],
	[768, 1024],
	[600, 960],
	[1000, 600],
];

const SETTINGS = [
	[],
	['PARAGLIDE_LOCALE=sv-se'],
	['use_ai=off'],
	['ask_before_drawing=off', 'check_after_drawing=off'],
];

const startsOf = ({ ids, written }) => ({
	comic: `/comic/${ids.comic}`,
	library: '/',
	panel: `/comic/${ids.comic}/panel/${ids.panel}`,
	kids: `/comic/${ids.kidsComic}/panel/${ids.kidsPicture}`,
	composer: '/new',
	cast: `/comic/${ids.comic}/cast/${ids.character}`,
	written: written,
	reader: `/comic/${ids.comic}/read`,
	page: `/comic/${ids.comic}/page/1`,
	settings: '/settings',
	'kids composer': '/new?mode=kids',
});

/**
 * Round `number`'s start. The lists' lengths share no factor, so counting through each at once
 * reaches every combination.
 */
export function roundOf(number, seed) {
	const starts = Object.entries(startsOf(seed));
	const [place, go] = starts[number % starts.length];
	const [width, height] = SIZES[number % SIZES.length];
	const set = SETTINGS[number % SETTINGS.length];
	const query = new URLSearchParams([['go', go], ...set.map((each) => ['set', each])]);
	return {
		name: [place, `${width}x${height}`, ...set].join(' '),
		place,
		width,
		height,
		set,
		query: query.toString(),
	};
}
