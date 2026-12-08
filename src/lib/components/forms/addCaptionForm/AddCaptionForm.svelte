<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { enhance } from '$app/forms';
	import { addCaption } from '#lib/features/panels/client/add-caption.ts';
	import {
		ADD_CAPTION_ACTION,
		CAPTION_VALUE_KEY,
		getAddCaptionValues,
	} from '#lib/features/panels/contracts/addCaption.ts';
	import { enhanceClientCommand } from '#lib/forms/enhance-client-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { AddCaptionFormProps } from './addCaptionFormTypes';

	let { comicId, panelId }: AddCaptionFormProps = $props();
	const uid = $props.id();

	// `update()` resets the native form, clearing the input after a successful add.
	const handleSubmit = enhanceClientCommand(
		m.loadingAddCaption(),
		getAddCaptionValues,
		addCaption,
		({ update }) => update(),
	);
</script>

<form method="POST" action={`?/${ADD_CAPTION_ACTION}`} use:enhance={handleSubmit}>
	<input type="hidden" name="comicId" value={comicId} />
	<input type="hidden" name="panelId" value={panelId} />
	<Field.Field>
		<Field.Label for="{uid}-caption">{m.newCaption()}</Field.Label>
		<Input id="{uid}-caption" type="text" name={CAPTION_VALUE_KEY} required />
	</Field.Field>
	<Button type="submit" class="mt-3">{m.addCaption()}</Button>
</form>
