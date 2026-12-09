import { SettingsPageDataSchema } from '#lib/types/routeData.ts';
import { ConfigStateSchema } from '#lib/utils/db/dbTypes.ts';
import { z } from 'zod';

export const ModelFieldsPropsSchema = z.object({
	models: SettingsPageDataSchema,
	config: ConfigStateSchema,
	/** Without a key the controls are disabled and the hint with `noKeyHintId` describes them. */
	hasKey: z.boolean(),
	noKeyHintId: z.string().optional(),
});

export type ModelFieldsProps = z.infer<typeof ModelFieldsPropsSchema>;
