// A new key typed where a rejected key's failure shows (#1056). The words the steps name are
// the ticket's, quoted until the messages exist.
import { expect, type BrowserContext, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { MOCK_GOOGLE_MODELS } from '#lib/server/ai/mock/responses.ts';
import { SETTINGS_COOKIE } from '#lib/server/api/settings.ts';
import { activityCard } from '../../activityCard';
import { type Ctx, Given, Then, When } from '../../bdd';
import { ComposerPage } from '../../composer/pages/composerPage';
import { ARTICLE, createComic, setUpAi, submitComic } from '../../createdComic';
import { activate, typeInto } from '../../keyboard';
import { makeImage, startImage, stored } from '../../panelImages';
import { STORY } from '../../steps/comics';
import { openWide, selectOnCanvas } from '../../workspace/canvas';
import { button, openCrop } from '../../workspace/crops';
import { WorkspacePage } from '../../workspace/pages/workspacePage';
import { addPanel } from '../../workspace/steps/panels';
import { keepKey, keyCookie, SettingsPage } from '../pages/settingsPage';
import { saveGoogleKey } from './provider';

const GOOD_KEY = 'sk-e2e-key';
/** The mock fails every AI request made with it, as a provider does with a revoked key. */
const REVOKED_KEY = 'sk-mock-error:auth';
const NEW_KEY = 'sk-new-key';
/** What is typed by the words the scenario uses; the mock rejects a key containing "invalid". */
const TYPED_KEYS = { 'a new key': NEW_KEY, 'an invalid key': 'sk-invalid-new-key', 'no key': '' };

const failureOf = (page: Page, ctx: Ctx) =>
	ctx.failure ?? activityCard(page, ctx.card ?? 'panel', 'failed');

const keyField = (page: Page, ctx: Ctx, provider = 'OpenAI') =>
	failureOf(page, ctx).getByLabel(`New ${provider} key`, { exact: true });

const revoke = (context: BrowserContext) => keepKey(context, REVOKED_KEY);

async function expectNothingDrawn(page: Page, ctx: Ctx) {
	expect((await stored(page, ctx)).panels[0]?.image).toBeUndefined();
}

Given(
	/^I saved my (OpenAI|Google) key and models, and (?:OpenAI|Google) no longer accepts the key$/,
	async ({ page, context }, provider: string) => {
		// The comic was made with OpenAI's key and models, saved through Settings.
		if (provider === 'Google') {
			await new SettingsPage(page).goto();
			const settings = await saveGoogleKey(page);
			await settings.chooseModels(
				MOCK_GOOGLE_MODELS[0],
				MOCK_GOOGLE_MODELS[1],
				settings.modelsDialog,
			);
			await expect(settings.modelsDialog).toHaveCount(0);
		}
		await revoke(context);
	},
);

Given(
	/^panel 1's drawing failed because OpenAI didn't accept my key(, and no models are chosen)?$/,
	async ({ page, context, ctx, $testInfo }, noModels: string | null) => {
		// A comic, a failed drawing and a second one, all through the UI.
		$testInfo.setTimeout(30_000);
		ctx.comicUrl = await createComic(page);
		if (noModels) {
			await context.clearCookies({ name: SETTINGS_COOKIE.textModel });
			await context.clearCookies({ name: SETTINGS_COOKIE.imageModel });
		}
		await revoke(context);
		await startImage(page, ctx, {});
		await expect(failureOf(page, ctx)).toBeVisible({ timeout: 30_000 });
	},
);

Then(
	'the failure has a field {string} and a {string} button',
	async ({ page, ctx }, label: string, name: string) => {
		const failure = failureOf(page, ctx);
		await expect(failure).toBeVisible({ timeout: 30_000 });
		const field = failure.getByLabel(label, { exact: true });
		await expect(field).toBeVisible();
		await expect(field).toHaveAttribute('type', 'password');
		await expect(failure.getByRole('button', { name, exact: true })).toBeVisible();
	},
);

When(
	/^I type (a new key|an invalid key|no key) and press "([^"]*)"$/,
	async ({ page, ctx }, what: keyof typeof TYPED_KEYS, name: string) => {
		const field = keyField(page, ctx);
		// Checked first, so a missing field says so rather than Tab running out of time.
		await expect(field).toBeVisible();
		await typeInto(page, field, TYPED_KEYS[what]);
		const visited: string[] = [];
		ctx.visited = visited;
		page.on('framenavigated', (frame) => {
			if (frame === page.mainFrame()) {
				visited.push(new URL(frame.url()).pathname);
			}
		});
		await activate(page, failureOf(page, ctx).getByRole('button', { name, exact: true }));
	},
);

Then(
	'panel 1 is drawn, with no visit to Settings, and Settings says a key is saved',
	async ({ page, context, ctx }) => {
		await expect
			.poll(async () => (await stored(page, ctx)).panels[0]?.image, { timeout: 30_000 })
			.toBeDefined();
		await expect(new WorkspacePage(page).image).toBeVisible();
		expect(ctx.visited).not.toContain('/settings');
		expect(decodeURIComponent((await keyCookie(context))?.value ?? '')).toBe(NEW_KEY);
		const settings = new SettingsPage(page);
		await settings.goto();
		await expect(settings.keyGroup.getByText(m.keyBadgeSaved(), { exact: true })).toBeVisible();
	},
);

Then(
	/^"([^"]*)" shows under the field with focus in it, and nothing is drawn$/,
	async ({ page, ctx }, message: string) => {
		const field = keyField(page, ctx);
		const error = failureOf(page, ctx).getByText(message, { exact: true });
		await expect(error).toBeVisible();
		await expect(field).toBeFocused();
		await expect(field).toHaveAttribute('aria-invalid', 'true');
		await expect(field).toHaveAccessibleDescription(new RegExp(message.replaceAll('.', '\\.')));
		const [below, above] = [await error.boundingBox(), await field.boundingBox()];
		expect(below!.y).toBeGreaterThan(above!.y);
		await expectNothingDrawn(page, ctx);
		expect(ctx.requests?.bodies).toHaveLength(1);
	},
);

Given('OpenAI no longer accepts my key', async ({ page, context }) => {
	await setUpAi(page);
	await revoke(context);
});

/** A comic is made while the key still works, then the key stops being accepted again. */
async function comicBeforeRevocation(page: Page, context: BrowserContext, ctx: Ctx) {
	await keepKey(context, GOOD_KEY);
	ctx.comicUrl = await createComic(page);
}

type Action = (page: Page, context: BrowserContext, ctx: Ctx) => Promise<void>;

/** Each AI action of the outline, run as a user runs it until its failure shows. */
const ACTIONS: Record<string, Action> = {
	'making a new comic': async (page, _context, ctx) => {
		ctx.card = 'comic';
		await submitComic(page, { source: STORY });
	},
	'adding a panel': async (page, context, ctx) => {
		await comicBeforeRevocation(page, context, ctx);
		await revoke(context);
		ctx.card = 'newPanel';
		await addPanel(page, ctx, m.addPanelAfter({ number: 1 }), '', false);
	},
	'asking for other ways to say a text': async (page, context, ctx) => {
		await comicBeforeRevocation(page, context, ctx);
		await revoke(context);
		await openWide(page, ctx.comicUrl!);
		await selectOnCanvas(page, 1);
		const { inspector } = new WorkspacePage(page);
		await activate(
			page,
			inspector.getByRole('button', { name: m.suggestForCaption({ number: 1 }), exact: true }),
		);
		ctx.failure = inspector.getByRole('group', { name: m.otherWays(), exact: true });
		await expect(ctx.failure).toContainText(m.failedNotSetUp({ provider: 'OpenAI' }));
	},
	"fixing a character's crop": async (page, context, ctx) => {
		await comicBeforeRevocation(page, context, ctx);
		await makeImage(page, ctx, 1);
		await revoke(context);
		ctx.card = 'cropFix';
		const { dialog } = await openCrop(page, ctx);
		await activate(page, button(dialog, m.fixCrop()));
	},
	'making a custom style': async (page, _context, ctx) => {
		const composer = new ComposerPage(page);
		await composer.goto();
		await composer.startStyle(`Loose ink drawings for ${ARTICLE}`);
		ctx.failure = page.getByRole('region', {
			name: m.generationFailedStyleTitle(),
			exact: true,
		});
	},
};

When(
	/^(making a new comic|adding a panel|asking for other ways to say a text|fixing a character's crop|making a custom style) fails$/,
	async ({ page, context, ctx, $testInfo }, action: string) => {
		// Some actions need a comic and an image of it first.
		$testInfo.setTimeout(30_000);
		await ACTIONS[action]!(page, context, ctx);
		await expect(failureOf(page, ctx)).toBeVisible({ timeout: 30_000 });
	},
);

When("panel 1's drawing fails because of a rate limit", async ({ page, ctx }) => {
	await startImage(page, ctx, {}, 1, 'mock-error:rate-limit');
	await expect(failureOf(page, ctx)).toBeVisible({ timeout: 30_000 });
});

Then('the failure has {string} and no field for a key', async ({ page, ctx }, name: string) => {
	const failure = failureOf(page, ctx);
	await expect(failure).toContainText(m.errorRateLimited());
	await expect(failure.getByRole('button', { name, exact: true })).toBeVisible();
	await expect(failure.getByLabel(/^New .* key$/)).toHaveCount(0);
	await expect(failure.locator('input')).toHaveCount(0);
	await expect(failure.getByRole('button', { name: 'Save key and try again' })).toHaveCount(0);
});

Then(
	'the failure says {string} with a link to Settings, and nothing is drawn',
	async ({ page, ctx }, words: string) => {
		const failure = failureOf(page, ctx);
		await expect(failure).toContainText(words);
		await expect(failure.getByRole('link', { name: /Settings/ })).toHaveAttribute(
			'href',
			'/settings',
		);
		await expectNothingDrawn(page, ctx);
	},
);
