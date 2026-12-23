// The comic on the canvas, beside the side panels from 48em (#796).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { gotoHydrated } from '../gotoHydrated';
import { activate } from '../keyboard';

export const canvas = (page: Page) =>
	page.getByRole('group', { name: m.canvasLabel(), exact: true });

/** Panel `number` on the canvas, a link that selects it. */
export const canvasPanel = (page: Page, number: number) =>
	canvas(page).getByRole('link', { name: m.panelNumber({ number }), exact: true });

/** Panel `number`'s picture on the canvas, not the inked copy that lies over a new one (#824). */
export const canvasPicture = (page: Page, number: number) =>
	canvasPanel(page, number).locator('> img');

/** The cover on the canvas. */
export const canvasCover = (page: Page) =>
	canvas(page).getByRole('link', { name: m.cover(), exact: true });

/** Page `number` on the canvas, a frame labelled with its name and layout. */
export const canvasPage = (page: Page, number: number) =>
	canvas(page).getByRole('group', {
		name: new RegExp(`^${m.pageLabel({ number, layout: '' }).replace(/\s*$/, '')}`),
	});

export const WIDE = { width: 1280, height: 800 };

/** Opens `url` on a 1280 px wide screen, where the comic is drawn on the canvas. */
export async function openWide(page: Page, url: string) {
	await page.setViewportSize(WIDE);
	await gotoHydrated(page, url);
	await expect(canvas(page)).toBeVisible();
}

/** Selects a panel on the canvas by keyboard, and waits for its address. */
export async function selectOnCanvas(page: Page, number: number) {
	await activate(page, canvasPanel(page, number));
	await expect(page).toHaveURL(/\/panel\//);
	await expect(canvasPanel(page, number)).toHaveAttribute('aria-current', 'true');
}
