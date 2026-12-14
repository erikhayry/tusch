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
	import { focusAfterRemoval, removalButtons } from '#lib/forms/focus-after-update.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { DeleteItemFormProps } from './deleteItemFormTypes';

	let {
		label,
		values,
		onSuccess,
		listId,
		iconOnly = false,
		danger = false,
	}: DeleteItemFormProps = $props();

	const formId = $props.id();
	let open = $state(false);
	/** This item's place in its list, taken on submit: the list changes before focus moves. */
	let removedIndex = -1;

	function submitted(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
		open = false;
		if (listId) {
			const own = event.currentTarget.querySelector<HTMLElement>('[data-removal-list]');
			removedIndex = own ? removalButtons(listId).indexOf(own) : -1;
		}
	}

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
			if (listId) {
				await focusAfterRemoval(listId, removedIndex);
			}
			onSuccess?.();
		},
	);
</script>

<form
	id={formId}
	method="POST"
	action={`?/${DELETE_ITEM_ACTION}`}
	use:enhance={handleSubmit}
	onsubmit={submitted}
>
	{#each Object.entries(values) as entry (entry[0])}
		<input type="hidden" name={entry[0]} value={entry[1]} />
	{/each}

	<ConfirmRemoval {label} {formId} {iconOnly} {danger} {listId} bind:open />
</form>
