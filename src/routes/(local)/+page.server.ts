import { BYOK_ACTION } from '#lib/features/settings/contracts/validateApiKey.ts';
import { CONFIG_ACTION } from '#lib/features/settings/contracts/saveModelSettings.ts';
import { DELETE_ITEM_ACTION } from '#lib/features/comics/contracts/deleteItem.ts';
import {
	clientCommandAction,
	hasStoredKey,
	saveModelSettingsAction,
	validateApiKeyAction,
} from '#lib/server/actions/settings-actions.ts';
import { ComicsServerDataSchema } from '#lib/types/routeData.ts';
import type { Actions, PageServerLoad } from './$types';

// Only whether a key is stored: the start page's welcome section reads this flag (REQ-029).
export const load: PageServerLoad = ({ cookies }) =>
	ComicsServerDataSchema.parse({ hasKey: hasStoredKey(cookies) });

// The welcome section posts the key form here, so `/` also accepts `byok`; the models dialog
// that follows a key save posts `config` here too (REQ-033).
export const actions = {
	[DELETE_ITEM_ACTION]: clientCommandAction,
	[BYOK_ACTION]: validateApiKeyAction,
	[CONFIG_ACTION]: saveModelSettingsAction,
} satisfies Actions;
