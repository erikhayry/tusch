<script lang="ts">
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { buttonVariants } from '#lib/components/ui/button/index.js';
	import * as Tooltip from '#lib/components/ui/tooltip/index.js';
	import TrashIcon from '@lucide/svelte/icons/trash';
	import { m } from '#lib/paraglide/messages.js';
	import type { ConfirmRemovalProps } from './confirmRemovalTypes';

	/**
	 * A removal button that asks first. Placed inside the form it confirms: the dialog renders
	 * outside that form, so its confirm button submits the form by id (`formId`). The owner
	 * closes it (`open = false`) as the form submits, so the button is still connected then.
	 */
	let {
		label,
		formId,
		iconOnly = false,
		danger = false,
		open = $bindable(false),
		listId,
	}: ConfirmRemovalProps = $props();
</script>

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
						data-removal-list={listId}
					>
						<TrashIcon aria-hidden="true" />
					</AlertDialog.Trigger>
				{/snippet}
			</Tooltip.Trigger>
			<!-- Narrower than a 320 px screen, so a long name wraps, and fixed, so it never widens the page
			     when its button moves past the edge (REQ-040). -->
			<Tooltip.Content class="max-w-[calc(100vw-2rem)]" collisionPadding={8} strategy="fixed">
				{label}
			</Tooltip.Content>
		</Tooltip.Root>
	{:else}
		<AlertDialog.Trigger
			class={buttonVariants({ variant: danger ? 'destructive' : 'outline' })}
			data-removal-list={listId}
		>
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
