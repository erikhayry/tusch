// The composer's pure selectors: what its fields become as a request, and which field an
// invalid request marks. The view words each error, so it follows a language switch.
import { Option, Schema, SchemaIssue } from 'effect';
import {
	CreateComicInputSchema,
	CUSTOM_STYLE_MIN_LENGTH,
	STORY_MIN_LENGTH,
	type CreateComicInput,
	type StoryKind,
} from '#lib/features/comics/contracts/create-comic.ts';
import type { ComicStyle, ImageFormat, PresetStyle } from '#lib/types/comic.ts';

const LINK = /https?:\/\/\S+/;

/**
 * One field takes a link, a story or both (docs/v2/ux-proposal.md, "Source field"): its
 * first web address is the link, and the rest of the text is the story.
 */
export function splitSource(text: string): { url?: string; story?: string } {
	const link = LINK.exec(text)?.[0];
	const url = link !== undefined && URL.canParse(link) ? link : undefined;
	const story = (url === undefined ? text : text.replace(url, '')).trim();
	return { ...(url !== undefined && { url }), ...(story !== '' && { story }) };
}

/**
 * The composer's modes (docs/v2/ux-proposal.md, "Creating a comic: one composer"): a full
 * comic, a quick strip of 3 or 4 panels with their images (REQ-583), a comic the user
 * writes themselves, with no AI (REQ-494), or the next episode of a comic (REQ-499).
 */
export const ComposerModeSchema = Schema.Literals(['full', 'strip', 'written', 'kids', 'episode']);
export type ComposerMode = typeof ComposerModeSchema.Type;

/**
 * The New comic dialog's id on each kind. The Library's card for that kind carries it as
 * `data-final-focus`, so closing the dialog gives focus to the card even when it opened from
 * its address, with no card to go back to (#838).
 */
export const newComicDialogId = (mode: ComposerMode) => `new-comic-${mode}`;

/** The fields as the composer holds them. */
export type ComposerFields = {
	readonly mode: ComposerMode;
	readonly source: string;
	readonly style: ComicStyle;
	/** The custom style's description: typed, generated, or a saved style's (REQ-97, REQ-604-3). */
	readonly customStyle: string;
	/** A quick strip's style, kept apart so each mode keeps its own choice. */
	readonly stripStyle: PresetStyle;
	readonly panelCount: number | null;
	readonly imageFormat: ImageFormat;
	readonly instructions: string;
	/** A new episode continues the earlier story, or tells a new one with its characters. */
	readonly storyKind: StoryKind;
};

/** What a form still lacks before "Create comic" can send it (#789, #790). */
export const MissingSchema = Schema.Literals(['source', 'title', 'comic', 'anyComic']);
export type Missing = typeof MissingSchema.Type;

/**
 * What "Create comic" says is missing before it is pressed: a written comic's title, or the
 * source, when it has no link and less story than the contract's minimum. A continued
 * episode needs neither.
 */
export const missingOf = ({
	mode,
	source,
	storyKind,
	title,
}: Pick<ComposerFields, 'mode' | 'source' | 'storyKind'> & {
	readonly title: string;
}): Missing | null => {
	if (mode === 'written') {
		return title.trim() === '' ? 'title' : null;
	}
	if (mode === 'kids' || (mode === 'episode' && storyKind === 'continue')) {
		return null;
	}
	const { url, story } = splitSource(source);
	return url === undefined && (story?.length ?? 0) < STORY_MIN_LENGTH ? 'source' : null;
};

/** Why the source field is invalid. */
export const SourceErrorSchema = Schema.Literals(['missing', 'tooShort', 'tooLong']);
export type SourceError = typeof SourceErrorSchema.Type;

/** Why the custom style's description can't be used, or can't be generated from (REQ-97-2, REQ-602-2). */
export const CustomStyleErrorSchema = Schema.Literals(['tooShort', 'tooLong', 'noWords']);
export type CustomStyleError = typeof CustomStyleErrorSchema.Type;

export const FieldErrorsSchema = Schema.Struct({
	source: Schema.NullOr(SourceErrorSchema),
	customStyle: Schema.NullOr(CustomStyleErrorSchema),
	panelCount: Schema.Boolean,
	instructions: Schema.Boolean,
});
export type FieldErrors = typeof FieldErrorsSchema.Type;

export const NO_ERRORS: FieldErrors = {
	source: null,
	customStyle: null,
	panelCount: false,
	instructions: false,
};

/** Too short when, trimmed, it has fewer than the contract's 10 characters (REQ-97-2). */
export const customStyleError = (text: string): CustomStyleError =>
	text.trim().length < CUSTOM_STYLE_MIN_LENGTH ? 'tooShort' : 'tooLong';

const formatIssues = SchemaIssue.makeFormatterStandardSchemaV1();

type Source = ReturnType<typeof splitSource>;

/** What the contract is given to decode: the fields the picked kind asks for. */
const requestOf = (fields: ComposerFields, source: Source) => {
	// A quick strip asks only for the source and the style: its panels have portrait
	// images, and the AI picks 3 or 4 of them (REQ-583-1, REQ-583-3).
	if (fields.mode === 'strip') {
		return { ...source, style: fields.stripStyle, imageFormat: 'portrait', layout: 'strip' };
	}
	// A continued episode follows on from the earlier panels and needs no source
	// (REQ-499-4); a new story does (REQ-499-5).
	const continued = fields.mode === 'episode' && fields.storyKind === 'continue';
	return {
		...(continued ? {} : source),
		...(fields.mode === 'episode' && { storyKind: fields.storyKind }),
		style: fields.style,
		// Only a custom style sends its description (REQ-97-1).
		...(fields.style === 'custom' && { customStyle: fields.customStyle }),
		...(fields.panelCount !== null && { panelCount: fields.panelCount }),
		imageFormat: fields.imageFormat,
		...(fields.instructions.trim() !== '' && { comicInstructions: fields.instructions }),
	};
};

/** The field an issue of the contract marks, and how. */
const errorFor = (field: unknown, fields: ComposerFields, source: Source): Partial<FieldErrors> => {
	switch (field) {
		case 'panelCount':
			return { panelCount: true };
		case 'comicInstructions':
			return { instructions: true };
		case 'customStyle':
			return { customStyle: customStyleError(fields.customStyle) };
		case 'story':
			return {
				source: (source.story?.length ?? 0) < STORY_MIN_LENGTH ? 'tooShort' : 'tooLong',
			};
		case 'url':
			return { source: 'missing' };
		default:
			return {};
	}
};

/**
 * The request the fields make, decoded with the contract, or the fields it marks. Nothing
 * is sent for invalid input (docs/rules/forms.md, "The path").
 */
export function toRequest(
	fields: ComposerFields,
):
	| { readonly _tag: 'Valid'; readonly input: CreateComicInput }
	| { readonly _tag: 'Invalid'; readonly errors: FieldErrors } {
	const source = splitSource(fields.source);
	const decoded = Schema.decodeUnknownResult(CreateComicInputSchema)(requestOf(fields, source), {
		errors: 'all',
	});
	if (decoded._tag === 'Success') {
		return { _tag: 'Valid', input: decoded.success };
	}
	const errors = formatIssues(decoded.failure.issue).issues.reduce<FieldErrors>(
		(marked, { path }) => {
			const [first] = path ?? [];
			const field = typeof first === 'object' && first !== null ? first.key : first;
			return { ...marked, ...errorFor(field, fields, source) };
		},
		NO_ERRORS,
	);
	return { _tag: 'Invalid', errors };
}

/** Whether the story is near its limit, when the field shows its count (REQ-307-1). */
export const storyCountShown = (text: string, max: number) =>
	Option.fromNullishOr(splitSource(text).story).pipe(
		Option.match({ onNone: () => false, onSome: (story) => story.length >= max * 0.9 }),
	);
