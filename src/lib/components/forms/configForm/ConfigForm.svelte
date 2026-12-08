<script lang="ts" module>
	export const configFormTestId = 'configform-test-id';
</script>

<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as NativeSelect from '#lib/components/ui/native-select/index.js';
	import { enhance } from '$app/forms';

	import Heading from '#lib/components/relativeHeading/Heading.svelte';
	import Section from '#lib/components/relativeHeading/Section.svelte';
	import {
		CONFIG_ACTION,
		type SaveModelSettingsResult,
	} from '#lib/features/settings/contracts/saveModelSettings.ts';
	import { enhanceAction } from '#lib/forms/enhance-action.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { IMAGE_MODEL_KEY, TEXT_MODEL_KEY } from '#lib/types/index.ts';

	import { type ConfigFormProps } from './configFormTypes';

	// The server writes both model cookies; the UI only changes once the reloaded
	// page data reflects the committed settings.
	const handleSubmit = enhanceAction<SaveModelSettingsResult>(
		m.loadingSaveSettings(),
		({ update }) => update(),
	);

	let { models, config, hasKey }: ConfigFormProps = $props();

	const currentModels = $derived(Object.entries(config));
</script>

<Section data-testId={configFormTestId}>
	<Heading>{m.config()}</Heading>

	<!-- Without a key the models can't be chosen and may not be available with the key added
		later, so the current choice isn't shown (#469). Nor is an empty list before any save. -->
	{#if hasKey && currentModels.length > 0}
		<Heading id="currentConfig">{m.currentConfig()}</Heading>
		<ul aria-labelledby="currentConfig">
			{#each currentModels as configEntry (configEntry[0])}
				<li aria-label={configEntry[0]}>{configEntry[1]}</li>
			{/each}
		</ul>
	{/if}

	<!-- Without a key there are no models to choose from, so the controls are disabled and the
		hint is their only description (REQ-300-1). Disabled controls are skipped by Tab. -->
	{#if !hasKey}
		<p id="models-hint">{m.noKeyModelsHint()}</p>
	{/if}

	<form method="POST" action={`?/${CONFIG_ACTION}`} use:enhance={handleSubmit}>
		<Field.Group>
			<Field.Field>
				<Field.Label for="select-text-model">{m.selectTextModel()}</Field.Label>
				<NativeSelect.Root
					class="w-full"
					id="select-text-model"
					name={TEXT_MODEL_KEY}
					disabled={!hasKey}
					aria-describedby={hasKey ? 'text-model-help' : 'models-hint'}
				>
					{#each models[TEXT_MODEL_KEY] as model, index (index)}
						<NativeSelect.Option value={model} selected={model === config[TEXT_MODEL_KEY]}>
							{model}
						</NativeSelect.Option>
					{/each}
				</NativeSelect.Root>
				<Field.Description id="text-model-help">{m.textModelHelp()}</Field.Description>
			</Field.Field>

			<Field.Field>
				<Field.Label for="select-image-model">{m.selectImageModel()}</Field.Label>
				<NativeSelect.Root
					class="w-full"
					id="select-image-model"
					name={IMAGE_MODEL_KEY}
					disabled={!hasKey}
					aria-describedby={hasKey ? 'image-model-help' : 'models-hint'}
				>
					{#each models[IMAGE_MODEL_KEY] as model, index (index)}
						<NativeSelect.Option value={model} selected={model === config[IMAGE_MODEL_KEY]}>
							{model}
						</NativeSelect.Option>
					{/each}
				</NativeSelect.Root>
				<Field.Description id="image-model-help">{m.imageModelHelp()}</Field.Description>
			</Field.Field>
		</Field.Group>

		<Button type="submit" class="mt-4" disabled={!hasKey}>{m.saveConfig()}</Button>
	</form>
</Section>
