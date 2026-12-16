import { z } from 'zod';

export const SeasonEnum = z.enum(['spring', 'summer', 'autumn', 'winter']);

export const TimeOfDayEnum = z.enum(['dawn', 'morning', 'noon', 'afternoon', 'dusk', 'night']);
export type Season = z.infer<typeof SeasonEnum>;
export type TimeOfDay = z.infer<typeof TimeOfDayEnum>;

/** The built-in styles; each has a description in `utils/comicStyles.ts`. */
export const PresetStyleEnum = z.enum([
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
export type PresetComicStyle = z.infer<typeof PresetStyleEnum>;

/** A preset, or `custom`: the user's own words, kept on the comic as `customStyle` (REQ-97). */
export const ComicStyleEnum = z.enum([...PresetStyleEnum.options, 'custom']);
export type ComicStyle = z.infer<typeof ComicStyleEnum>;

export const CUSTOM_STYLE_MIN_LENGTH = 10;
export const CUSTOM_STYLE_MAX_LENGTH = 500;
/** The short name the model gives a generated style, shown on its saved card (REQ-604-1). */
export const STYLE_NAME_MAX_LENGTH = 40;

/** The user's instructions for a comic, added to every generation for it (REQ-372-3). */
export const COMIC_INSTRUCTIONS_MAX_LENGTH = 500;

export const ComicStyleDescriptionSchema = z.object({
	id: PresetStyleEnum,
	linework: z
		.string()
		.describe("e.g. 'bold black ink outlines, variable line weights', 'delicate fine lines'"),
	coloringStyle: z
		.string()
		.describe("e.g. 'flat cel shading with soft gradients', 'ben-day dots halftone process color'"),
	shadingAndLighting: z
		.string()
		.describe("e.g. 'dramatic chiaroscuro high contrast shadows', 'soft muted ambient lighting'"),
	palette: z
		.array(z.string())
		.describe("e.g. ['vibrant primary colors', 'desaturated earth tones', 'monochrome']"),
	masterStylePrompt: z
		.string()
		.describe(
			"A concatenated prompt modifier string for image generation (e.g., '1980s Marvel comic art style, bold ink lineart, halftone dot shading, vintage paper texture')",
		),
});
export type ComicStyleDescription = z.infer<typeof ComicStyleDescriptionSchema>;

export const YearSchema = z.number().int();

export const CropSchema = z.object({
	x: z.number(),
	y: z.number(),
	width: z.number(),
	height: z.number(),
});
export type Crop = z.infer<typeof CropSchema>;

export const CharachterPositionsSchema = z.object({
	id: z.string(),
	head: CropSchema,
	full: CropSchema,
});

export const ImageAssetSchema = z.object({
	src: z.string(),
	width: z.number().int().positive(),
	height: z.number().int().positive(),
});
export type ImageAsset = z.infer<typeof ImageAssetSchema>;

export const PanelImageAssetSchema = ImageAssetSchema.extend({
	characters: z.optional(z.array(CharachterPositionsSchema)),
});
export type PanelImageAsset = z.infer<typeof PanelImageAssetSchema>;

/**
 * The head and full-body crops of one version of a character image. `boxes` are the boxes a
 * crop fix returned, in the panel image's pixels; a crop that was never fixed has none and
 * uses the panel image's boxes. Old comics have none, so it stays optional (REQ-228-1).
 */
export const CharacterImageCropsSchema = z.object({
	head: ImageAssetSchema,
	full: ImageAssetSchema,
	boxes: z.optional(CharachterPositionsSchema.omit({ id: true })),
});

export const CharacterImageSchema = CharacterImageCropsSchema.extend({
	id: z.uuid(),
	panelId: z.uuid(),
	/** The version before the latest crop fix; one undo step (REQ-219-2). */
	previous: z.optional(CharacterImageCropsSchema),
});
export type CharacterImage = z.infer<typeof CharacterImageSchema>;

/** The two shapes a panel image can be stored in; a comic's image format asks for one or both. */
export const ImageVariantEnum = z.enum(['portrait', 'landscape']);
export type ImageVariant = z.infer<typeof ImageVariantEnum>;

/** A comic's image format (REQ-103-1). A comic without one saved is `both`. */
export const ImageFormatEnum = z.enum(['both', 'portrait', 'landscape']);
export type ImageFormat = z.infer<typeof ImageFormatEnum>;

/**
 * Old data stored the one generated file under both keys. Read it as portrait only,
 * so no migration is needed (REQ-103-2); new images never share a file.
 */
function withoutLegacyLandscapeCopy<
	T extends { portrait?: { src: string }; landscape?: { src: string } },
>(image: T): T {
	if (image.portrait && image.landscape && image.portrait.src === image.landscape.src) {
		return { ...image, landscape: undefined };
	}

	return image;
}

export const ResponsivePanelImageSchema = z
	.object({
		portrait: z.optional(PanelImageAssetSchema),
		landscape: z.optional(PanelImageAssetSchema),
		alt: z.string(),
	})
	.refine((image) => image.portrait !== undefined || image.landscape !== undefined, {
		message: 'A panel image has at least one variant',
	})
	.transform(withoutLegacyLandscapeCopy);
export type ResponsivePanelImage = z.infer<typeof ResponsivePanelImageSchema>;

export const CharacterDescriptionSchema = z.object({
	// Core demographics & face
	apparentAge: z.string().describe("e.g. 'late 20s', 'elderly', 'child'"),
	gender: z.string().describe("e.g. 'female', 'male', 'non-binary'"),
	ethnicityOrSpecies: z.string().describe("e.g. 'East Asian', 'Elf', 'Caucasian'"),

	// Facial details (critical for image model consistency)
	facialFeatures: z.object({
		faceShape: z.string().describe("e.g. 'square jaw', 'round', 'oval'"),
		eyeColorAndShape: z.string().describe("e.g. 'almond-shaped dark brown eyes'"),
		hairStyleAndColor: z.string().describe("e.g. 'short wavy black hair with side part'"),
		facialHair: z.string().nullable().describe("e.g. 'neatly trimmed full beard' or null"),
		distinguishingMarks: z
			.string()
			.nullable()
			.describe("e.g. 'scar over right eye', 'freckles', 'mole on left cheek' or null"),
	}),

	// Physical build
	bodyType: z.string().describe("e.g. 'tall and athletic', 'short and stocky', 'slender'"),
	height: z.string().describe("e.g. 'around 180cm', 'petite'"),

	// Signature attire & accessories
	defaultOutfit: z.object({
		top: z.string().describe("e.g. 'faded denim jacket over a white t-shirt'"),
		bottom: z.string().describe("e.g. 'dark blue slim-fit jeans'"),
		footwear: z.string().describe("e.g. 'scuffed brown leather boots'"),
		accessories: z.array(z.string()).describe("e.g. ['round silver wire glasses', 'red scarf']"),
	}),

	// Condensed master prompt string generated for image generators
	masterVisualPrompt: z
		.string()
		.describe(
			"A single concatenated prompt string highlighting key features (e.g., '28yo Asian male, short wavy black hair, wearing round silver wire glasses, faded denim jacket, scuffed brown boots')",
		),
});

/** The longest look a user writes for a character by hand (REQ-494). */
export const CHARACTER_LOOK_MAX_LENGTH = 500;

export const CharacterSchema = z.object({
	id: z.uuid(),
	name: z.string(),
	/** The AI's structured look. A character the user wrote has `look` instead. */
	description: z.optional(CharacterDescriptionSchema),
	/** The user's own words for the look, kept as typed (REQ-494). */
	look: z.optional(z.string().max(CHARACTER_LOOK_MAX_LENGTH)),
	images: z.array(CharacterImageSchema),
});
export type Character = z.infer<typeof CharacterSchema>;

export const SettingSchema = z.object({
	years: z.array(YearSchema),
	seasons: z.array(SeasonEnum),
	locations: z.array(z.string()),
	timeOfDays: z.array(TimeOfDayEnum),
});

export const DialogueSchema = z.object({
	characterId: z.uuid(),
	text: z.string(),
});
export type Dialogue = z.infer<typeof DialogueSchema>;

export const PreviousPanelImageSchema = z.object({
	image: ResponsivePanelImageSchema,
	/** Ids of the character crops taken from that image. */
	cropIds: z.array(z.string()),
});

export const PanelSchema = z.object({
	id: z.uuid(),
	editorialTitle: z.string(),
	visualDescription: z.string(),
	captions: z.array(z.string()),
	dialogue: z.array(DialogueSchema),
	// Left out by a panel the user wrote (REQ-524); the AI's panels always have them.
	year: z.optional(YearSchema),
	place: z.optional(z.string()),
	timeOfDay: z.optional(TimeOfDayEnum),
	season: z.optional(SeasonEnum),
	style: z.optional(ComicStyleDescriptionSchema),
	image: z.optional(ResponsivePanelImageSchema),
	/** Ids of the character crops taken from `image`, so a restore can drop them. */
	imageCropIds: z.optional(z.array(z.string())),
	/** One step of undo: the image shown before the latest replacement. */
	previousImage: z.optional(PreviousPanelImageSchema),
});
export type Panel = z.infer<typeof PanelSchema>;

export const PanelArraySchema = z.array(PanelSchema);

/**
 * How a page arranges its panels (REQ-496-1): one panel per cell, so the layout sets the slots.
 */
export const PageLayoutEnum = z.enum([
	'one',
	'two-stacked',
	'two-side-by-side',
	'big-and-two-small',
	'four-grid',
]);
export type PageLayout = z.infer<typeof PageLayoutEnum>;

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
 * so a portrait-only comic offers no wide-cell layout. Each list keeps the order of PageLayoutEnum.
 */
export const LAYOUTS_PER_FORMAT: Record<ImageFormat, readonly PageLayout[]> = {
	both: ['one', 'two-stacked', 'two-side-by-side', 'big-and-two-small', 'four-grid'],
	portrait: ['one', 'two-side-by-side', 'four-grid'],
	landscape: ['one', 'two-stacked'],
};

/**
 * A page the user set up (REQ-593). Its slots hold the panel in each cell, by id, or null for an
 * empty cell; its side holds panels that are kept but not read. The comic's panels are in page
 * order (each page's slots, then its side), so a panel's number follows its page.
 */
export const ComicPageSchema = z
	.object({
		layout: PageLayoutEnum,
		slots: z.array(z.uuid().nullable()),
		side: z.array(z.uuid()),
	})
	.refine((page) => page.slots.length === PANELS_PER_LAYOUT[page.layout], {
		message: 'A page has one slot for each cell of its layout',
	});
export type ComicPage = z.infer<typeof ComicPageSchema>;

/** A colour the user typed or picked for a box, as `#RRGGBB` (REQ-540-1). */
export const HexColourSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

/**
 * The preset style whose look a caption and a speech bubble take (REQ-498-1). A set colour
 * replaces the look's own colour (REQ-540-1, REQ-540-2); unset means the look's colour.
 */
export const BoxLooksSchema = z.object({
	caption: PresetStyleEnum,
	speech: PresetStyleEnum,
	captionColour: z.optional(HexColourSchema),
	speechColour: z.optional(HexColourSchema),
});
export type BoxLooks = z.infer<typeof BoxLooksSchema>;

export const ComicLayoutEnum = z.enum(['strip']);
export type ComicLayout = z.infer<typeof ComicLayoutEnum>;

export const ComicSchema = z.object({
	id: z.uuid(),
	title: z.string(),
	source: z.optional(z.url()),
	/**
	 * The first comic of the group this one was made in with "New comic with these characters"
	 * (REQ-533). Unset on a comic that started no group; its own id then keys its group.
	 */
	groupId: z.optional(z.uuid()),
	story: z.optional(z.string()),
	/** Has the variants the comic's format asks for, like a panel image (REQ-280-1). */
	cover: z.optional(ResponsivePanelImageSchema),
	/** The cover shown just before the latest replacement; one step of undo (REQ-413-3). */
	previousCover: z.optional(ResponsivePanelImageSchema),
	style: ComicStyleEnum,
	/** Only for a `custom` style: the description that replaces the preset rules (REQ-97-3). */
	customStyle: z.optional(z.string().max(CUSTOM_STYLE_MAX_LENGTH)),
	/** Set when the user gave instructions at creation; read-only afterwards (REQ-372-4). */
	instructions: z.optional(z.string().max(COMIC_INSTRUCTIONS_MAX_LENGTH)),
	/** Unset for existing and example comics, which mean `both` (REQ-103-1). */
	imageFormat: z.optional(ImageFormatEnum),
	/** Set when the user picks other looks for captions or bubbles; unset means the comic's style (REQ-498-1). */
	boxLooks: z.optional(BoxLooksSchema),
	/** Set for a comic the user wrote without the AI: its panels and characters are theirs (REQ-494). */
	written: z.optional(z.literal(true)),
	/** Set for a quick strip: 3 or 4 panels in a row and no cover (REQ-583). Unset means a comic. */
	layout: z.optional(ComicLayoutEnum),
	/** Set once the user changes a page; unset means every panel is on a page of its own (REQ-593). */
	pages: z.optional(z.array(ComicPageSchema)),
	panels: PanelArraySchema,
	setting: z.optional(SettingSchema),
	characters: z.array(CharacterSchema),
});
export type Comic = z.infer<typeof ComicSchema>;

export const ModelSchema = z.string();
export type Model = z.infer<typeof ModelSchema>;

export const TEXT_MODEL_KEY = 'textModel';
export const IMAGE_MODEL_KEY = 'imageModel';
export const ConfigSchema = z.object({
	[TEXT_MODEL_KEY]: ModelSchema,
	[IMAGE_MODEL_KEY]: ModelSchema,
});
