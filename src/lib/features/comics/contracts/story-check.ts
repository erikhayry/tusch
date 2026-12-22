// The story check after a comic is written (#886): the AI reads the panels and points out up
// to three things a reader would notice, each with a fix that changes one panel's text
// (docs/canvas-editor/ai-loop/design.md, "A new comic").
import { Schema } from 'effect';
import { COMIC_INSTRUCTIONS_MAX_LENGTH } from '#lib/types/comic.ts';

/** The most things a check lists. */
const STORY_CHECKS_MAX = 3;
/** The most panels a check reads: more than any comic the app writes. */
const STORY_PANELS_MAX = 200;

const SpokenLineSchema = Schema.Struct({ speaker: Schema.String, text: Schema.String });

/** A panel's text as the check reads it; a line names its speaker, not an id. */
export const StoryPanelSchema = Schema.Struct({
	captions: Schema.Array(Schema.String),
	dialogue: Schema.Array(SpokenLineSchema),
	scene: Schema.String,
});

export const StoryCheckInputSchema = Schema.Struct({
	title: Schema.String,
	characters: Schema.Array(Schema.String),
	/** The panels in reading order: a check names one by its number, from 1. */
	panels: Schema.Array(StoryPanelSchema).check(Schema.isMaxLength(STORY_PANELS_MAX)),
	instructions: Schema.optionalKey(
		Schema.String.check(Schema.isMaxLength(COMIC_INSTRUCTIONS_MAX_LENGTH)),
	),
});
export type StoryCheckInput = typeof StoryCheckInputSchema.Type;

/**
 * One thing a reader would notice. Its fix rewrites one panel's text: `text` holds only what
 * changes, and what it leaves out stays as it is.
 */
export const StoryCheckSchema = Schema.Struct({
	problem: Schema.String,
	why: Schema.String,
	/** The fix's button, a few words: "Shorten it". */
	fix: Schema.String,
	panel: Schema.Int,
	text: Schema.Struct({
		captions: Schema.optionalKey(Schema.Array(Schema.String)),
		dialogue: Schema.optionalKey(Schema.Array(SpokenLineSchema)),
		scene: Schema.optionalKey(Schema.String),
	}),
});
export type StoryCheck = typeof StoryCheckSchema.Type;

/** `checks` is empty when there is nothing to report: the comic opens then. */
export const StoryCheckResultSchema = Schema.Struct({
	checks: Schema.Array(StoryCheckSchema).check(Schema.isMaxLength(STORY_CHECKS_MAX)),
});
export type StoryCheckResult = typeof StoryCheckResultSchema.Type;

/** A check as the model may write it: `null` for what a fix leaves as it is. */
type Answered = {
	readonly problem: string;
	readonly why: string;
	readonly fix: string;
	readonly panel: number;
	readonly captions: ReadonlyArray<string> | null;
	readonly dialogue: ReadonlyArray<typeof SpokenLineSchema.Type> | null;
	readonly scene: string | null;
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The checks worth showing, whatever the model returned: those that say what is wrong, name a
 * panel the comic has, have only its characters speak and change something in it, cut to the
 * most a check lists.
 */
export const storyChecks = (
	answered: ReadonlyArray<Answered>,
	{ characters, panels }: Pick<StoryCheckInput, 'characters' | 'panels'>,
): StoryCheck[] =>
	answered
		.flatMap(({ panel, captions, dialogue, scene, ...said }): StoryCheck[] => {
			const now = panels[panel - 1];
			const problem = said.problem.trim();
			const fix = said.fix.trim();
			if (!Number.isInteger(panel) || now === undefined || problem === '' || fix === '') {
				return [];
			}
			if (dialogue?.some(({ speaker }) => !characters.includes(speaker))) {
				return [];
			}
			const text = {
				...(captions !== null && !same(captions, now.captions) && { captions }),
				...(dialogue !== null && !same(dialogue, now.dialogue) && { dialogue }),
				...(scene !== null && scene.trim() !== '' && scene !== now.scene && { scene }),
			};
			return Object.keys(text).length === 0
				? []
				: [{ problem, why: said.why.trim(), fix, panel, text }];
		})
		.slice(0, STORY_CHECKS_MAX);
