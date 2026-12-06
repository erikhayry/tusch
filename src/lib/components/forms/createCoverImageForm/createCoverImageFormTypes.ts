import { CreateCoverImageValuesSchema } from '#lib/features/comics/contracts/createCoverImage.ts';
import { GLOBAL_INSTRUCTIONS_VALUE_KEY } from '#lib/features/settings/contracts/globalInstructions.ts';
import { EXISTING_IMAGE_VALUE_KEY } from '#lib/features/panels/contracts/createPanelImage.ts';
import { ImageVariantEnum } from '#lib/types/index.ts';
import { INCLUDE_IMAGE_VALUE_KEY, INSTRUCTIONS_VALUE_KEY } from '#lib/utils/db/dbTypes.ts';
import { z } from 'zod';

export const CreateCoverImageFormPropsSchema = z.object({
	label: z.string(),
	values: CreateCoverImageValuesSchema.omit({
		[INSTRUCTIONS_VALUE_KEY]: true,
		[GLOBAL_INSTRUCTIONS_VALUE_KEY]: true,
		[INCLUDE_IMAGE_VALUE_KEY]: true,
		[EXISTING_IMAGE_VALUE_KEY]: true,
	}),
	/** Asset id of the variant the cover already has; set when this form makes the other one (REQ-280-1). */
	baseImage: z.string().optional(),
	/** Asset id of the cover's primary variant: the preview, and the image "Include Image" sends (REQ-413-2). */
	imageName: z.string().optional(),
	imageVariant: ImageVariantEnum.optional(),
	onSuccess: z.function({ input: [], output: z.void() }).optional(),
});

export type CreateCoverImageFormProps = z.infer<typeof CreateCoverImageFormPropsSchema>;
