import { z } from 'zod';

/** The colour scheme the user picked; `system` follows the OS or browser (REQ-419). */
export const ThemeSchema = z.enum(['system', 'light', 'dark']);
export type Theme = z.infer<typeof ThemeSchema>;
