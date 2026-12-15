import { m } from '#lib/paraglide/messages.js';
import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { analyzeSettled } from '../axe';
import { comicFrom, Then, When } from '../bdd';
import { confirmDeletion } from '../confirm';
import { contrastRatio } from '../contrast';
import { storedComic } from '../createdComic';
import { gotoHydrated } from '../gotoHydrated';
import { panelRows } from '../pages';
import { activate, chooseOption, focusableControls, tabTo, typeInto } from '../keyboard';
import { SETTINGS_COPY } from '../settingsCopy';
import { PATHS, PLAIN_VIEWS, VIEW_ACTIONS, VIEW_NAMES, type ViewName } from '../views';

/** What one more view may take: a view of a comic makes its comic the first time. */
const PER_VIEW = 8_000;

/** What each check found, per scenario, by view: an empty list is a pass. */
const findings = new Map<string, Record<string, string[]>>();
const found = (testId: string) => {
	const byView = findings.get(testId) ?? {};
	findings.set(testId, byView);
	return byView;
};

/** Every view, as a user gets there; `beforeGoto` sets up its page first. */
async function eachView(
	openView: (
		name: ViewName,
		options?: { beforeGoto?: (page: Page) => Promise<void> },
	) => Promise<Page>,
	names: readonly ViewName[],
	check: (page: Page, name: ViewName) => Promise<string[]>,
	beforeGoto?: (page: Page) => Promise<void>,
) {
	test.info().setTimeout(test.info().timeout + names.length * PER_VIEW);
	const byView = found(test.info().testId);
	for (const name of names) {
		const page = await openView(name, { beforeGoto });
		// The views are open side by side; only the front one takes key presses for sure.
		await page.bringToFront();
		byView[name] = await check(page, name);
	}
}

/** The view after it settles, with its dialog open: a held request keeps the network busy. */
async function settled(page: Page, name: ViewName) {
	await page.waitForLoadState('networkidle');
	await VIEW_ACTIONS[name]?.(page);
	// A dialog fades in: scanned mid-fade, its colours are part-transparent and fail contrast.
	// Infinite animations (a spinner) never finish, so only finite ones are awaited.
	await page.waitForFunction(() =>
		document
			.getAnimations()
			.every(
				(animation) =>
					animation.playState !== 'running' ||
					animation.effect?.getComputedTiming().iterations === Infinity,
			),
	);
}

function expectNoFindings(testId: string) {
	const byView = findings.get(testId) ?? {};
	expect(Object.keys(byView).length).toBeGreaterThan(0);
	const failing = Object.fromEntries(Object.entries(byView).filter(([, list]) => list.length > 0));
	expect(failing).toEqual({});
}

// REQ-035

When(
	/^I scan each view, with its dialog open, in the (light|dark) colour scheme$/,
	async ({ openView }, scheme: string) => {
		const colorScheme = scheme === 'dark' ? 'dark' : 'light';
		await eachView(
			openView,
			VIEW_NAMES,
			async (page, name) => {
				await settled(page, name);
				const { violations } = await analyzeSettled(page);
				return violations.map(
					({ id, impact, nodes }) =>
						`${id} (${impact}): ${nodes.map((node) => node.target.join(' ')).join(', ')}`,
				);
			},
			(page) => page.emulateMedia({ colorScheme }),
		);
	},
);

Then('no view has an accessibility violation', async ({ $testInfo }) => {
	expectNoFindings($testInfo.testId);
});

// REQ-040

When(
	'I open each view, with its dialog open, on a {int} px wide screen',
	async ({ openView }, width: number) => {
		await eachView(
			openView,
			VIEW_NAMES,
			async (page, name) => {
				await settled(page, name);
				const { scrollWidth, clientWidth } = await page.evaluate(() => ({
					scrollWidth: document.documentElement.scrollWidth,
					clientWidth: document.documentElement.clientWidth,
				}));
				return scrollWidth > clientWidth ? [`${scrollWidth} px wide in ${clientWidth} px`] : [];
			},
			(page) => page.setViewportSize({ width, height: 640 }),
		);
	},
);

Then('no view is wider than the screen', async ({ $testInfo }) => {
	expectNoFindings($testInfo.testId);
});

// REQ-037, REQ-038: one Tab walk per view proves both.

/**
 * The visible links, buttons and form controls of the current view, in document order.
 * A radio group is one Tab stop (its checked radio); the others are reached with the arrow keys.
 */
async function visibleControls(page: Page): Promise<Locator[]> {
	await page.waitForLoadState('networkidle');
	return focusableControls(page)
		.and(page.locator(':not(input[type="radio"]:not(:checked))'))
		.locator('visible=true')
		.all();
}

/** What a focus indicator would change: outline and box-shadow. */
function indicator(control: Locator) {
	return control.evaluate((el) => {
		const style = getComputedStyle(el);
		return {
			outline: `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`,
			outlineVisible: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0,
			boxShadow: style.boxShadow,
		};
	});
}

const describe = (control: Locator) => control.evaluate((el) => el.outerHTML.slice(0, 80));

/** Per view: the controls Tab skipped or reached out of order, and those with no indicator. */
const walks = new Map<
	string,
	{ unreached: Record<string, string[]>; unmarked: Record<string, string[]> }
>();

When('I press Tab through each view', async ({ openView, $testInfo }) => {
	const walk = { unreached: {}, unmarked: {} } as {
		unreached: Record<string, string[]>;
		unmarked: Record<string, string[]>;
	};
	walks.set($testInfo.testId, walk);
	await eachView(openView, PLAIN_VIEWS, async (page, name) => {
		const controls = await visibleControls(page);
		await page.locator('body').evaluate(() => (document.activeElement as HTMLElement)?.blur());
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
			const changed = after.outline !== before.outline || after.boxShadow !== before.boxShadow;
			const visible = after.outlineVisible || after.boxShadow !== 'none';
			if (!changed || !visible) {
				unmarked.push(await describe(control));
			}
		}
		walk.unreached[name] = unreached;
		walk.unmarked[name] = unmarked;
		return [];
	});
});

function walkOf(testId: string) {
	const walk = walks.get(testId);
	expect(walk, 'no Tab walk ran').toBeDefined();
	expect(Object.keys(walk?.unreached ?? {}).length).toBeGreaterThan(0);
	return walk;
}

const failing = (byView: Record<string, string[]> = {}) =>
	Object.fromEntries(Object.entries(byView).filter(([, list]) => list.length > 0));

Then('Tab reached every control, in order', async ({ $testInfo }) => {
	expect(failing(walkOf($testInfo.testId)?.unreached)).toEqual({});
});

Then('every control showed a focus indicator when Tab reached it', async ({ $testInfo }) => {
	const walk = walkOf($testInfo.testId);
	expect(failing(walk?.unreached)).toEqual({});
	expect(failing(walk?.unmarked)).toEqual({});
});

When(
	/^I press Tab to the first control on the create page, in the (light|dark) colour scheme$/,
	async ({ page }, scheme: string) => {
		await page.emulateMedia({ colorScheme: scheme === 'dark' ? 'dark' : 'light' });
		await gotoHydrated(page, PATHS.create);
		const [control] = await visibleControls(page);
		expect(control).toBeDefined();
		if (control) {
			await tabTo(page, control);
		}
	},
);

Then(
	'its indicator is the ring colour, with at least 3:1 contrast to the page',
	async ({ page }) => {
		// shadcn-svelte draws focus with the theme's --ring: the border of a library control, or
		// the outline of any other element (app.css). A probe resolves the variable, so any
		// colour syntax compares as the computed colour.
		const { ring, border, outline, outlineStyle, background } = await page.evaluate(() => {
			const el = document.activeElement ?? document.body;
			const probe = document.createElement('span');
			probe.style.color = 'var(--ring)';
			document.body.append(probe);
			const ring = getComputedStyle(probe).color;
			probe.remove();
			const style = getComputedStyle(el);
			return {
				ring,
				border: style.borderTopColor,
				outline: style.outlineColor,
				outlineStyle: style.outlineStyle,
				background: getComputedStyle(document.body).backgroundColor,
			};
		});
		expect(outlineStyle !== 'none' ? outline : border).toBe(ring);
		expect(contrastRatio(ring, background)).toBeGreaterThanOrEqual(3);
	},
);

// REQ-037: keyboard-only use of buttons and selects.

When('I type an article address and press Enter on {string}', async ({ page }, button: string) => {
	expect(button).toBe(m.createComicSubmit());
	await gotoHydrated(page, PATHS.create);
	await typeInto(page, page.getByRole('textbox', { name: m.url() }), 'https://example.com/a');
	await activate(page, page.getByRole('button', { name: button }), 'Enter');
});

const captionsOf = (page: Page) =>
	page.getByRole('list', { name: m.captions() }).getByRole('listitem');

When(
	'I type {string} as a new caption on panel 1 and press Enter',
	async ({ page, ctx }, caption: string) => {
		const { id, panels } = comicFrom(ctx);
		await gotoHydrated(page, `/comic/${id}/${panels[0]?.id}`);
		await expect(captionsOf(page).first()).toBeVisible();
		await typeInto(page, page.getByRole('textbox', { name: m.newCaption() }), caption);
		await activate(page, page.getByRole('button', { name: m.addCaption() }), 'Enter');
	},
);

Then("panel 1's last caption is {string}", async ({ page }, caption: string) => {
	await expect(captionsOf(page).last()).toContainText(caption);
	await expect(page.getByRole('textbox', { name: m.newCaption() })).toHaveValue('');
});

When('I press Space on {string} and confirm', async ({ page, ctx }, button: string) => {
	expect(button).toBe(m.deletePanel({ number: 3 }));
	await gotoHydrated(page, `/comic/${comicFrom(ctx).id}`);
	await activate(page, page.getByRole('button', { name: button }), 'Space');
	await confirmDeletion(page);
});

Then('the comic has one panel fewer', async ({ page, ctx }) => {
	const { id, panels } = comicFrom(ctx);
	await expect(panelRows(page)).toHaveCount(panels.length - 1);
	expect((await storedComic(page, id)).panels).toHaveLength(panels.length - 1);
});

const textModel = (page: Page) =>
	page
		.getByTestId('configform-test-id')
		.getByRole('combobox', { name: SETTINGS_COPY.en.selectTextModel });

When('I choose {string} as the text model with the keyboard', async ({ page }, model: string) => {
	await gotoHydrated(page, PATHS.settings);
	await chooseOption(page, textModel(page), model);
});

Then('the text model select shows {string}', async ({ page }, model: string) => {
	await expect(textModel(page)).toHaveValue(model);
});

// REQ-033

const ORIGIN = 'http://localhost:4173';
// The server never reads the comics (they live in the browser), so any ids address the routes.
const COMIC_ID = '00000000-0000-4000-8000-0000000000c0';
const PANEL_ID = '00000000-0000-4000-8000-0000000000a0';
const ROUTES: Record<string, string> = {
	'my library': '/',
	'the create page': '/comic/create',
	"a comic's page": `/comic/${COMIC_ID}`,
	"a panel's page": `/comic/${COMIC_ID}/${PANEL_ID}`,
	"a comic's viewer": `/comic/${COMIC_ID}/view`,
	Settings: '/settings',
};

/** POST a form action the way `use:enhance` does and return SvelteKit's result. */
async function postAction(request: APIRequestContext, path: string, action: string) {
	const response = await request.post(`${path}?/${action}`, {
		headers: { origin: ORIGIN, 'x-sveltekit-action': 'true', accept: 'application/json' },
		form: { probe: '1' },
	});
	return (await response.json()) as { type: string; error?: { message: string } };
}

When(/^a form posts each action to (.+)$/, async ({ ctx }, where: string) => {
	expect(ROUTES[where], where).toBeDefined();
	ctx.url = ROUTES[where];
});

const names = (list: string) => [...list.matchAll(/"([^"]+)"/g)].map(([, name]) => name ?? '');

Then(
	/^it handles (nothing|"[^"]+"(?:, "[^"]+")*(?: and "[^"]+")?) and refuses ("[^"]+"(?:, "[^"]+")*(?: and "[^"]+")?)$/,
	async ({ request, ctx }, handledList: string, refusedList: string) => {
		const path = ctx.url ?? '';
		const handled = names(handledList);
		for (const action of handled) {
			const result = await postAction(request, path, action);
			expect(result.error?.message, `${path} should handle ?/${action}`).not.toBe('Not Found');
		}
		// A page without a +page.server.ts has no actions, so SvelteKit answers POST with 405.
		const rejection = handled.length === 0 ? 'Method Not Allowed' : 'Not Found';
		for (const action of names(refusedList)) {
			const result = await postAction(request, path, action);
			expect(result, `${path} must not expose ?/${action}`).toMatchObject({
				type: 'error',
				error: { message: rejection },
			});
		}
	},
);
