import type { AssetStore } from '#lib/client/assets/asset-store.ts';
import { deleteAssets, type CleanupResult } from '#lib/client/assets/asset-store.ts';
import type { SaveStyleValues } from '../../contracts/savedStyles';
import { base64ToBlob } from '../style-picture';
import { readSavedStyles, writeSavedStyles, type SavedStyle } from '../saved-styles';

export interface SavedStyleDeps {
	assets: AssetStore;
	createId: () => string;
}

/**
 * Saves a generated style: its picture is written to OPFS first, then the card joins the list. A
 * failed list write takes the picture back out, so no file is left without a card.
 */
export async function saveStyle(
	deps: SavedStyleDeps,
	values: SaveStyleValues,
): Promise<SavedStyle> {
	const picture = values.picture
		? await deps.assets.put(base64ToBlob(values.picture, 'image/webp'))
		: undefined;
	const style: SavedStyle = {
		id: deps.createId(),
		name: values.name,
		description: values.description,
		picture,
	};
	try {
		writeSavedStyles([...readSavedStyles(), style]);
	} catch (error) {
		if (picture) {
			await deleteAssets(deps.assets, [picture]);
		}
		throw error;
	}
	return style;
}

/** Removes the card and its picture. The comics made in the style keep their own copy of it. */
export async function deleteStyle(deps: SavedStyleDeps, id: string): Promise<CleanupResult> {
	const styles = readSavedStyles();
	const removed = styles.find((style) => style.id === id);
	writeSavedStyles(styles.filter((style) => style.id !== id));

	return removed?.picture ? deleteAssets(deps.assets, [removed.picture]) : { ok: true };
}
