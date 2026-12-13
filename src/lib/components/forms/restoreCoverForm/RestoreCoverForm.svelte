<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { enhance } from '$app/forms';
	import { workflowDeps } from '#lib/client/workflow-deps.ts';
	import { expectWorkflow } from '#lib/features/comics/client/workflows/asset-workflow.ts';
	import { restoreCover } from '#lib/features/comics/client/workflows/restore-cover.ts';
	import {
		getRestoreCoverValues,
		RESTORE_COVER_ACTION,
	} from '#lib/features/comics/contracts/restoreCover.ts';
	import { enhanceClientCommand } from '#lib/forms/enhance-client-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { RestoreCoverFormProps } from './restoreCoverFormTypes';

	let { comicId, onSuccess }: RestoreCoverFormProps = $props();

	const handleSubmit = enhanceClientCommand(
		m.loadingRestoreCover(),
		getRestoreCoverValues,
		async (values) => expectWorkflow(await restoreCover(workflowDeps, values)),
		async ({ update }) => {
			await update();
			onSuccess?.();
		},
	);
</script>

<form method="POST" action={`?/${RESTORE_COVER_ACTION}`} use:enhance={handleSubmit}>
	<input type="hidden" name="comicId" value={comicId} />
	<Button type="submit" variant="outline">{m.restorePreviousCover()}</Button>
</form>
