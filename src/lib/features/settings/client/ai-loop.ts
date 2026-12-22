import { Effect, Layer, Option, Schema } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { Command, Query } from 'effect/ui';
import {
	AI_LOOP_DEFAULT,
	AI_LOOP_STORAGE_KEYS,
	type AiLoop,
	AiLoopSchema,
	type AiLoopSetting,
	AiLoopSettingSchema,
	OnOffSchema,
} from '../contracts/ai-loop';

const AiLoopTag = Query.Tag('aiLoop');

const SETTINGS = Object.keys(AI_LOOP_STORAGE_KEYS) as ReadonlyArray<AiLoopSetting>;

/** One setting as stored; unreadable storage or an unknown value reads as its default. */
const readSetting = Effect.fn('readAiLoopSetting')(function* (setting: AiLoopSetting) {
	const store = yield* KeyValueStore.KeyValueStore;
	return yield* store.get(AI_LOOP_STORAGE_KEYS[setting]).pipe(
		Effect.map((stored) =>
			Option.match(Schema.decodeUnknownOption(OnOffSchema)(stored), {
				onNone: () => AI_LOOP_DEFAULT[setting],
				onSome: (value) => value === 'on',
			}),
		),
		Effect.orElseSucceed(() => AI_LOOP_DEFAULT[setting]),
	);
});

/** Whether the AI asks before it draws, read as a drawing starts so a change counts at once. */
export const readAiLoop = Effect.gen(function* () {
	const values = yield* Effect.forEach(SETTINGS, (setting) =>
		Effect.map(readSetting(setting), (on) => [setting, on] as const),
	);
	return { ...AI_LOOP_DEFAULT, ...Object.fromEntries(values) } satisfies AiLoop;
});

export class GetAiLoop extends Query.Service<GetAiLoop>()('tusch/settings/GetAiLoop', {
	success: AiLoopSchema,
	staleTime: 'Infinity',
	tags: [AiLoopTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const store = yield* KeyValueStore.KeyValueStore;
			const read = Effect.provideService(readAiLoop, KeyValueStore.KeyValueStore, store);
			return () => read;
		}),
	);
}

/**
 * Keeps one setting for the next visit. Blocked storage is no error: the switch shows the
 * choice until the page closes, and the setting then reads as its default again.
 */
export class SaveAiLoop extends Command.Service<SaveAiLoop>()('tusch/settings/SaveAiLoop', {
	args: { setting: AiLoopSettingSchema, on: Schema.Boolean },
	success: Schema.Void,
	invalidates: () => [AiLoopTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const store = yield* KeyValueStore.KeyValueStore;
			return ({ setting, on }) =>
				store
					.set(AI_LOOP_STORAGE_KEYS[setting], on ? 'on' : 'off')
					.pipe(Effect.orElseSucceed(() => undefined));
		}),
	);
}

export const AiLoopLive = Layer.mergeAll(GetAiLoop.layer, SaveAiLoop.layer);
