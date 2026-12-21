import { Schema } from 'effect';

/** Where the editor keeps whether its side panels are hidden, in this browser only (#795). */
export const SIDE_PANELS_STORAGE_KEY = 'side_panels';

/** The editor's side panels, shown or hidden; a missing or unknown value reads as shown. */
export const SidePanelsSchema = Schema.Literals(['shown', 'hidden']);
export type SidePanels = typeof SidePanelsSchema.Type;
