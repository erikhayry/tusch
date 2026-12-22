import { Layer, Schema } from 'effect';
import { Command, Component, UiSchema } from 'effect/ui';
import {
	Appearance,
	ChooseLanguage,
	ChooseStyleLook,
	ChooseTheme,
} from '#lib/features/settings/client/preferences.ts';
import { LocaleSchema } from '#lib/features/settings/contracts/language.ts';
import { ThemeChoiceSchema } from '#lib/features/settings/contracts/theme.ts';

export const PreferencesMessage = UiSchema.TaggedEnum({
	ChoseTheme: { theme: ThemeChoiceSchema },
	ChoseLanguage: { locale: LocaleSchema },
	AppliedLanguage: { locale: LocaleSchema },
	ChoseStyleLook: { on: Schema.Boolean },
});

const PreferencesModel = Schema.Struct({
	theme: ThemeChoiceSchema,
	locale: LocaleSchema,
	/** Whether the editor dresses for the comic's style (#827); on when nothing says so. */
	styleLook: Schema.optionalKey(Schema.Boolean),
});

/** Whether the editor dresses for the comic's style. */
export const dressesForStyle = (preferences: typeof PreferencesModel.Type): boolean =>
	preferences.styleLook !== false;

/**
 * The language, theme and style look, chosen in Settings and shared with the whole app. The App hosts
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
		receives: ['ChoseTheme', 'ChoseLanguage', 'ChoseStyleLook'],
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
		ChoseStyleLook: ($, { on }) =>
			$.evolve({ styleLook: () => on }).run(ChooseStyleLook.make({ on })),
	},
});

export const PreferencesLive = Layer.mergeAll(
	ChooseTheme.layer,
	ChooseLanguage.layer,
	ChooseStyleLook.layer,
).pipe(Layer.provide(Appearance.layer));
