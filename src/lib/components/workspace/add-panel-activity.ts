// What the AI activity card says while a new panel is written, or why it wasn't: the
// storyboard's add buttons and page mode's "Add panel here" show the same card (REQ-445).
import type { GenerationFailureReason } from '#lib/features/comics/client/generation-failure.ts';
import type { AiProvider } from '#lib/features/settings/contracts/provider.ts';
import { m } from '#lib/paraglide/messages.js';
import type { Activity } from '../activity-card/activity-card';
import { failureWords } from '../activity-card/failures';

export const addPanelActivity = (
	failure: { readonly reason: GenerationFailureReason; readonly details: string | null } | null,
	provider: AiProvider,
): Activity => {
	if (failure === null) {
		return {
			_tag: 'Running',
			description: m.addingPanel(),
			announcement: m.addingPanelAnnouncement(),
			note: m.stayInComic(),
			notify: false,
		};
	}
	return {
		_tag: 'Failed',
		title: m.generationFailedPanelTitle(),
		...failureWords(failure.reason, provider),
		details: failure.details,
	};
};
