<script lang="ts">
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { isColourCode, normaliseColourCode } from '#lib/features/comics/contracts/setBoxLooks.ts';
	import { describedBy } from '#lib/forms/described-by.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { OwnColourFieldProps } from './ownColourFieldTypes';

	let {
		id,
		name,
		label,
		checked = $bindable(false),
		code = $bindable(''),
		error,
	}: OwnColourFieldProps = $props();

	const HINT_ID = $derived(`${id}-hint`);
	const ERROR_ID = $derived(`${id}-error`);

	// The picker always has a value; an empty or invalid code shows black until one is picked.
	function pickerValue(typed: string): string {
		const normalised = normaliseColourCode(typed) ?? '';
		return isColourCode(normalised) ? normalised.toLowerCase() : '#000000';
	}
</script>

<Field.Field orientation="horizontal">
	<Checkbox id="{id}-own" bind:checked />
	<Field.Label for="{id}-own">{label}</Field.Label>
</Field.Field>

{#if checked}
	<Field.Field data-invalid={error ? true : undefined}>
		<Field.Label for="{id}-code">{m.colourCode()}</Field.Label>
		<div class="flex items-center gap-2">
			<!-- Named by its box, not "Colour code": the picker is a textbox to assistive tech too. -->
			<input
				type="color"
				class="h-9 w-12 shrink-0 cursor-pointer rounded-md border border-input bg-transparent p-1"
				aria-label={label}
				value={pickerValue(code)}
				oninput={(event) => {
					code = event.currentTarget.value.toUpperCase();
				}}
			/>
			<Input
				id="{id}-code"
				{name}
				bind:value={code}
				class="font-mono"
				autocomplete="off"
				aria-invalid={error ? true : undefined}
				aria-describedby={describedBy([HINT_ID], ERROR_ID, error) || undefined}
			/>
		</div>
		<Field.Description id={HINT_ID}>{m.ownColourHint()}</Field.Description>
		<Field.Error id={ERROR_ID} errors={[{ message: error }]} />
	</Field.Field>
{/if}
