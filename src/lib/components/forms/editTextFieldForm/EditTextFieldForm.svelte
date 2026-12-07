<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { enhance } from '$app/forms';
	import { applyItemEdit } from '#lib/features/comics/client/item-commands.ts';
	import { EDIT_TEXT_ACTION, getEditValues } from '#lib/features/panels/contracts/editText.ts';
	import { enhanceClientCommand } from '#lib/forms/enhance-client-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { type EditTextFieldFormProps } from './editTextFieldFormTypes';

	//TODO a11y
	let editable = $state(false);

	const handleSubmit = enhanceClientCommand(
		m.loadingEdit(),
		getEditValues,
		applyItemEdit,
		async ({ update }) => {
			editable = false;
			await update();
		},
	);

	const toggleEditing = () => {
		editable = !editable;
	};

	let { values, label, saveActionLabel, editActionLabel, visibleText }: EditTextFieldFormProps =
		$props();
	const uid = $props.id();
</script>

{#if editable}
	<form method="POST" action={`?/${EDIT_TEXT_ACTION}`} use:enhance={handleSubmit}>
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

		<Button type="submit">{saveActionLabel}</Button>
		<Button type="button" variant="ghost" onclick={toggleEditing}>{m.cancel()}</Button>
	</form>
{:else}
	<p>{visibleText}</p>
	<Button type="button" variant="outline" onclick={toggleEditing}>
		{editActionLabel}
	</Button>
{/if}
