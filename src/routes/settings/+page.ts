import { IMAGE_MODEL_KEY, TEXT_MODEL_KEY } from '#lib/types/index.ts';
import { loadModelLists } from '#lib/features/settings/client/model-lists.ts';
import {
	SettingsRouteDataSchema,
	type SettingsRouteData,
} from '#lib/features/settings/contracts/settingsPage.ts';

export type Props = SettingsRouteData;

export async function load({ fetch, data }): Promise<Props> {
	// Without a working key there are no models to list yet; the page must still
	// render so the key can be entered.
	const models = (await loadModelLists(fetch)) ?? {
		[TEXT_MODEL_KEY]: [],
		[IMAGE_MODEL_KEY]: [],
	};

	return SettingsRouteDataSchema.parse({
		...models,
		config: data.config,
		hasKey: data.hasKey,
	});
}
