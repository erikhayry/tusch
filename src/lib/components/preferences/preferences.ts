import { Layer, Schema } from 'effect';
import { Command, Component, UiSchema } from 'effect/ui';
import {
	Appearance,
	ChooseLanguage,
	ChooseTheme,
} from '#lib/features/settings/client/preferences.ts';
import { RememberProvider } from '#lib/features/settings/client/saved-provider.ts';
import { SaveUseAi } from '#lib/features/settings/client/use-ai.ts';
import { LocaleSchema } from '#lib/features/settings/contracts/language.ts';
import { AiProviderSchema } from '#lib/features/settings/contracts/provider.ts';
import { ThemeChoiceSchema } from '#lib/features/settings/contracts/theme.ts';

export const PreferencesMessage = UiSchema.TaggedEnum({
	ChoseTheme: { theme: ThemeChoiceSchema },
	ChoseLanguage: { locale: LocaleSchema },
	AppliedLanguage: { locale: LocaleSchema },
	SavedProvider: { provider: AiProviderSchema },
	ToggledAi: {},
});

export const PreferencesModel = Schema.Struct({
	theme: ThemeChoiceSchema,
	locale: LocaleSchema,
	/** Whose key was saved last, for the messages that name the provider (#60). */
	provider: AiProviderSchema,
	/** Whether Tusch uses AI: off, everything that calls it is hidden (#1028). */
	ai: Schema.Boolean,
});
export type PreferencesModel = typeof PreferencesModel.Type;

/**
 * The language, the theme, the AI provider and whether AI is used, chosen in Settings and shared with the whole app. The App hosts
 * it and reads it, so a new language redraws the shell at once, with no reload (REQ-294-3).
 * Its props are the choices the page started with.
 */
export const PreferencesNoDeps = Component.define({
	name: 'Preferences',
	props: PreferencesModel,
	model: PreferencesModel,
	message: PreferencesMessage,
	shares: {
		value: ({ model }) => model,
		receives: ['ChoseTheme', 'ChoseLanguage', 'SavedProvider', 'ToggledAi'],
	},
	// A Back or forward keeps what was chosen since; it never restores an older choice.
	restore: false,
}).make({
	init: ($) => $.props,
	update: {
		ChoseTheme: ($, { theme }) => $.evolve({ theme: () => theme }).run(ChooseTheme.make({ theme })),
		ChoseLanguage: ($, { locale }) =>
			$.run(
				ChooseLanguage.make({ locale }).pipe(
					Command.map((applied) => PreferencesMessage.AppliedLanguage({ locale: applied })),
				),
			),
		// Shared only now, once messages read the new language (ChooseLanguage).
		AppliedLanguage: ($, { locale }) => $.evolve({ locale: () => locale }),
		SavedProvider: ($, { provider }) =>
			$.evolve({ provider: () => provider }).run(RememberProvider.make({ provider })),
		ToggledAi: ($) => {
			const on = !$.model.ai;
			return $.evolve({ ai: () => on }).run(SaveUseAi.make({ on }));
		},
	},
});

export const PreferencesLive = Layer.mergeAll(
	Layer.mergeAll(ChooseTheme.layer, ChooseLanguage.layer).pipe(Layer.provide(Appearance.layer)),
	RememberProvider.layer,
	SaveUseAi.layer,
);
