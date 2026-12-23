import { Context, Effect, Layer, Option, Schema } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { Command, Query } from 'effect/ui';
import {
	GLOBAL_INSTRUCTIONS_STORAGE_KEY,
	GlobalInstructionsSchema,
} from '../contracts/global-instructions';
import { type Locale, LocaleSchema } from '../contracts/language';
import { STYLE_LOOK_STORAGE_KEY } from '../contracts/style-look';
import { THEME_STORAGE_KEY, type ThemeChoice, ThemeChoiceSchema } from '../contracts/theme';
import { setLocale } from '#lib/paraglide/runtime.js';

/**
 * Applies the look and language the user picks in Settings, at once and for later visits.
 * A service, so tests apply nothing to a real document.
 */
export class Appearance extends Context.Service<
	Appearance,
	{
		readonly applyTheme: (theme: ThemeChoice) => Effect.Effect<void>;
		readonly applyLocale: (locale: Locale) => Effect.Effect<void>;
		readonly applyStyleLook: (on: boolean) => Effect.Effect<void>;
	}
>()('tusch/settings/Appearance') {
	static readonly layer = Layer.succeed(
		Appearance,
		Appearance.of({
			// The same key and attribute the script in <head> reads before first paint
			// (src/styles/theme-script.ts), so a reload shows the choice with no flash.
			applyTheme: (theme) =>
				Effect.sync(() => {
					const root = document.documentElement;
					if (theme === 'system') {
						delete root.dataset.theme;
					} else {
						root.dataset.theme = theme;
					}
					try {
						if (theme === 'system') {
							localStorage.removeItem(THEME_STORAGE_KEY);
						} else {
							localStorage.setItem(THEME_STORAGE_KEY, theme);
						}
					} catch {
						// Blocked storage: the choice holds until the page closes.
					}
				}),
			// No reload: a reload would drop what the page holds and interrupt an AI request
			// (REQ-410). Paraglide reads the stored choice on every message, so text drawn
			// after this is in the new language.
			applyLocale: (locale) =>
				Effect.sync(() => {
					setLocale(locale, { reload: false });
					document.documentElement.lang = locale;
				}),
			// Only kept: the editor reads the choice from the Preferences provider.
			applyStyleLook: (on) =>
				Effect.sync(() => {
					try {
						localStorage.setItem(STYLE_LOOK_STORAGE_KEY, on ? 'on' : 'off');
					} catch {
						// Blocked storage: the choice holds until the page closes.
					}
				}),
		}),
	);
}

export class ChooseTheme extends Command.Service<ChooseTheme>()('tusch/settings/ChooseTheme', {
	args: { theme: ThemeChoiceSchema },
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const appearance = yield* Appearance;
			return ({ theme }) => appearance.applyTheme(theme);
		}),
	);
}

export class ChooseLanguage extends Command.Service<ChooseLanguage>()(
	'tusch/settings/ChooseLanguage',
	// It answers with the locale once it applies, so readers redraw in the new language only
	// then: drawn earlier, messages would still read the old one.
	{ args: { locale: LocaleSchema }, success: LocaleSchema },
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const appearance = yield* Appearance;
			return ({ locale }) => appearance.applyLocale(locale).pipe(Effect.as(locale));
		}),
	);
}

export class ChooseStyleLook extends Command.Service<ChooseStyleLook>()(
	'tusch/settings/ChooseStyleLook',
	{ args: { on: Schema.Boolean } },
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const appearance = yield* Appearance;
			return ({ on }) => appearance.applyStyleLook(on);
		}),
	);
}

const InstructionsTag = Query.Tag('globalInstructions');

/** Storage that can't be read or written, for the page to say so. */
export class InstructionsStorageError extends Schema.TaggedError<InstructionsStorageError>()(
	'InstructionsStorageError',
	{},
) {}

/**
 * The saved global instructions. A missing, unreadable or too long value reads as none, as
 * in v1, so a bad value never blocks a generation.
 */
export const readGlobalInstructions = Effect.gen(function* () {
	const store = yield* KeyValueStore.KeyValueStore;
	const stored = yield* store.get(GLOBAL_INSTRUCTIONS_STORAGE_KEY);
	return Option.getOrElse(Schema.decodeUnknownOption(GlobalInstructionsSchema)(stored), () => '');
}).pipe(Effect.orElseSucceed(() => ''));

/** Saves the instructions; empty clears them (REQ-050). */
export const writeGlobalInstructions = Effect.fn('writeGlobalInstructions')(function* (
	text: string,
) {
	const store = yield* KeyValueStore.KeyValueStore;
	yield* (
		text === ''
			? store.remove(GLOBAL_INSTRUCTIONS_STORAGE_KEY)
			: store.set(GLOBAL_INSTRUCTIONS_STORAGE_KEY, text)
	).pipe(Effect.mapError(() => new InstructionsStorageError()));
});

export class GetGlobalInstructions extends Query.Service<GetGlobalInstructions>()(
	'tusch/settings/GetGlobalInstructions',
	{ success: Schema.String, staleTime: 'Infinity', tags: [InstructionsTag] },
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const store = yield* KeyValueStore.KeyValueStore;
			const read = Effect.provideService(
				readGlobalInstructions,
				KeyValueStore.KeyValueStore,
				store,
			);
			return () => read;
		}),
	);
}

export class SaveGlobalInstructions extends Command.Service<SaveGlobalInstructions>()(
	'tusch/settings/SaveGlobalInstructions',
	{
		args: { text: GlobalInstructionsSchema },
		success: Schema.Void,
		error: InstructionsStorageError,
		invalidates: () => [InstructionsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const store = yield* KeyValueStore.KeyValueStore;
			return ({ text }) =>
				writeGlobalInstructions(text).pipe(
					Effect.provideService(KeyValueStore.KeyValueStore, store),
				);
		}),
	);
}
