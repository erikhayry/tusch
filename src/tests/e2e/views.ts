/** The ids a view of a comic is opened with: the comic's, its first panel's and character's. */
export type ComicIds = {
	readonly comic: string;
	readonly panel: string;
	readonly character: string;
	/** A kids comic and its first panel, made beside the other (#755). */
	readonly kidsComic: string;
	readonly kidsPanel: string;
	/** Its panel with a picture and Talk to the AI, and its redrawn one (#767). */
	readonly kidsPicture: string;
	readonly kidsChoice: string;
};

/**
 * Every view, by name, with its address. The checks over every view take their list from
 * here (docs/rules/testing.md, "Accessibility"), so a new view is checked from its first
 * PR. A view of a comic is opened with a comic made through the UI (`viewPath`).
 */
export const VIEWS = {
	library: '/',
	composer: '/new',
	// The composer on its Quick strip tab (#657).
	composerStrip: '/new?mode=strip',
	composerWritten: '/new?mode=written',
	// The kids composer (#754).
	composerKids: '/new?mode=kids',
	settings: '/settings',
	notFound: '/nowhere',
	comic: (ids: ComicIds) => `/comic/${ids.comic}`,
	panel: (ids: ComicIds) => `/comic/${ids.comic}/panel/${ids.panel}`,
	cast: (ids: ComicIds) => `/comic/${ids.comic}/cast/${ids.character}`,
	// Page edit mode on the comic's first page (#656).
	page: (ids: ComicIds) => `/comic/${ids.comic}/page/1`,
	reader: (ids: ComicIds) => `/comic/${ids.comic}/read`,
	// The Library once it holds a comic, with its tiles and delete dialog (#638): a function,
	// so it is opened after the comic is made.
	libraryTiles: () => '/',
	// A kids comic's panel screen (#755).
	kidsPanel: (ids: ComicIds) => `/comic/${ids.kidsComic}/panel/${ids.kidsPanel}`,
	// A kids panel with its picture and Talk to the AI, and one just redrawn (#767).
	kidsPicture: (ids: ComicIds) => `/comic/${ids.kidsComic}/panel/${ids.kidsPicture}`,
	kidsChoice: (ids: ComicIds) => `/comic/${ids.kidsComic}/panel/${ids.kidsChoice}`,
	// A kids comic's cover screen (#758).
	kidsCover: (ids: ComicIds) => `/comic/${ids.kidsComic}`,
	// A kids comic in the viewer (#759).
	kidsReader: (ids: ComicIds) => `/comic/${ids.kidsComic}/read`,
	// New comic on a comic's New episode, from its address (#791).
	composerEpisode: (ids: ComicIds) => `/new?episodeOf=${ids.comic}`,
} as const;

export type ViewName = keyof typeof VIEWS;

export const VIEW_NAMES = Object.keys(VIEWS) as ViewName[];

/** The views in the viewer, which has its own bar instead of the header. */
export const VIEWERS: ReadonlyArray<ViewName> = ['reader', 'kidsReader'];

/** The Library's views, which have a side panel instead of the header (#787). */
export const LIBRARIES: ReadonlyArray<ViewName> = ['library', 'libraryTiles'];

/** The views drawn as a dialog over the Library and its side panel: New comic and Settings. */
export const OVER_LIBRARY: ReadonlyArray<ViewName> = [
	'composer',
	'composerStrip',
	'composerWritten',
	'composerKids',
	'composerEpisode',
	// Settings, a dialog over the library when opened from its address (#793).
	'settings',
];

/** Whether a view needs a comic to open. */
export const ofComic = (name: ViewName) => typeof VIEWS[name] === 'function';
