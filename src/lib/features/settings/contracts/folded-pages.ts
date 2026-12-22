import { Schema } from 'effect';

/** Where the Pages list keeps which pages are folded shut, per comic, in this browser (#892). */
export const FOLDED_PAGES_STORAGE_KEY = 'folded_pages';

/** Each comic's folded pages, by their index from 0; a comic not named has every page open. */
export const FoldedPagesSchema = Schema.Record(Schema.String, Schema.Array(Schema.Int));
