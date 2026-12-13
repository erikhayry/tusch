import { SettingsPageDataSchema } from '#lib/types/routeData.ts';
import { z } from 'zod';

export const ModelsDialogPropsSchema = z.object({
	/** The provider's models, listed by the key form before the dialog opens. */
	models: SettingsPageDataSchema,
});

/**
 * `open` is bound by the parent. `onSaved` runs after the models are committed, so a page
 * that shows them (Settings) can reload its data. `onCloseAutoFocus` moves focus when the
 * dialog closes, since the key form's button it opened from is gone.
 */
export type ModelsDialogProps = z.infer<typeof ModelsDialogPropsSchema> & {
	open: boolean;
	onSaved?: () => Promise<void> | void;
	onCloseAutoFocus?: (event: Event) => void;
};
