import { AddCharacterValuesSchema } from '#lib/features/comics/contracts/addCharacter.ts';
import { z } from 'zod';

export const AddCharacterFormPropsSchema = AddCharacterValuesSchema.pick({ comicId: true });
export type AddCharacterFormProps = z.infer<typeof AddCharacterFormPropsSchema>;
