// The storyboard's and page mode's page changes (REQ-593, REQ-594-3): each runs one domain command, which writes once.
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import {
	addPage,
	ComicRepository,
	deletePage,
	movePanel,
	setPageLayout,
} from '#lib/features/comics/client/comic-commands.ts';
import { ComicsTag } from '#lib/features/comics/client/list-comics.ts';
import { PageLayoutSchema } from '#lib/types/comic.ts';
import { PagesFailure, PanelPlaceSchema } from '../contracts/pages';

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

/** Moves a panel to a slot or a tray (REQ-593-3 … REQ-593-6). */
export class MovePanel extends Command.Service<MovePanel>()('tusch/pages/MovePanel', {
	args: { comicId: Schema.String, panelId: Schema.String, to: PanelPlaceSchema },
	error: PagesFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		pageLayer(({ comicId, panelId, to }) => movePanel(comicId, panelId, to)),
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

/** Saves a page's layout from page mode (REQ-594-3). */
export class SetPageLayout extends Command.Service<SetPageLayout>()('tusch/pages/SetPageLayout', {
	args: { comicId: Schema.String, page: Schema.Int, layout: PageLayoutSchema },
	error: PagesFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		pageLayer(({ comicId, page, layout }) => setPageLayout(comicId, page, layout)),
	);
}
