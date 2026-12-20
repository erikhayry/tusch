import AxeBuilder from '@axe-core/playwright';
import { type BrowserContext, expect, type Locator, type Page } from '@playwright/test';
import type { Locale } from '#lib/features/settings/contracts/language.ts';
import { localStorageKey } from '#lib/paraglide/runtime.js';
import { Given, Then, When } from '../../bdd';
import { comicIds, eachView, expectNoFindings, failing, settled } from '../../everyView';
import { type ComicIds, ofComic, VIEW_NAMES, VIEWS } from '../../views';

const schemeOf = (scheme: string) => (scheme === 'dark' ? 'dark' : 'light');

// A view with a dialog opens it before it is checked (`DIALOGS` in everyView.ts), so the
// dialog is checked too ("with its dialog open").

// REQ-035

When(
	/^I scan each view, with its dialog open, in the (light|dark) colour scheme$/,
	async ({ page, ctx }, scheme: string) => {
		await eachView(
			page,
			ctx,
			async (view) => {
				await settled(view);
				const { violations } = await new AxeBuilder({ page: view }).analyze();
				return violations.map(
					({ id, impact, nodes }) =>
						`${id} (${impact}): ${nodes.map((node) => node.target.join(' ')).join(', ')}`,
				);
			},
			{ before: () => page.emulateMedia({ colorScheme: schemeOf(scheme) }), withDialog: true },
		);
	},
);

Then('no view has an accessibility violation', ({ ctx }) => {
	expectNoFindings(ctx.findings);
});

// REQ-040

/** How much wider than the screen a view is, if it is. */
async function sidewaysScroll(view: Page) {
	await settled(view);
	const { scrollWidth, clientWidth } = await view.evaluate(() => ({
		scrollWidth: document.documentElement.scrollWidth,
		clientWidth: document.documentElement.clientWidth,
	}));
	return scrollWidth > clientWidth ? [`${scrollWidth} px wide in ${clientWidth} px`] : [];
}

When(
	'I open each view, with its dialog open, on a {int} px wide screen',
	async ({ page, ctx }, width: number) => {
		await eachView(page, ctx, sidewaysScroll, {
			before: () => page.setViewportSize({ width, height: 640 }),
			withDialog: true,
		});
	},
);

// REQ-735-1: Swedish words are often longer, so English passing says little about Swedish.
// The views' dialogs are opened by their English names, so this run opens none.
When(
	'I open each view in Swedish on a {int} px wide screen',
	async ({ page, ctx }, width: number) => {
		const locale: Locale = 'sv-se';
		await eachView(
			page,
			ctx,
			async (view) => {
				const found = await sidewaysScroll(view);
				// A view that didn't draw in Swedish would pass for the wrong reason.
				const lang = await view.locator('html').getAttribute('lang');
				return lang === locale ? found : [...found, `drawn in "${lang}", not Swedish`];
			},
			{
				before: async () => {
					await page.setViewportSize({ width, height: 640 });
					// The views of a comic share one, made in English like every other check's.
					await comicIds(page);
					// Paraglide keeps the chosen language here; every view loaded after reads it.
					await page.evaluate(([key, value]) => localStorage.setItem(key, value), [
						localStorageKey,
						locale,
					] as const);
				},
			},
		);
	},
);

Then('no view is wider than the screen', ({ ctx }) => {
	expectNoFindings(ctx.findings);
});

// REQ-037, REQ-038: one Tab walk per view proves both.

Given('the app runs', () => {
	// Nothing to set up: every scenario starts from empty storage on the running app.
});

/**
 * What Tab stops on, in document order: a radio group is one stop, its checked radio. A
 * Kit radio group is buttons with a roving tabindex: the others take -1, and the arrow
 * keys reach them. A Kit group that is `required` adds a hidden checkbox with -1 for the
 * form's own check, which Tab never reaches either.
 */
const FOCUSABLE = [
	'a[href]',
	'button:not([disabled]):not([tabindex="-1"])',
	'input:not([disabled]):not([type="hidden"]):not([tabindex="-1"]):not([type="radio"]:not(:checked))',
	'select:not([disabled])',
	'textarea:not([disabled])',
	'summary',
	'[tabindex]:not([tabindex="-1"])',
].join(', ');

/** What a focus indicator changes: the outline or the box shadow. */
function indicator(control: Locator) {
	return control.evaluate((el) => {
		const style = getComputedStyle(el);
		return {
			look: `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor} | ${style.boxShadow}`,
			visible:
				(style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0) ||
				style.boxShadow !== 'none',
		};
	});
}

const describe = (control: Locator) => control.evaluate((el) => el.outerHTML.slice(0, 80));

/** Tabs from the top of the view through each visible control, in order. */
async function tabWalk(page: Page) {
	await settled(page);
	// Under a modal dialog the page is inert: Tab reaches only the dialog (#789).
	const controls = await page
		.locator(FOCUSABLE)
		.locator('visible=true')
		.filter({ hasNot: page.locator('xpath=self::*[ancestor-or-self::*[@inert]]') })
		.all();
	await page.evaluate(() => {
		if (document.activeElement instanceof HTMLElement) {
			document.activeElement.blur();
		}
	});
	const unreached: string[] = [];
	const unmarked: string[] = [];
	for (const control of controls) {
		const before = await indicator(control);
		await page.keyboard.press('Tab');
		const reached = await expect(control)
			.toBeFocused({ timeout: 2_000 })
			.then(
				() => true,
				() => false,
			);
		if (!reached) {
			unreached.push(await describe(control));
			// Out of step from here on: the rest of the walk would only repeat this.
			break;
		}
		const after = await indicator(control);
		if (after.look === before.look || !after.visible) {
			unmarked.push(await describe(control));
		}
	}
	return { unreached, unmarked };
}

When('I press Tab through each view', async ({ page, ctx }) => {
	const walk = { unreached: {}, unmarked: {} } as NonNullable<typeof ctx.walk>;
	ctx.walk = walk;
	await eachView(page, ctx, async (view, name) => {
		const found = await tabWalk(view);
		walk.unreached[name] = found.unreached;
		walk.unmarked[name] = found.unmarked;
		return [];
	});
});

Then('Tab reached every control, in order', ({ ctx }) => {
	expectNoFindings(ctx.walk?.unreached);
});

Then('every control showed a focus indicator when Tab reached it', ({ ctx }) => {
	expectNoFindings(ctx.walk?.unreached);
	expect(failing(ctx.walk?.unmarked)).toEqual({});
});

// REQ-294-5: each view in a context of its own, so nothing comes from the cache.

When('I open each view', async ({ browser, baseURL, ctx }) => {
	const findings: Record<string, string[]> = {};
	ctx.findings = findings;
	const app = new URL(baseURL ?? '').origin;
	// The views of a comic need one: it is made in a context of its own, and each such view
	// opens in a fresh context with only its stored data, so fonts still come from the app.
	let made: { state: Awaited<ReturnType<BrowserContext['storageState']>>; ids: ComicIds } | null =
		null;
	if (VIEW_NAMES.some(ofComic)) {
		const maker = await browser.newContext({ baseURL: app });
		const page = await maker.newPage();
		made = { ids: await comicIds(page), state: await maker.storageState() };
		await maker.close();
	}
	for (const name of VIEW_NAMES) {
		const view = VIEWS[name];
		const context = await browser.newContext(
			typeof view === 'string' || !made ? {} : { storageState: made.state },
		);
		const page = await context.newPage();
		const foreign: string[] = [];
		const fonts: string[] = [];
		page.on('request', (request) => {
			const url = new URL(request.url());
			if (!url.protocol.startsWith('http')) {
				return;
			}
			if (url.origin !== app) {
				foreign.push(request.url());
			} else if (request.resourceType() === 'font') {
				fonts.push(url.pathname);
			}
		});
		const path = typeof view === 'string' ? view : made ? view(made.ids) : '/';
		await page.goto(new URL(path, app).href);
		await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
		await settled(page);
		await page.evaluate(() => document.fonts.ready);
		findings[name] = [
			...foreign.map((url) => `asked ${url}`),
			...(fonts.length === 0 ? ['fetched no font from the app'] : []),
		];
		await context.close();
	}
});

Then(
	'no view asked another host for anything, and each fetched its fonts from the app',
	({ ctx }) => {
		expectNoFindings(ctx.findings);
	},
);
