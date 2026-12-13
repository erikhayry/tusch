<script lang="ts">
	import ConfirmRemoval from '../confirmRemoval/ConfirmRemoval.svelte';
	import { enhance } from '$app/forms';
	import { workflowDeps } from '#lib/client/workflow-deps.ts';
	import { expectWorkflow } from '#lib/features/comics/client/workflows/asset-workflow.ts';
	import { removeCharacterMark } from '#lib/features/panels/client/workflows/remove-character-mark.ts';
	import {
		getRemoveCharacterMarkValues,
		REMOVE_CHARACTER_MARK_ACTION,
	} from '#lib/features/panels/contracts/removeCharacterMark.ts';
	import { enhanceClientCommand } from '#lib/forms/enhance-client-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { RemoveCharacterMarkFormProps } from './removeCharacterMarkFormTypes';

	let { label, comicId, panelId, characterId, onSuccess }: RemoveCharacterMarkFormProps = $props();

	const formId = $props.id();
	let open = $state(false);

	const handleSubmit = enhanceClientCommand(
		m.loadingDelete(),
		getRemoveCharacterMarkValues,
		async (values) => expectWorkflow(await removeCharacterMark(workflowDeps, values)),
		async ({ update }) => {
			await update();
			onSuccess?.();
		},
	);
</script>

<form
	id={formId}
	method="POST"
	action={`?/${REMOVE_CHARACTER_MARK_ACTION}`}
	use:enhance={handleSubmit}
	onsubmit={() => (open = false)}
>
	<input type="hidden" name="comicId" value={comicId} />
	<input type="hidden" name="panelId" value={panelId} />
	<input type="hidden" name="characterId" value={characterId} />
	<ConfirmRemoval {label} {formId} danger bind:open />
</form>
