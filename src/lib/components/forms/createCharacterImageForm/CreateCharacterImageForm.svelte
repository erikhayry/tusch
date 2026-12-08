<script lang="ts" module>
	export const createCharacterImageFormTestId = 'createcharacterimageform-test-id';
</script>

<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { enhance } from '$app/forms';
	import { workflowDeps } from '#lib/client/workflow-deps.ts';
	import { createCharacterCrop } from '#lib/features/panels/client/workflows/create-character-crop.ts';
	import {
		CREATE_CHARACTER_IMAGE_ACTION,
		getCreateCharacterImageValues,
		type CreateCharacterImageValue,
	} from '#lib/features/panels/contracts/createCharacterImage.ts';
	import { enhanceClientCommand } from '#lib/forms/enhance-client-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { encodeFormValue } from '#lib/forms/form-data.ts';

	import { type CreateCharacterImageFormProps } from './createCharacterImageFormTypes';

	let imageSrc = $state<string | null>(null);

	// Preview only: crop the stored panel image after the no-op action succeeds.
	async function showCrop(values: CreateCharacterImageValue) {
		const cropped = await createCharacterCrop(workflowDeps, values);
		if (imageSrc) {
			URL.revokeObjectURL(imageSrc);
		}
		imageSrc = URL.createObjectURL(cropped);
	}

	const handleSubmit = enhanceClientCommand(
		m.loadingCreateCharacterImage(),
		getCreateCharacterImageValues,
		showCrop,
	);

	let { label, values }: CreateCharacterImageFormProps = $props();
</script>

<form
	class="flex flex-col items-center gap-1"
	method="POST"
	action={`?/${CREATE_CHARACTER_IMAGE_ACTION}`}
	use:enhance={handleSubmit}
>
	{#each Object.entries(values) as entry (entry[0])}
		<input type="hidden" name={entry[0]} value={encodeFormValue(entry[1])} />
	{/each}
	<!-- Only once a preview exists: an image without a source shows as a broken box. -->
	{#if imageSrc}
		<img class="size-16 rounded-md object-cover" src={imageSrc} alt="" />
	{/if}

	<Button type="submit" variant="outline" size="sm">{label}</Button>
</form>
