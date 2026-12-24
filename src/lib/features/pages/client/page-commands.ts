// The storyboard's and page mode's page changes (REQ-593, REQ-594-3): each runs one domain command, which writes once.
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import {
	addPage,
	deletePage,
	movePanel,
	putPanelBack,
	reorderPanel,
	setPageLayout,
} from '#lib/features/comics/client/page-commands.ts';
import { ComicRepository } from '#lib/features/comics/client/comic-repository.ts';
import { ComicsTag } from '#lib/features/comics/client/list-comics.ts';
import { PageLayoutSchema } from '#lib/types/comic.ts';
import { PagesFailure, PanelMoveSchema } from '../contracts/pages';

/** Runs a page change with the library from the root, any failure as `PagesFailure`. */
const pageLayer = <A>(run: (args: A) => Effect.Effect<void, unknown, ComicRepository>) =>
	Effect.gen(function* () {
		const repository = yield* ComicRepository;
		return (args: A) =>
			run(args).pipe(
				Effect.mapError(() => new PagesFailure()),
				Effect.provideService(ComicRepository, repository),
			);
	});

/**
 * Moves a panel to a slot or a tray (REQ-593-3 … REQ-593-6), or in a Panels comic to a place in
 * its order (#896).
 */
export class MovePanel extends Command.Service<MovePanel>()('tusch/pages/MovePanel', {
	args: { comicId: Schema.String, panelId: Schema.String, move: PanelMoveSchema },
	error: PagesFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		pageLayer(({ comicId, panelId, move }) =>
			move._tag === 'Order'
				? reorderPanel(comicId, panelId, move.index)
				: movePanel(comicId, panelId, move.to),
		),
	);
}

/** Adds an empty page at the end (REQ-593-7). */
export class AddPage extends Command.Service<AddPage>()('tusch/pages/AddPage', {
	args: { comicId: Schema.String },
	error: PagesFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(pageLayer(({ comicId }) => addPage(comicId)));
}

/** Deletes an empty page (REQ-593-8). */
export class DeletePage extends Command.Service<DeletePage>()('tusch/pages/DeletePage', {
	args: { comicId: Schema.String, page: Schema.Int },
	error: PagesFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(pageLayer(({ comicId, page }) => deletePage(comicId, page)));
}

/** Puts a panel kept out of the comic back in, on its own page (#798). */
export class PutPanelBack extends Command.Service<PutPanelBack>()('tusch/pages/PutPanelBack', {
	args: { comicId: Schema.String, panelId: Schema.String },
	error: PagesFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		pageLayer(({ comicId, panelId }) => putPanelBack(comicId, panelId)),
	);
}

/** Sets a page's layout at once, from the right panel or page mode (REQ-594-3, #798). */
export class SetPageLayout extends Command.Service<SetPageLayout>()('tusch/pages/SetPageLayout', {
	args: { comicId: Schema.String, page: Schema.Int, layout: PageLayoutSchema },
	error: PagesFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		pageLayer(({ comicId, page, layout }) => setPageLayout(comicId, page, layout)),
	);
}
