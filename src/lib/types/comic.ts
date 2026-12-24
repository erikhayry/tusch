// The comic and everything in it, as v1 stored it: these schemas decode v1's
// `comics_db` snapshot unchanged, so a field may be added only as optional, and a
// rename or a tighter rule needs a new snapshot version and a migration
// (docs/rules/architecture.md, "Storage").
import { Schema } from 'effect';

export const Uuid = Schema.String.check(Schema.isUUID());
const PositiveInt = Schema.Int.check(Schema.isGreaterThan(0));

export const SeasonSchema = Schema.Literals(['spring', 'summer', 'autumn', 'winter']);
export const TimeOfDaySchema = Schema.Literals([
	'dawn',
	'morning',
	'noon',
	'afternoon',
	'dusk',
	'night',
]);

/** The built-in styles. */
export const PresetStyleSchema = Schema.Literals([
	'anime',
	'classic-marvel',
	'franco-belgian',
	'manga',
	'noir',
	'newspaper-strip',
	'watercolour',
	'webtoon',
	'pop-art',
	'ukiyo-e',
	'pencil-sketch',
	'linocut',
	'engraving',
	'pixel-art',
	'art-nouveau',
	'risograph',
	'crayon',
	'graffiti',
	'stained-glass',
]);

export type PresetStyle = typeof PresetStyleSchema.Type;

/** A preset, or `custom`: the user's own words, kept on the comic as `customStyle` (REQ-97). */
export const ComicStyleSchema = Schema.Literals([...PresetStyleSchema.literals, 'custom']);
export type ComicStyle = typeof ComicStyleSchema.Type;

export const CUSTOM_STYLE_MAX_LENGTH = 500;
/** The user's instructions for a comic, added to every generation for it (REQ-372-3). */
export const COMIC_INSTRUCTIONS_MAX_LENGTH = 500;
/** The longest look a user writes for a character by hand (REQ-494). */
export const CHARACTER_LOOK_MAX_LENGTH = 500;

const ComicStyleDescriptionSchema = Schema.Struct({
	id: PresetStyleSchema,
	linework: Schema.String,
	coloringStyle: Schema.String,
	shadingAndLighting: Schema.String,
	palette: Schema.Array(Schema.String),
	masterStylePrompt: Schema.String,
});

export type ComicStyleDescription = typeof ComicStyleDescriptionSchema.Type;

const CropSchema = Schema.Struct({
	x: Schema.Finite,
	y: Schema.Finite,
	width: Schema.Finite,
	height: Schema.Finite,
});

/** Where a character's head and whole body are in an image, in its pixels. */
export const CharacterBoxesSchema = Schema.Struct({ head: CropSchema, full: CropSchema });
export type CharacterBoxes = typeof CharacterBoxesSchema.Type;

export const CharacterPositionSchema = Schema.Struct({
	id: Schema.String,
	...CharacterBoxesSchema.fields,
});

const ImageAssetSchema = Schema.Struct({
	src: Schema.String,
	width: PositiveInt,
	height: PositiveInt,
});

const PanelImageAssetSchema = Schema.Struct({
	...ImageAssetSchema.fields,
	characters: Schema.optionalKey(Schema.Array(CharacterPositionSchema)),
});
export type PanelImageAsset = typeof PanelImageAssetSchema.Type;

/**
 * The head and full-body crops of one version of a character image. `boxes` are the boxes a
 * crop fix returned, in the panel image's pixels; a crop that was never fixed has none and
 * uses the panel image's boxes. Old comics have none (REQ-228-1).
 */
const CharacterImageCropsSchema = Schema.Struct({
	head: ImageAssetSchema,
	full: ImageAssetSchema,
	boxes: Schema.optionalKey(CharacterBoxesSchema),
});

const CharacterImageSchema = Schema.Struct({
	...CharacterImageCropsSchema.fields,
	id: Uuid,
	panelId: Uuid,
	/** The version before the latest crop fix; one undo step (REQ-219-2). */
	previous: Schema.optionalKey(CharacterImageCropsSchema),
});

export type CharacterImage = typeof CharacterImageSchema.Type;

/** A comic's image format (REQ-103-1). A comic without one saved is `both`. */
export const ImageFormatSchema = Schema.Literals(['both', 'portrait', 'landscape']);

export const ResponsivePanelImageSchema = Schema.Struct({
	portrait: Schema.optionalKey(PanelImageAssetSchema),
	landscape: Schema.optionalKey(PanelImageAssetSchema),
	alt: Schema.String,
	/**
	 * The file of the picture the user approved after the AI's check (#881): the portrait, or
	 * the landscape of an image with no portrait. It counts only while the image still has
	 * that file, so a redraw or an upload needs no write to take the approval back.
	 */
	approved: Schema.optionalKey(Schema.String),
	/**
	 * The file of the picture the landscape was drawn to match (#883): its portrait as it then
	 * was. The landscape is out of date while the image has another portrait than that one
	 * (`landscapeOutOfDate`), so a new landscape or a restore needs no write to clear a mark.
	 */
	landscapeOf: Schema.optionalKey(Schema.String),
}).check(
	Schema.makeFilter((image) => image.portrait !== undefined || image.landscape !== undefined, {
		message: 'A panel image has at least one variant',
	}),
);
export type ResponsivePanelImage = typeof ResponsivePanelImageSchema.Type;

/**
 * Whether the image's portrait was redrawn after its landscape was made (#883), so the two no
 * longer show the same picture. An image with no `landscapeOf` was never marked.
 */
export const landscapeOutOfDate = (image: ResponsivePanelImage | undefined): boolean =>
	image?.portrait !== undefined &&
	image.landscape !== undefined &&
	image.landscapeOf !== undefined &&
	image.landscapeOf !== image.portrait.src;

/** One of a panel image's two shapes (REQ-103-2). */
export const ImageVariantSchema = Schema.Literals(['portrait', 'landscape']);
export type ImageVariant = typeof ImageVariantSchema.Type;
export type ImageFormat = typeof ImageFormatSchema.Type;

/**
 * The two modes a comic is made in (#894), named by the format each stores: Panels keeps one
 * portrait image per panel, Pages a portrait and a landscape one, on pages. "Landscape only" is
 * no longer offered; a stored `landscape` comic, or one saved with no format, is in Pages mode
 * (REQ-416-3).
 */
export const ComicModeSchema = Schema.Literals(['portrait', 'both']);
export type ComicMode = typeof ComicModeSchema.Type;
export const modeOf = (format: ImageFormat | undefined): ComicMode =>
	format === 'portrait' ? 'portrait' : 'both';
/** A Panels comic shows no pages anywhere; it keeps them, only hidden (#896). */
export const isPanelsComic = ({
	imageFormat,
}: {
	readonly imageFormat?: ImageFormat | undefined;
}) => modeOf(imageFormat) === 'portrait';

export const CharacterDescriptionSchema = Schema.Struct({
	apparentAge: Schema.String,
	gender: Schema.String,
	ethnicityOrSpecies: Schema.String,
	facialFeatures: Schema.Struct({
		faceShape: Schema.String,
		eyeColorAndShape: Schema.String,
		hairStyleAndColor: Schema.String,
		facialHair: Schema.NullOr(Schema.String),
		distinguishingMarks: Schema.NullOr(Schema.String),
	}),
	bodyType: Schema.String,
	height: Schema.String,
	defaultOutfit: Schema.Struct({
		top: Schema.String,
		bottom: Schema.String,
		footwear: Schema.String,
		accessories: Schema.Array(Schema.String),
	}),
	masterVisualPrompt: Schema.String,
});

export type CharacterDescription = typeof CharacterDescriptionSchema.Type;

export const CharacterSchema = Schema.Struct({
	id: Uuid,
	name: Schema.String,
	/** The AI's structured look. A character the user wrote has `look` instead. */
	description: Schema.optionalKey(CharacterDescriptionSchema),
	/** The user's own words for the look, kept as typed (REQ-494). */
	look: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(CHARACTER_LOOK_MAX_LENGTH))),
	images: Schema.Array(CharacterImageSchema),
});
export type Character = typeof CharacterSchema.Type;

const SettingSchema = Schema.Struct({
	years: Schema.Array(Schema.Int),
	seasons: Schema.Array(SeasonSchema),
	locations: Schema.Array(Schema.String),
	timeOfDays: Schema.Array(TimeOfDaySchema),
});

export const DialogueSchema = Schema.Struct({ characterId: Uuid, text: Schema.String });

export const PanelSchema = Schema.Struct({
	id: Uuid,
	editorialTitle: Schema.String,
	visualDescription: Schema.String,
	captions: Schema.Array(Schema.String),
	dialogue: Schema.Array(DialogueSchema),
	// Left out by a panel the user wrote (REQ-524); the AI's panels always have them.
	year: Schema.optionalKey(Schema.Int),
	place: Schema.optionalKey(Schema.String),
	timeOfDay: Schema.optionalKey(TimeOfDaySchema),
	season: Schema.optionalKey(SeasonSchema),
	style: Schema.optionalKey(ComicStyleDescriptionSchema),
	image: Schema.optionalKey(ResponsivePanelImageSchema),
	/** Ids of the character crops taken from `image`, so a restore can drop them. */
	imageCropIds: Schema.optionalKey(Schema.Array(Schema.String)),
	/** Who is in a kids comic's panel, by id: the characters its image is drawn with (#755). */
	characterIds: Schema.optionalKey(Schema.Array(Uuid)),
	/** One step of undo: the image shown before the latest replacement. */
	previousImage: Schema.optionalKey(
		Schema.Struct({ image: ResponsivePanelImageSchema, cropIds: Schema.Array(Schema.String) }),
	),
});
export type Panel = typeof PanelSchema.Type;

/** How a page arranges its panels (REQ-496-1): one panel per cell. */
export const PageLayoutSchema = Schema.Literals([
	'one',
	'two-stacked',
	'two-side-by-side',
	'big-and-two-small',
	'four-grid',
]);
export type PageLayout = typeof PageLayoutSchema.Type;

/** The cells each layout has: a page has one slot per cell (REQ-496-1). */
export const PANELS_PER_LAYOUT: Record<PageLayout, number> = {
	one: 1,
	'two-stacked': 2,
	'two-side-by-side': 2,
	'big-and-two-small': 3,
	'four-grid': 4,
};

/**
 * The layouts each image format's images fit (REQ-595-1): a wide cell crops a tall image badly,
 * so a portrait-only comic offers no wide-cell layout. Each list keeps PageLayoutSchema's order.
 */
export const LAYOUTS_PER_FORMAT: Record<ImageFormat, ReadonlyArray<PageLayout>> = {
	both: PageLayoutSchema.literals,
	portrait: ['one', 'two-side-by-side', 'four-grid'],
	landscape: ['one', 'two-stacked'],
};

/**
 * A page the user set up (REQ-593). Its slots hold the panel in each cell, by id, or null for
 * an empty cell; its side holds panels that are kept but not read. The comic's panels are in
 * page order (each page's slots, then its side), so a panel's number follows its page.
 */
export const ComicPageSchema = Schema.Struct({
	layout: PageLayoutSchema,
	slots: Schema.Array(Schema.NullOr(Uuid)),
	side: Schema.Array(Uuid),
}).check(
	Schema.makeFilter((page) => page.slots.length === PANELS_PER_LAYOUT[page.layout], {
		message: 'A page has one slot for each cell of its layout',
	}),
);
export type ComicPage = typeof ComicPageSchema.Type;

/** A colour the user typed or picked for a box, as `#RRGGBB` (REQ-540-1). */
export const HexColourSchema = Schema.String.check(Schema.isPattern(/^#[0-9A-Fa-f]{6}$/));

/** A box's own corner radius in px, 0 to 24 (#786). Unset, the look's own corners show. */
export const BoxRadiusSchema = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 24 }));

/**
 * The preset style whose look a caption and a speech bubble take (REQ-498-1). A set colour
 * replaces the look's own colour (REQ-540-1, REQ-540-2), and a set radius its corners (#786).
 */
export const BoxLooksSchema = Schema.Struct({
	caption: PresetStyleSchema,
	speech: PresetStyleSchema,
	captionColour: Schema.optionalKey(HexColourSchema),
	speechColour: Schema.optionalKey(HexColourSchema),
	captionRadius: Schema.optionalKey(BoxRadiusSchema),
	speechRadius: Schema.optionalKey(BoxRadiusSchema),
});
export type BoxLooks = typeof BoxLooksSchema.Type;

const SourceUrlSchema = Schema.String.check(
	Schema.makeFilter((value) => URL.canParse(value), { message: 'A source is a full URL' }),
);

/**
 * Stands for the cover where a panel's id would go, on the stage and in the storyboard.
 * Panel ids are UUIDs, so it never names a panel.
 */
export const COVER_ID = 'cover';

/** Every field of a comic but its pages, which changed shape between snapshot versions. */
export const ComicFields = {
	id: Uuid,
	title: Schema.String,
	/** Who made it, as typed, under the title on the cover (#1030); unset says nothing. */
	writer: Schema.optionalKey(Schema.String),
	source: Schema.optionalKey(SourceUrlSchema),
	/** The first comic of the group this one was made in (REQ-533); unset starts no group. */
	groupId: Schema.optionalKey(Uuid),
	story: Schema.optionalKey(Schema.String),
	/** Has the variants the comic's format asks for, like a panel image (REQ-280-1). */
	cover: Schema.optionalKey(ResponsivePanelImageSchema),
	/** The cover shown just before the latest replacement; one step of undo (REQ-413-3). */
	previousCover: Schema.optionalKey(ResponsivePanelImageSchema),
	style: ComicStyleSchema,
	/** Only for a `custom` style: the description that replaces the preset rules (REQ-97-3). */
	customStyle: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(CUSTOM_STYLE_MAX_LENGTH))),
	/** Set when the user gave instructions at creation; read-only afterwards (REQ-372-4). */
	instructions: Schema.optionalKey(
		Schema.String.check(Schema.isMaxLength(COMIC_INSTRUCTIONS_MAX_LENGTH)),
	),
	/** Unset for older comics, which mean `both` (REQ-103-1). */
	imageFormat: Schema.optionalKey(ImageFormatSchema),
	/** Set when the user picks other looks for captions or bubbles (REQ-498-1). */
	boxLooks: Schema.optionalKey(BoxLooksSchema),
	/** Set for a comic the user wrote without the AI (REQ-494). */
	written: Schema.optionalKey(Schema.Literal(true)),
	/**
	 * Set for a kids comic, which is also written and portrait: the child writes every word
	 * and the AI only draws (docs/v2/ux-proposal.md, "Kids mode").
	 */
	kids: Schema.optionalKey(Schema.Literal(true)),
	/** Set for a quick strip: 3 or 4 panels in a row and no cover (REQ-583). */
	layout: Schema.optionalKey(Schema.Literal('strip')),
	panels: Schema.Array(PanelSchema),
	setting: Schema.optionalKey(SettingSchema),
	characters: Schema.Array(CharacterSchema),
	/**
	 * When a change to the comic was last saved, in milliseconds since 1970 (#969): the
	 * Library's banner shows the comic with the latest. Unset for a comic saved before this
	 * was kept, which counts as older than any with one.
	 */
	editedAt: Schema.optionalKey(Schema.Number),
};

export const ComicSchema = Schema.Struct({
	...ComicFields,
	/** Set once the user changes a page; unset means every panel is on a page of its own (REQ-593). */
	pages: Schema.optionalKey(Schema.Array(ComicPageSchema)),
});
export type Comic = typeof ComicSchema.Type;
