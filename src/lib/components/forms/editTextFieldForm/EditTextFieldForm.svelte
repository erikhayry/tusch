<script lang="ts">
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import * as Popover from '#lib/components/ui/popover/index.js';
	import { enhance } from '$app/forms';
	import { applyItemEdit } from '#lib/features/comics/client/item-commands.ts';
	import { EDIT_TEXT_ACTION, getEditValues } from '#lib/features/panels/contracts/editText.ts';
	import { enhanceClientCommand } from '#lib/forms/enhance-client-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { type EditTextFieldFormProps } from './editTextFieldFormTypes';

	let { values, label, saveActionLabel, editActionLabel, visibleText }: EditTextFieldFormProps =
		$props();
	const uid = $props.id();

	// The Popover moves focus into the form when it opens and back to its trigger when it closes.
	let open = $state(false);

	const handleSubmit = enhanceClientCommand(
		m.loadingEdit(),
		getEditValues,
		applyItemEdit,
		async ({ update }) => {
			open = false;
			await update();
		},
	);
</script>

<p class="m-0">{visibleText}</p>
<Popover.Root bind:open>
	<Popover.Trigger class={buttonVariants({ variant: 'ghost', size: 'sm' })}>
		{editActionLabel}
	</Popover.Trigger>
	<!-- Fixed: a floating layer never widens the page at 320 px (REQ-040). -->
	<Popover.Content strategy="fixed" collisionPadding={8}>
		<form
			method="POST"
			action={`?/${EDIT_TEXT_ACTION}`}
			use:enhance={handleSubmit}
			class="grid gap-4"
		>
			{#each Object.entries(values) as entry (entry[0])}
				{#if entry[0] === 'value'}
					<Field.Field>
						<Field.Label for="{uid}-value">{label}</Field.Label>
						<Input id="{uid}-value" type="text" name={entry[0]} value={entry[1]} />
					</Field.Field>
				{:else}
					<input type="hidden" name={entry[0]} value={entry[1]} />
				{/if}
			{/each}
			<div class="flex flex-wrap gap-2">
				<Button type="submit">{saveActionLabel}</Button>
				<Popover.Close class={buttonVariants({ variant: 'ghost' })}>{m.cancel()}</Popover.Close>
			</div>
		</form>
	</Popover.Content>
</Popover.Root>
