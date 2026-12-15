<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as NativeSelect from '#lib/components/ui/native-select/index.js';
	import { movePanel } from '#lib/features/comics/client/move-panel.ts';
	import {
		DESTINATION_VALUE_KEY,
		getMovePanelValues,
	} from '#lib/features/comics/contracts/movePanel.ts';
	import { enhanceLocalCommand } from '#lib/forms/enhance-local-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { MovePanelFormProps } from './movePanelFormTypes';

	let { comicId, panelId, number, destinations }: MovePanelFormProps = $props();
	const uid = $props.id();
	// The first option is a blank placeholder: a panel moves only once a place is chosen.
	let destination = $state('');

	const handleSubmit = enhanceLocalCommand(getMovePanelValues, movePanel, {
		onSuccess: () => void invalidateAll(),
	});
</script>

<form method="POST" class="flex w-full flex-col items-start gap-2" use:enhance={handleSubmit}>
	<input type="hidden" name="comicId" value={comicId} />
	<input type="hidden" name="panelId" value={panelId} />
	<Field.Field>
		<Field.Label for="{uid}-to">{m.movePanelTo({ number })}</Field.Label>
		<NativeSelect.Root
			id="{uid}-to"
			name={DESTINATION_VALUE_KEY}
			size="sm"
			class="max-w-full"
			bind:value={destination}
		>
			<NativeSelect.Option value="" disabled></NativeSelect.Option>
			{#each destinations as option (option.value)}
				<NativeSelect.Option value={option.value}>{option.label}</NativeSelect.Option>
			{/each}
		</NativeSelect.Root>
	</Field.Field>
	<Button type="submit" size="sm" variant="outline" disabled={destination === ''}>
		{m.movePanel({ number })}
	</Button>
</form>
