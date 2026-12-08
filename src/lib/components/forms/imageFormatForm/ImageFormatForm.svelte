<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as RadioGroup from '#lib/components/ui/radio-group/index.js';
	import { enhance } from '$app/forms';
	import { setImageFormat } from '#lib/features/comics/client/set-image-format.ts';
	import {
		SET_IMAGE_FORMAT_ACTION,
		getSetImageFormatValues,
	} from '#lib/features/comics/contracts/setImageFormat.ts';
	import { enhanceClientCommand } from '#lib/forms/enhance-client-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { ImageFormatEnum } from '#lib/types/index.ts';
	import { IMAGE_FORMAT_VALUE_KEY } from '#lib/utils/db/dbTypes.ts';
	import { IMAGE_FORMAT_LABELS } from './imageFormatLabels';
	import type { ImageFormatFormProps } from './imageFormatFormTypes';

	let { comicId, imageFormat }: ImageFormatFormProps = $props();
	const uid = $props.id();
	// Starts on the saved format; the page reloads the comic after a save.
	// svelte-ignore state_referenced_locally
	let value = $state<string>(imageFormat);

	// No `update()`: the group already shows the saved choice, and a reset would
	// go back to the option that was checked when the page loaded.
	const handleSubmit = enhanceClientCommand(
		m.saveImageFormat(),
		getSetImageFormatValues,
		setImageFormat,
	);
</script>

<form
	class="flex flex-col gap-3"
	method="POST"
	action={`?/${SET_IMAGE_FORMAT_ACTION}`}
	use:enhance={handleSubmit}
>
	<input type="hidden" name="comicId" value={comicId} />
	<Field.Set>
		<Field.Legend variant="label" id="{uid}-legend">{m.imageFormat()}</Field.Legend>
		<!-- One value to post, so a Radio Group (not a Toggle Group); its hidden input carries it. -->
		<RadioGroup.Root
			name={IMAGE_FORMAT_VALUE_KEY}
			bind:value
			aria-labelledby="{uid}-legend"
			aria-describedby="{uid}-hint"
		>
			{#each ImageFormatEnum.options as format (format)}
				<Field.Field orientation="horizontal">
					<RadioGroup.Item value={format} id="{uid}-{format}" />
					<Field.Label for="{uid}-{format}" class="font-normal">
						{IMAGE_FORMAT_LABELS[format]()}
					</Field.Label>
				</Field.Field>
			{/each}
		</RadioGroup.Root>
		<Field.Description id="{uid}-hint">{m.imageFormatHint()}</Field.Description>
	</Field.Set>
	<Button type="submit" class="self-start">{m.saveImageFormat()}</Button>
</form>
