// For the panel image's tests: its stage, with the bundled example comic and no AI.
import { Effect } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Story } from 'effect/ui/testing';
import type { Comic } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../../preferences/preferences';
import { PanelImageMessage } from './model';
import { PanelImageNoDeps } from '../panel-image';

export const english = { locale: 'en', theme: 'system', provider: 'openai', ai: true } as const;
export const [comic] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
export const [first, second] = comic?.panels ?? [];

/** How a drawing of panel 1 ended: `still` says focus was where the drawing left it (#804). */
export const settled = (still: boolean) =>
	PanelImageMessage.SettledDrawing({ panelId: first?.id ?? '', still });

export const stage = (panelId = first?.id ?? '') =>
	Story.make(PanelImageNoDeps, { comic: comic as Comic, panelId }).pipe(
		// "Ask before drawing" off: these draw at once; panel-image-questions.test.ts has it on.
		Effect.map((s) =>
			s
				.shared(PreferencesNoDeps, english)
				.loaded('loop', { askBeforeDrawing: false, checkAfterDrawing: false }),
		),
	);
