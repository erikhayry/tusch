import { z } from 'zod';

export const EditSceneFormPropsSchema = z.object({
	comicId: z.string().min(1),
	panelId: z.string().min(1),
	/** The stored scene, as typed. */
	scene: z.string(),
});

export type EditSceneFormProps = z.infer<typeof EditSceneFormPropsSchema>;
