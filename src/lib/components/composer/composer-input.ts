// The composer's pure selectors: what its fields become as a request, and which field an
// invalid request marks. The view words each error, so it follows a language switch.
import { Option, Schema, SchemaIssue } from 'effect';
import {
	CreateComicInputSchema,
	STORY_MIN_LENGTH,
	type CreateComicInput,
	type StoryKind,
} from '#lib/features/comics/contracts/create-comic.ts';
import type { ImageFormat, PresetStyle } from '#lib/types/comic.ts';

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
export const ComposerModeSchema = Schema.Literals(['full', 'strip', 'written', 'episode']);
export type ComposerMode = typeof ComposerModeSchema.Type;

/** The fields as the composer holds them. */
export type ComposerFields = {
	readonly mode: ComposerMode;
	readonly source: string;
	readonly style: PresetStyle;
	/** A quick strip's style, kept apart so each mode keeps its own choice. */
	readonly stripStyle: PresetStyle;
	readonly panelCount: number | null;
	readonly imageFormat: ImageFormat;
	readonly instructions: string;
	/** A new episode continues the earlier story, or tells a new one with its characters. */
	readonly storyKind: StoryKind;
};

/** Why the source field is invalid. */
export const SourceErrorSchema = Schema.Literals(['missing', 'tooShort', 'tooLong']);
export type SourceError = typeof SourceErrorSchema.Type;

export const FieldErrorsSchema = Schema.Struct({
	source: Schema.NullOr(SourceErrorSchema),
	panelCount: Schema.Boolean,
	instructions: Schema.Boolean,
});
export type FieldErrors = typeof FieldErrorsSchema.Type;

export const NO_ERRORS: FieldErrors = { source: null, panelCount: false, instructions: false };

const formatIssues = SchemaIssue.makeFormatterStandardSchemaV1();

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
	const instructions = fields.instructions.trim();
	const decoded = Schema.decodeUnknownResult(CreateComicInputSchema)(
		// A quick strip asks only for the source and the style: its panels have portrait
		// images, and the AI picks 3 or 4 of them (REQ-583-1, REQ-583-3).
		fields.mode === 'strip'
			? { ...source, style: fields.stripStyle, imageFormat: 'portrait', layout: 'strip' }
			: {
					// A continued episode follows on from the earlier panels and needs no source
					// (REQ-499-4); a new story does (REQ-499-5).
					...(fields.mode === 'episode' && fields.storyKind === 'continue' ? {} : source),
					...(fields.mode === 'episode' && { storyKind: fields.storyKind }),
					style: fields.style,
					...(fields.panelCount !== null && { panelCount: fields.panelCount }),
					imageFormat: fields.imageFormat,
					...(instructions !== '' && { comicInstructions: fields.instructions }),
				},
		{ errors: 'all' },
	);
	if (decoded._tag === 'Success') {
		return { _tag: 'Valid', input: decoded.success };
	}
	const errors = { ...NO_ERRORS };
	for (const { path } of formatIssues(decoded.failure.issue).issues) {
		const [first] = path ?? [];
		const field = typeof first === 'object' && first !== null ? first.key : first;
		if (field === 'panelCount') {
			errors.panelCount = true;
		} else if (field === 'comicInstructions') {
			errors.instructions = true;
		} else if (field === 'story') {
			errors.source = (source.story?.length ?? 0) < STORY_MIN_LENGTH ? 'tooShort' : 'tooLong';
		} else if (field === 'url') {
			errors.source = 'missing';
		}
	}
	return { _tag: 'Invalid', errors };
}

/** Whether the story is near its limit, when the field shows its count (REQ-307-1). */
export const storyCountShown = (text: string, max: number) =>
	Option.fromNullishOr(splitSource(text).story).pipe(
		Option.match({ onNone: () => false, onSome: (story) => story.length >= max * 0.9 }),
	);
