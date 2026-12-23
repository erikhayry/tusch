// The story check after a comic is written (#886): what the AI would fix in its text, each as
// the step that makes the fix, which the editor's Undo takes back
// (docs/canvas-editor/ai-loop/design.md, "A new comic").
import { Effect, Schema } from 'effect';
import type { KeyValueStore } from 'effect/persistence';
import { Command } from 'effect/ui';
import type { StoryCheck, StoryCheckInput } from '#lib/features/comics/contracts/story-check.ts';
import { comicsApi } from '#lib/features/panels/client/panel-image-request.ts';
import { readAiLoop } from '#lib/features/settings/client/ai-loop.ts';
import type { Comic } from '#lib/types/comic.ts';
import type { ComicRepository } from './comic-repository';
import { comicNamed } from './comic-named';
import { rewriteStep, TextStepSchema } from './text-history';

/** One thing the check found, with the step its fix makes. */
export const StoryFixSchema = Schema.Struct({
	problem: Schema.String,
	why: Schema.String,
	/** The fix's button. */
	fix: Schema.String,
	step: TextStepSchema,
});
export type StoryFix = typeof StoryFixSchema.Type;

const StoryReportSchema = Schema.Struct({ checks: Schema.Array(StoryFixSchema) });
const NOTHING_TO_REPORT: typeof StoryReportSchema.Type = { checks: [] };

/** The comic's panels as the AI reads their text: in order, each line with its speaker's name. */
export const storyPanels = (comic: Comic): StoryCheckInput['panels'] => {
	const names = new Map(comic.characters.map(({ id, name }) => [id, name]));
	return comic.panels.map(({ captions, dialogue, visualDescription }) => ({
		captions,
		dialogue: dialogue.map(({ characterId, text }) => ({
			speaker: names.get(characterId) ?? '',
			text,
		})),
		scene: visualDescription,
	}));
};

/** The comic's text as the check reads it. */
export const storyCheckInput = (comic: Comic): StoryCheckInput => ({
	title: comic.title,
	characters: comic.characters.map(({ name }) => name),
	panels: storyPanels(comic),
	...(comic.instructions !== undefined && { instructions: comic.instructions }),
});

/**
 * The checks as fixes of `comic`: each names its panel by number and its speakers by name, so
 * one that names a panel or a speaker the comic lacks, or changes nothing, is left out.
 */
export const storyFixes = (comic: Comic, checks: ReadonlyArray<StoryCheck>): StoryFix[] =>
	checks.flatMap(({ panel: number, text, ...said }) => {
		const panel = comic.panels[number - 1];
		const dialogue = text.dialogue?.map(({ speaker, text: line }) => ({
			characterId: comic.characters.find(({ name }) => name === speaker)?.id,
			text: line,
		}));
		if (panel === undefined || dialogue?.some(({ characterId }) => characterId === undefined)) {
			return [];
		}
		const step = rewriteStep(panel, {
			captions: text.captions ?? panel.captions,
			dialogue:
				dialogue?.flatMap(({ characterId, text: line }) =>
					characterId === undefined ? [] : [{ characterId, text: line }],
				) ?? panel.dialogue,
			visualDescription: text.scene ?? panel.visualDescription,
		});
		return step === null ? [] : [{ ...said, step }];
	});

/**
 * Asks the AI what a reader would notice in a comic that was just written. It never fails:
 * with "Check after drawing" off nothing is sent, and a request that can't be sent or
 * answered reports nothing, so the comic opens as it would have.
 */
export class CheckStory extends Command.Service<CheckStory>()('tusch/comics/CheckStory', {
	args: { comicId: Schema.String },
	success: StoryReportSchema,
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<ComicRepository | KeyValueStore.KeyValueStore>();
			const api = yield* comicsApi;
			return ({ comicId }) =>
				Effect.gen(function* () {
					const { checkAfterDrawing } = yield* readAiLoop;
					if (!checkAfterDrawing) {
						return NOTHING_TO_REPORT;
					}
					const comic = yield* comicNamed(comicId);
					const { checks } = yield* api.storyCheck({ payload: storyCheckInput(comic) });
					return { checks: storyFixes(comic, checks) };
				}).pipe(
					Effect.orElseSucceed(() => NOTHING_TO_REPORT),
					Effect.provideContext(services),
				);
		}),
	);
}
