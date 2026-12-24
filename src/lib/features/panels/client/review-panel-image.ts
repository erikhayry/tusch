// The check after a drawing (#881): the AI looks at the new image against the brief it was
// drawn from, the characters' looks and the panels around it.
import { Effect, Schema, Struct } from 'effect';
import { Command } from 'effect/ui';
import type { AssetStore } from '#lib/client/assets/asset-store.ts';
import type { ComicRepository } from '#lib/features/comics/client/comic-repository.ts';
import { type PanelReviewResult, PanelReviewResultSchema } from '../contracts/panel-review';
import { asDataUrl, comicsApi, currentImage, panelPrompt } from './panel-image-request';
import { findComic } from './workflows/save-cover-image';

const NOTHING_TO_REPORT: PanelReviewResult = { checks: [] };

/**
 * Asks the AI what it sees. It never fails: a review that can't be sent or answered is
 * nothing to report, and the image stays as it is. A newer drawing's review replaces one
 * still on its way.
 */
export class ReviewPanelImage extends Command.Service<ReviewPanelImage>()(
	'tusch/panels/ReviewPanelImage',
	{
		args: {
			comicId: Schema.String,
			panelId: Schema.String,
			/** What the drawing was asked with. */
			instructions: Schema.String,
			/** The characters whose look was attached. */
			references: Schema.Array(Schema.String),
			/** A landscape drawn from the approved portrait: it is checked against it (#882). */
			fromPortrait: Schema.optionalKey(Schema.Boolean),
		},
		success: PanelReviewResultSchema,
		mode: 'switch',
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<AssetStore | ComicRepository>();
			const api = yield* comicsApi;
			return ({ comicId, panelId, instructions, references, fromPortrait }) =>
				Effect.gen(function* () {
					const comic = yield* findComic(comicId);
					const index = comic.panels.findIndex(({ id }) => id === panelId);
					const panel = comic.panels[index];
					const portrait = fromPortrait ? yield* asDataUrl(panel?.image?.portrait) : undefined;
					const image = fromPortrait
						? yield* asDataUrl(panel?.image?.landscape)
						: yield* currentImage(panel?.image);
					// Without both there is nothing to compare.
					if (!panel || !image || (fromPortrait && !portrait)) {
						return NOTHING_TO_REPORT;
					}
					const before = comic.panels[index - 1];
					const after = comic.panels[index + 1];
					return yield* api.panelReview({
						payload: {
							panel: panelPrompt(panel),
							...(before && { before: panelPrompt(before) }),
							...(after && { after: panelPrompt(after) }),
							characters: comic.characters.map((character) => Struct.omit(character, ['images'])),
							attached: comic.characters
								.filter(({ id }) => references.includes(id))
								.map(({ name }) => name),
							instructions,
							image,
							...(portrait && { portrait }),
						},
					});
				}).pipe(
					Effect.orElseSucceed(() => NOTHING_TO_REPORT),
					Effect.provideContext(services),
				);
		}),
	);
}
