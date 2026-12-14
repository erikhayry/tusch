import { readGlobalInstructions } from '#lib/features/settings/client/global-instructions.ts';
import { GLOBAL_INSTRUCTIONS_VALUE_KEY } from '#lib/features/settings/contracts/globalInstructions.ts';
import {
	commitGeneratedPanelImage,
	type PanelImageWorkflowDeps,
} from '#lib/features/panels/client/workflows/commit-generated-panel-image.ts';
import {
	CREATE_PANEL_IMAGE_ACTION,
	CreatePanelImageResultSchema,
	toCreatePanelImageValues,
} from '#lib/features/panels/contracts/createPanelImage.ts';
import { encodeFormValue } from '#lib/forms/form-data.ts';
import { ImageFormatEnum, type Comic, type Panel } from '#lib/types/index.ts';
import { INSTRUCTIONS_VALUE_KEY } from '#lib/utils/db/dbTypes.ts';
import { deserialize } from '$app/forms';
import { expectWorkflow } from './asset-workflow';
import { commitGeneratedComic, type ComicWorkflowDeps } from './commit-generated-comic';

export type QuickStripDeps = ComicWorkflowDeps & PanelImageWorkflowDeps;

/** The fields as `use:enhance` would post them: JSON for anything but a string. */
function toFormData(values: Record<string, unknown>): FormData {
	const form = new FormData();
	for (const [key, value] of Object.entries(values)) {
		if (value !== undefined) {
			form.set(key, encodeFormValue(value));
		}
	}
	return form;
}

/**
 * One panel's portrait image, from the create page's action. A failed request, or an answer
 * that isn't a result, leaves the panel without one (REQ-583-4); it does not throw.
 */
async function makePanelImage(deps: QuickStripDeps, comic: Comic, panel: Panel): Promise<boolean> {
	try {
		const values = toCreatePanelImageValues(
			comic.id,
			panel,
			comic.characters,
			comic.style,
			ImageFormatEnum.enum.portrait,
			comic.customStyle,
			comic.instructions,
		);
		const response = await fetch(`?/${CREATE_PANEL_IMAGE_ACTION}`, {
			method: 'POST',
			body: toFormData({
				...values,
				[INSTRUCTIONS_VALUE_KEY]: '',
				[GLOBAL_INSTRUCTIONS_VALUE_KEY]: readGlobalInstructions(),
			}),
			headers: { 'x-sveltekit-action': 'true' },
		});
		const result = deserialize(await response.text());
		const parsed = CreatePanelImageResultSchema.safeParse(
			result.type === 'success' ? result.data : undefined,
		);
		if (!parsed.success) {
			return false;
		}
		return (await commitGeneratedPanelImage(deps, parsed.data)).ok;
	} catch {
		return false;
	}
}

/**
 * Stores a quick strip (REQ-583). The comic is saved first, so a panel whose image fails
 * still keeps the strip; then every panel's image is requested at once. Returns how many
 * panels have no image.
 */
export async function commitQuickStrip(deps: QuickStripDeps, comic: Comic): Promise<number> {
	expectWorkflow(await commitGeneratedComic(deps, comic));
	const saved = await Promise.all(comic.panels.map((panel) => makePanelImage(deps, comic, panel)));
	return saved.filter((ok) => !ok).length;
}
