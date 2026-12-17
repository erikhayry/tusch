import { Schema } from 'effect';

/** Instructions sent with every generation, kept only in the browser (REQ-050). */
export const GLOBAL_INSTRUCTIONS_MAX_LENGTH = 1000;

/** v1's key: instructions saved before v2 are still read (docs/v2/ux-proposal.md, "Saved comics from v1"). */
export const GLOBAL_INSTRUCTIONS_STORAGE_KEY = 'global_instructions';

// Counts UTF-16 code units, as the field's counter does, so the two agree (REQ-300-2).
// The view words the error itself: a message here would be fixed in the language that was
// active when the module loaded, and the language can change without a reload.
export const GlobalInstructionsSchema = Schema.String.check(
	Schema.isMaxLength(GLOBAL_INSTRUCTIONS_MAX_LENGTH),
);
