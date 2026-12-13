import { m } from '#lib/paraglide/messages.js';
import { baseLocale, locales, localizeHref, type Locale } from '#lib/paraglide/runtime.js';
import { expect, type Page } from '@playwright/test';
import { Then, When } from '../../../../../../tests/e2e/bdd';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';

const SWEDISH: Locale = locales.find((locale) => locale !== baseLocale) ?? baseLocale;
const LOCALES = [baseLocale, SWEDISH];

type Example = { placeholder: string; fits: boolean };

/** The field's placeholder, and whether its text fits inside the field's content box. */
async function readExample(page: Page, locale: Locale): Promise<Example> {
	const field = page.getByRole('textbox', { name: m.urlToSource({}, { locale }) });
	await expect(field).toBeVisible();
	return field.evaluate((input: HTMLInputElement) => {
		const style = getComputedStyle(input);
		const context = document.createElement('canvas').getContext('2d');
		if (!context) {
			return { placeholder: input.placeholder, fits: false };
		}
		context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
		const room = input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
		return {
			placeholder: input.placeholder,
			fits: context.measureText(input.placeholder).width <= room,
		};
	});
}

When(
	'I open the "Create New Comic" page in English, then in Swedish, on a 320 px wide screen',
	async ({ page, ctx }) => {
		await page.setViewportSize({ width: 320, height: 640 });
		const read: Example[] = [];
		for (const locale of LOCALES) {
			await gotoHydrated(page, localizeHref('/comic/create', { locale }));
			read.push(await readExample(page, locale));
		}
		ctx.sourceUrlExamples = read;
	},
);

Then(
	`the "Source URL" field's example is {string}, then {string}`,
	async ({ ctx }, english: string, swedish: string) => {
		expect(ctx.sourceUrlExamples?.map(({ placeholder }) => placeholder)).toEqual([
			english,
			swedish,
		]);
	},
);

Then('each example fits the field', async ({ ctx }) => {
	expect(ctx.sourceUrlExamples?.map(({ fits }) => fits)).toEqual([true, true]);
});
