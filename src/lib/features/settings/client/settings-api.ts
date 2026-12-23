// Settings through the typed client derived from the API definition: the only way the
// client reaches the server (docs/rules/architecture.md, "Dependency rules").
import { Effect, Redacted, Schema } from 'effect';
import { HttpClient } from 'effect/http';
import { HttpApiClient } from 'effect/http-api';
import { Command, Query } from 'effect/ui';
import { TuschApi } from '#lib/api/tusch-api.ts';
import {
	ModelListsSchema,
	SaveModelsInputSchema,
} from '#lib/features/settings/contracts/models.ts';
import { AiProviderSchema } from '#lib/features/settings/contracts/provider.ts';
import { SaveKeyResultSchema } from '#lib/features/settings/contracts/save-key.ts';
import { SettingsStatusSchema } from '#lib/features/settings/contracts/settings-status.ts';

/** Why a settings request failed, in the terms the page shows (defined once). */
export const SettingsFailureReasonSchema = Schema.Literals([
	'invalidKey',
	'rateLimited',
	'permission',
	'provider',
	'connection',
]);
export type SettingsFailureReason = typeof SettingsFailureReasonSchema.Type;

export class SettingsFailure extends Schema.TaggedError<SettingsFailure>()('SettingsFailure', {
	reason: SettingsFailureReasonSchema,
}) {}

/** The API's errors by tag; anything else (no network, an unknown answer) is `connection`. */
const REASONS: Record<string, SettingsFailureReason> = {
	ProviderAuthError: 'invalidKey',
	InvalidInputError: 'invalidKey',
	RateLimitedError: 'rateLimited',
	ProviderPermissionError: 'permission',
	ProviderError: 'provider',
};

const toFailure = (error: { readonly _tag: string }) =>
	new SettingsFailure({ reason: REASONS[error._tag] ?? 'connection' });

/** Every query that reads settings; a command that changes them invalidates it. */
const SettingsTag = Query.Tag('settings');

/** The settings group of the API, reached at this page's origin. */
const settingsApi = Effect.gen(function* () {
	const httpClient = yield* HttpClient.HttpClient;
	return yield* HttpApiClient.group(TuschApi, {
		group: 'settings',
		httpClient,
		baseUrl: location.origin,
	});
});

/** Whether a key is saved, and the models chosen. */
export class GetSettingsStatus extends Query.Service<GetSettingsStatus>()(
	'tusch/settings/GetSettingsStatus',
	{
		success: SettingsStatusSchema,
		error: SettingsFailure,
		// Only Settings changes them, and its commands invalidate the tag.
		staleTime: 'Infinity',
		tags: [SettingsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* settingsApi;
			return () => api.status().pipe(Effect.mapError(toFailure));
		}),
	);
}

/** The models the saved key may use; asked only once a key is saved. */
export class ListModels extends Query.Service<ListModels>()('tusch/settings/ListModels', {
	success: ModelListsSchema,
	error: SettingsFailure,
	staleTime: 'Infinity',
	tags: [SettingsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* settingsApi;
			return () => api.models().pipe(Effect.mapError(toFailure));
		}),
	);
}

/** Checks a key with its provider and keeps it if the provider accepts it (REQ-028). */
export class SaveKey extends Command.Service<SaveKey>()('tusch/settings/SaveKey', {
	// Redacted, so the message log and devtools never show what was typed.
	args: { key: Schema.Redacted(Schema.String), provider: AiProviderSchema },
	success: SaveKeyResultSchema,
	error: SettingsFailure,
	invalidates: () => [SettingsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* settingsApi;
			return ({ key, provider }) =>
				api
					.saveKey({ payload: { key: Redacted.value(key), provider } })
					.pipe(Effect.mapError(toFailure));
		}),
	);
}

/** Keeps the two chosen models (REQ-030). */
export class SaveModels extends Command.Service<SaveModels>()('tusch/settings/SaveModels', {
	args: { models: SaveModelsInputSchema },
	success: SaveModelsInputSchema,
	error: SettingsFailure,
	invalidates: () => [SettingsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* settingsApi;
			return ({ models }) => api.saveModels({ payload: models }).pipe(Effect.mapError(toFailure));
		}),
	);
}
