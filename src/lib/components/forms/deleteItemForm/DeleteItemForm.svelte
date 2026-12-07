<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { enhance } from '$app/forms';
	import { workflowDeps } from '#lib/client/workflow-deps.ts';
	import { deleteItemWithAssets } from '#lib/features/comics/client/workflows/delete-item.ts';
	import {
		DELETE_ITEM_ACTION,
		getDeleteValues,
	} from '#lib/features/comics/contracts/deleteItem.ts';
	import TrashIcon from '@lucide/svelte/icons/trash';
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

<form method="POST" action={`?/${DELETE_ITEM_ACTION}`} use:enhance={handleSubmit}>
	{#each Object.entries(values) as entry (entry[0])}
		<input type="hidden" name={entry[0]} value={entry[1]} />
	{/each}

	{#if iconOnly}
		<Button type="submit" variant="destructive" size="icon" aria-label={label}>
			<TrashIcon aria-hidden="true" />
		</Button>
	{:else}
		<Button type="submit" variant={danger ? 'destructive' : 'outline'}>{label}</Button>
	{/if}
</form>
