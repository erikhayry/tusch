// The comic on the canvas, beside the side panels from 48em (#796).
import type { Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';

export const canvas = (page: Page) =>
	page.getByRole('group', { name: m.canvasLabel(), exact: true });

/** Panel `number` on the canvas, a link that selects it. */
export const canvasPanel = (page: Page, number: number) =>
	canvas(page).getByRole('link', { name: m.panelNumber({ number }), exact: true });

/** The cover on the canvas. */
export const canvasCover = (page: Page) =>
	canvas(page).getByRole('link', { name: m.cover(), exact: true });

/** Page `number` on the canvas, a frame labelled with its name and layout. */
export const canvasPage = (page: Page, number: number) =>
	canvas(page).getByRole('group', {
		name: new RegExp(`^${m.pageLabel({ number, layout: '' }).replace(/\s*$/, '')}`),
	});
