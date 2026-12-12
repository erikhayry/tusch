import { getComic } from '#lib/features/comics/client/comic-selectors.ts';
import { comicStore } from '#lib/features/comics/client/comic-store.svelte.ts';
import { CreatePageDataSchema } from '#lib/types/routeData.ts';
import { z } from 'zod';

export type Data = z.infer<typeof CreatePageDataSchema>;

export async function load({ url, parent }) {
	await parent();
	// A link can outlive its comic (deleted in another tab), so an unknown id is a plain form, not a 404.
	const source = getComic(comicStore.comics, url.searchParams.get('from') ?? '');

	return CreatePageDataSchema.parse({ source });
}
