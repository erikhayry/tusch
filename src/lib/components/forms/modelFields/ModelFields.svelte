<script lang="ts">
	import * as Field from '#lib/components/ui/field/index.js';
	import * as NativeSelect from '#lib/components/ui/native-select/index.js';
	import { m } from '#lib/paraglide/messages.js';
	import { IMAGE_MODEL_KEY, TEXT_MODEL_KEY } from '#lib/types/index.ts';

	import { type ModelFieldsProps } from './modelFieldsTypes';

	// The card on Settings and the dialog after a key save both render these, so the ids come
	// from one instance each: two instances on a page must not share them.
	const uid = $props.id();

	let { models, config, hasKey, noKeyHintId }: ModelFieldsProps = $props();
</script>

<Field.Group>
	<Field.Field>
		<Field.Label for="{uid}-text-model">{m.selectTextModel()}</Field.Label>
		<NativeSelect.Root
			class="w-full"
			id="{uid}-text-model"
			name={TEXT_MODEL_KEY}
			disabled={!hasKey}
			aria-describedby={hasKey ? `${uid}-text-model-help` : noKeyHintId}
		>
			{#each models[TEXT_MODEL_KEY] as model, index (index)}
				<NativeSelect.Option value={model} selected={model === config[TEXT_MODEL_KEY]}>
					{model}
				</NativeSelect.Option>
			{/each}
		</NativeSelect.Root>
		<Field.Description id="{uid}-text-model-help">{m.textModelHelp()}</Field.Description>
	</Field.Field>

	<Field.Field>
		<Field.Label for="{uid}-image-model">{m.selectImageModel()}</Field.Label>
		<NativeSelect.Root
			class="w-full"
			id="{uid}-image-model"
			name={IMAGE_MODEL_KEY}
			disabled={!hasKey}
			aria-describedby={hasKey ? `${uid}-image-model-help` : noKeyHintId}
		>
			{#each models[IMAGE_MODEL_KEY] as model, index (index)}
				<NativeSelect.Option value={model} selected={model === config[IMAGE_MODEL_KEY]}>
					{model}
				</NativeSelect.Option>
			{/each}
		</NativeSelect.Root>
		<Field.Description id="{uid}-image-model-help">{m.imageModelHelp()}</Field.Description>
	</Field.Field>
</Field.Group>
