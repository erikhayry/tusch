<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as NativeSelect from '#lib/components/ui/native-select/index.js';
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

	// No `update()`: the select already shows the saved choice, and a reset would
	// go back to the option that was selected when the page loaded.
	const handleSubmit = enhanceClientCommand(
		m.saveImageFormat(),
		getSetImageFormatValues,
		setImageFormat,
	);
</script>

<form method="POST" action={`?/${SET_IMAGE_FORMAT_ACTION}`} use:enhance={handleSubmit}>
	<input type="hidden" name="comicId" value={comicId} />
	<Field.Field>
		<Field.Label for="{uid}-format">{m.imageFormat()}</Field.Label>
		<NativeSelect.Root
			id="{uid}-format"
			class="w-full"
			name={IMAGE_FORMAT_VALUE_KEY}
			aria-describedby="image-format-hint"
		>
			{#each ImageFormatEnum.options as format (format)}
				<NativeSelect.Option value={format} selected={format === imageFormat}>
					{IMAGE_FORMAT_LABELS[format]()}
				</NativeSelect.Option>
			{/each}
		</NativeSelect.Root>
		<Field.Description id="image-format-hint">{m.imageFormatHint()}</Field.Description>
	</Field.Field>
	<Button type="submit" class="mt-3">{m.saveImageFormat()}</Button>
</form>
