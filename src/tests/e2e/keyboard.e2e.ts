import { KEY_COOKIE_NAME } from '#lib/utils/cookies.ts';
import { SETTINGS_COPY } from './settingsCopy';
import { m } from '#lib/paraglide/messages.js';
import { expect, type Locator, type Page } from '@playwright/test';
import { contrastRatio } from './contrast';
import { createComicWithoutImages } from './createdComic';
import { gotoHydrated } from './gotoHydrated';
import { activate, chooseOption, focusableControls, tabTo, typeInto } from './keyboard';
import { PATHS, PLAIN_VIEWS, test } from './views';
import { confirmDeletion } from './confirm';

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

test.describe('keyboard: buttons activate with Enter and Space', { tag: '@REQ-037' }, () => {
	test('creates a comic with Enter', async ({ page }) => {
		await gotoHydrated(page, PATHS.create);

		await typeInto(page, page.getByRole('textbox', { name: m.url() }), 'https://example.com/a');
		await activate(page, page.getByRole('button', { name: m.createComicSubmit() }), 'Enter');

		await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}$/);
	});

	test('adds a caption with Enter', async ({ page }) => {
		const { id, panels } = await createComicWithoutImages(page);
		await gotoHydrated(page, `/comic/${id}/${panels[0].id}`);
		const captions = page.getByRole('list', { name: m.captions() }).getByRole('listitem');
		const before = await captions.count();

		await typeInto(page, page.getByRole('textbox', { name: m.newCaption() }), 'KEYBOARD CAPTION');
		await activate(page, page.getByRole('button', { name: m.addCaption() }), 'Enter');

		await expect(captions).toHaveCount(before + 1);
		await expect(captions.last()).toContainText('KEYBOARD CAPTION');
	});

	test('deletes a panel with Space', async ({ page }) => {
		const { id, panels } = await createComicWithoutImages(page);
		await gotoHydrated(page, `/comic/${id}`);
		const items = page.locator('ul[aria-labelledby="panels"] > li');
		await expect(items).toHaveCount(panels.length);

		await activate(page, page.getByRole('button', { name: m.deletePanel({ number: 3 }) }), 'Space');
		await confirmDeletion(page);

		await expect(items).toHaveCount(panels.length - 1);
	});
});

test('keyboard: a select changes value by typing', { tag: '@REQ-037' }, async ({ page }) => {
	// Settings: the model select is reachable and operable too.
	// Without a key the model selects are disabled (REQ-300-1), so store one first.
	await page
		.context()
		.addCookies([{ name: KEY_COOKIE_NAME, value: 'sk-valid-key', url: 'http://localhost:4173' }]);
	await gotoHydrated(page, PATHS.settings);
	const model = page.getByRole('combobox', { name: SETTINGS_COPY.en.selectTextModel });
	await chooseOption(page, model, 'gpt-6-luna');
	await expect(model).toHaveValue('gpt-6-luna');
});

test.describe('keyboard: the focus indicator uses the ring colour', { tag: '@REQ-038' }, () => {
	for (const colorScheme of ['light', 'dark'] as const) {
		test.describe(colorScheme, () => {
			test.use({ colorScheme });
			test('ring colour with at least 3:1 contrast', async ({ page }) => {
				await gotoHydrated(page, PATHS.create);
				const [control] = await visibleControls(page);
				await tabTo(page, control);

				// shadcn-svelte draws focus with the theme's --ring: the border of a library
				// control, or the outline of any other element (app.css). A probe resolves the
				// variable so any colour syntax compares as the computed colour.
				const { ring, border, outline, outlineStyle, background } = await control.evaluate((el) => {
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
				const indicator = outlineStyle !== 'none' ? outline : border;
				expect(indicator).toBe(ring);
				expect(contrastRatio(ring, background)).toBeGreaterThanOrEqual(3);
			});
		});
	}
});

/**
 * One Tab walk per view proves both: Tab reaches every control in document order
 * (REQ-037), and each control shows a focus indicator once focused (REQ-038).
 */
test.describe(
	'keyboard: Tab reaches every control, and it shows a focus indicator',
	{ tag: ['@REQ-037', '@REQ-038'] },
	() => {
		for (const name of PLAIN_VIEWS) {
			test(name, async ({ openView }) => {
				const page = await openView(name);
				const controls = await visibleControls(page);
				await page.locator('body').evaluate(() => (document.activeElement as HTMLElement)?.blur());

				const missing: string[] = [];
				for (const control of controls) {
					const before = await indicator(control);
					await page.keyboard.press('Tab');
					await expect(control).toBeFocused();
					const after = await indicator(control);

					const changed = after.outline !== before.outline || after.boxShadow !== before.boxShadow;
					const visible = after.outlineVisible || after.boxShadow !== 'none';
					if (!changed || !visible) {
						missing.push(await control.evaluate((el) => el.outerHTML.slice(0, 80)));
					}
				}
				expect(missing).toEqual([]);
			});
		}
	},
);
