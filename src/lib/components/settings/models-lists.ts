import { AsyncResult } from 'effect/reactivity';
import type { ModelLists } from '#lib/features/settings/contracts/models.ts';

/**
 * The key's model lists once they have loaded, else null. Not the earlier lists while new ones
 * load: they may be the other provider's (#60).
 */
export const listsOf = (result: AsyncResult.AsyncResult<ModelLists, unknown>): ModelLists | null =>
	AsyncResult.isSuccess(result) && !result.waiting ? result.value : null;

/**
 * Whether the lists are still on their way. A failure is not loading: the pickers then open
 * as they always have, with the model already chosen (REQ-031, #1140).
 */
export const loadingLists = (result: AsyncResult.AsyncResult<ModelLists, unknown>) =>
	listsOf(result) === null && !AsyncResult.isFailure(result);
