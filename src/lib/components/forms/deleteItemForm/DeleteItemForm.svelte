<script lang="ts">
	import ConfirmRemoval from '../confirmRemoval/ConfirmRemoval.svelte';
	import { enhance } from '$app/forms';
	import { workflowDeps } from '#lib/client/workflow-deps.ts';
	import { deleteItemWithAssets } from '#lib/features/comics/client/workflows/delete-item.ts';
	import {
		DELETE_ITEM_ACTION,
		getDeleteValues,
	} from '#lib/features/comics/contracts/deleteItem.ts';
	import { enhanceClientCommand } from '#lib/forms/enhance-client-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { DeleteItemFormProps } from './deleteItemFormTypes';

	let {
		label,
		values,
		onSuccess,
		iconOnly = false,
		danger = false,
	}: DeleteItemFormProps = $props();

	const formId = $props.id();
	let open = $state(false);

	const handleSubmit = enhanceClientCommand(
		m.loadingDelete(),
		getDeleteValues,
		async (values) => {
			const cleanup = await deleteItemWithAssets(workflowDeps, values);
			if (!cleanup.ok) {
				console.warn('Could not remove obsolete assets', cleanup.failed);
			}
		},
		async ({ update }) => {
			await update();
			onSuccess?.();
		},
	);
</script>

<form
	id={formId}
	method="POST"
	action={`?/${DELETE_ITEM_ACTION}`}
	use:enhance={handleSubmit}
	onsubmit={() => (open = false)}
>
	{#each Object.entries(values) as entry (entry[0])}
		<input type="hidden" name={entry[0]} value={entry[1]} />
	{/each}

	<ConfirmRemoval {label} {formId} {iconOnly} {danger} bind:open />
</form>
