<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as NativeSelect from '#lib/components/ui/native-select/index.js';
	import { enhance } from '$app/forms';
	import { styleName } from '#lib/features/comics/client/comic-selectors.ts';
	import { setBoxLooks } from '#lib/features/comics/client/set-box-looks.ts';
	import {
		CAPTION_LOOK_VALUE_KEY,
		SET_BOX_LOOKS_ACTION,
		SPEECH_LOOK_VALUE_KEY,
		getSetBoxLooksValues,
	} from '#lib/features/comics/contracts/setBoxLooks.ts';
	import { enhanceClientCommand } from '#lib/forms/enhance-client-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { PresetStyleEnum } from '#lib/types/index.ts';
	import type { BoxLooksFormProps } from './boxLooksFormTypes';

	let { comicId, boxLooks }: BoxLooksFormProps = $props();
	const uid = $props.id();

	// No `update()`: the selects keep what the user picked, and the saved looks are shown by the
	// page once the store has them.
	const handleSubmit = enhanceClientCommand(m.saveBoxLooks(), getSetBoxLooksValues, setBoxLooks);
</script>

<form
	class="flex flex-col gap-3"
	method="POST"
	action={`?/${SET_BOX_LOOKS_ACTION}`}
	use:enhance={handleSubmit}
>
	<input type="hidden" name="comicId" value={comicId} />
	<Field.Set>
		<Field.Legend variant="label" id="{uid}-legend">{m.boxLooks()}</Field.Legend>
		<Field.Description id="{uid}-hint">{m.boxLooksHint()}</Field.Description>
		<Field.Field>
			<Field.Label for="{uid}-caption">{m.captionLook()}</Field.Label>
			<NativeSelect.Root
				id="{uid}-caption"
				name={CAPTION_LOOK_VALUE_KEY}
				value={boxLooks.caption}
				aria-describedby="{uid}-hint"
			>
				{#each PresetStyleEnum.options as style (style)}
					<NativeSelect.Option value={style}>{styleName(style)}</NativeSelect.Option>
				{/each}
			</NativeSelect.Root>
		</Field.Field>
		<Field.Field>
			<Field.Label for="{uid}-speech">{m.speechBubbleLook()}</Field.Label>
			<NativeSelect.Root
				id="{uid}-speech"
				name={SPEECH_LOOK_VALUE_KEY}
				value={boxLooks.speech}
				aria-describedby="{uid}-hint"
			>
				{#each PresetStyleEnum.options as style (style)}
					<NativeSelect.Option value={style}>{styleName(style)}</NativeSelect.Option>
				{/each}
			</NativeSelect.Root>
		</Field.Field>
	</Field.Set>
	<Button type="submit" class="self-start">{m.saveBoxLooks()}</Button>
</form>
