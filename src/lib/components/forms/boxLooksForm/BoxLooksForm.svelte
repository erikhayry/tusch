<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as NativeSelect from '#lib/components/ui/native-select/index.js';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { untrack } from 'svelte';
	import { styleName } from '#lib/features/comics/client/comic-selectors.ts';
	import { setBoxLooks } from '#lib/features/comics/client/set-box-looks.ts';
	import {
		CAPTION_COLOUR_VALUE_KEY,
		CAPTION_LOOK_VALUE_KEY,
		SET_BOX_LOOKS_ACTION,
		SPEECH_COLOUR_VALUE_KEY,
		SPEECH_LOOK_VALUE_KEY,
		getSetBoxLooksValues,
		isColourCode,
	} from '#lib/features/comics/contracts/setBoxLooks.ts';
	import { enhanceClientCommand } from '#lib/forms/enhance-client-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { PresetStyleEnum } from '#lib/types/index.ts';
	import OwnColourField from './OwnColourField.svelte';
	import type { BoxLooksFormProps } from './boxLooksFormTypes';

	let { comicId, boxLooks }: BoxLooksFormProps = $props();
	const uid = $props.id();

	// Each own colour starts as the saved one. Their code fields keep what the user typed, so
	// a refused save doesn't clear it.
	let captionOwn = $state(untrack(() => boxLooks.captionColour !== undefined));
	let captionCode = $state(untrack(() => boxLooks.captionColour ?? ''));
	let speechOwn = $state(untrack(() => boxLooks.speechColour !== undefined));
	let speechCode = $state(untrack(() => boxLooks.speechColour ?? ''));

	// A code that isn't a colour is refused here, not by the enhancer, whose message would go to
	// the page-wide error: this one sits beside its own field (REQ-540-6).
	let captionRefused = $state(false);
	let speechRefused = $state(false);
	const captionError = $derived(
		captionRefused && captionOwn && !isColourCode(captionCode) ? m.invalidColourCode() : undefined,
	);
	const speechError = $derived(
		speechRefused && speechOwn && !isColourCode(speechCode) ? m.invalidColourCode() : undefined,
	);

	// No `update()`: the selects keep what the user picked, and the saved looks are shown by the
	// page once the store has them.
	const save = enhanceClientCommand(m.saveBoxLooks(), getSetBoxLooksValues, setBoxLooks);

	const handleSubmit: SubmitFunction = (input) => {
		captionRefused = captionOwn && !isColourCode(captionCode);
		speechRefused = speechOwn && !isColourCode(speechCode);
		if (captionRefused || speechRefused) {
			input.cancel();
			return;
		}
		return save(input);
	};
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
		<OwnColourField
			id="{uid}-caption"
			name={CAPTION_COLOUR_VALUE_KEY}
			label={m.ownCaptionColour()}
			bind:checked={captionOwn}
			bind:code={captionCode}
			error={captionError}
		/>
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
		<OwnColourField
			id="{uid}-speech"
			name={SPEECH_COLOUR_VALUE_KEY}
			label={m.ownBubbleColour()}
			bind:checked={speechOwn}
			bind:code={speechCode}
			error={speechError}
		/>
	</Field.Set>
	<Button type="submit" class="self-start">{m.saveBoxLooks()}</Button>
</form>
