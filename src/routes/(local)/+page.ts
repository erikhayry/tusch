import { getComics } from '#lib/features/comics/client/comic-selectors.ts';
import { comicStore } from '#lib/features/comics/client/comic-store.svelte.ts';
import { ComicsPageDataSchema } from '#lib/types/routeData.ts';
import { z } from 'zod';

export type Props = z.infer<typeof ComicsPageDataSchema>;

export async function load({ parent, data }) {
	await parent();
	const comics = getComics(comicStore.comics);

	// An empty library is shown as it is (REQ-003): the welcome section and the create tile
	// are the way in, so there is no redirect.
	return ComicsPageDataSchema.parse({
		comics,
		hasKey: data.hasKey,
		showWelcome: !data.hasKey && comics.length === 0,
	});
}
