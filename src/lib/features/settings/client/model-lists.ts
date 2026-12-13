import { IMAGE_MODEL_KEY, TEXT_MODEL_KEY } from '#lib/types/index.ts';
import { AiModelsResponseSchema, SettingsPageDataSchema } from '#lib/types/routeData.ts';
import { z } from 'zod';

/**
 * The provider's models split into the two choosers. Null when the provider can't list them,
 * which is the case without a working key; the caller decides what that means for it.
 */
export async function loadModelLists(
	fetchModels: typeof fetch,
): Promise<z.infer<typeof SettingsPageDataSchema> | null> {
	const response = await fetchModels('/api/ai/models');
	if (!response.ok) {
		return null;
	}

	const { data } = AiModelsResponseSchema.parse(await response.json());
	const ids = data.map(({ id }) => id);

	return SettingsPageDataSchema.parse({
		[TEXT_MODEL_KEY]: ids.filter((id) => !id.includes('image')),
		[IMAGE_MODEL_KEY]: ids.filter((id) => id.includes('image')),
	});
}
