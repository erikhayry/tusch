<script lang="ts">
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { buttonVariants } from '#lib/components/ui/button/index.js';
	import * as Tooltip from '#lib/components/ui/tooltip/index.js';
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

<!-- The confirm button lives in the dialog, which renders outside the form; it submits the form
     by id. The dialog closes as the form submits, so the button is still connected when it does. -->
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

	<AlertDialog.Root bind:open>
		{#if iconOnly}
			<!-- The tooltip shows the name a sighted pointer user can't read off the icon. -->
			<Tooltip.Root>
				<Tooltip.Trigger>
					{#snippet child({ props })}
						<AlertDialog.Trigger
							{...props}
							class={buttonVariants({ variant: 'destructive', size: 'icon' })}
							aria-label={label}
						>
							<TrashIcon aria-hidden="true" />
						</AlertDialog.Trigger>
					{/snippet}
				</Tooltip.Trigger>
				<Tooltip.Content>{label}</Tooltip.Content>
			</Tooltip.Root>
		{:else}
			<AlertDialog.Trigger class={buttonVariants({ variant: danger ? 'destructive' : 'outline' })}>
				{label}
			</AlertDialog.Trigger>
		{/if}
		<AlertDialog.Content>
			<AlertDialog.Header>
				<AlertDialog.Title>{label}</AlertDialog.Title>
				<AlertDialog.Description>{m.confirmDeletionDescription()}</AlertDialog.Description>
			</AlertDialog.Header>
			<AlertDialog.Footer>
				<AlertDialog.Cancel>{m.cancel()}</AlertDialog.Cancel>
				<AlertDialog.Action type="submit" form={formId} variant="destructive">
					{m.confirmDeletion()}
				</AlertDialog.Action>
			</AlertDialog.Footer>
		</AlertDialog.Content>
	</AlertDialog.Root>
</form>
