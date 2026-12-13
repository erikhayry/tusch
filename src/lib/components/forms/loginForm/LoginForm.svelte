<script lang="ts" module>
	export const loginFormTestId = 'loginform-test-id';
</script>

<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import ModelsDialog from '#lib/components/forms/modelsDialog/ModelsDialog.svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';

	import { localizedHref } from '#lib/components/header/header-navigation.ts';
	import { m } from '#lib/paraglide/messages.js';

	import { loadModelLists } from '#lib/features/settings/client/model-lists.ts';
	import { BYOK_ACTION, type ByokResult } from '#lib/features/settings/contracts/validateApiKey.ts';
	import { enhanceAction } from '#lib/forms/enhance-action.ts';
	import type { FieldMessages } from '#lib/forms/form-failure.ts';
	import { describedBy } from '#lib/forms/described-by.ts';
	import { tick } from 'svelte';

	import { type LoginFormProps } from './loginFormTypes';

	let { hasKey, onSaved }: LoginFormProps = $props();
	const uid = $props.id();

	let success = $state<boolean | null>(null);
	let statusElement = $state<HTMLElement>();
	let fieldErrors = $state<FieldMessages>({});
	let modelLists = $state<Awaited<ReturnType<typeof loadModelLists>>>(null);
	let modelsOpen = $state(false);

	// Failures (invalid input, rate limits, provider errors) surface in the global
	// error region via the shared enhancer.
	const handleSubmit = enhanceAction<ByokResult>(
		m.loadingValidateKey(),
		async ({ data }) => {
			success = data.success;
			if (!data.success) {
				return;
			}

			await onSaved?.();
			// The submit button is removed on success, so focus would fall back to the
			// body. Move it to the status line, which the screen reader announces too.
			await tick();
			statusElement?.focus();

			// Models are offered once: after a save that leaves none chosen. Put-off or a
			// later key save with models chosen doesn't open it again (REQ-480).
			if (!data.modelsSaved) {
				modelLists = await loadModelLists(fetch);
				modelsOpen = modelLists !== null;
			}
		},
		{
			onFieldErrors: (messages) => {
				fieldErrors = messages;
			},
		},
	);

	// The dialog closes onto the status line, as the key form's button is gone.
	function focusStatus(event: Event) {
		event.preventDefault();
		statusElement?.focus();
	}

	// One status element, always rendered: a live region only announces text that
	// changes while it is in the DOM.
	const statusMessage = $derived(
		success === true ? m.keyAdded() : success === false ? m.invalidKey() : '',
	);
</script>

<!-- Shown after a save on Settings too: the page data reloads and reports the stored key. -->
{#if hasKey}
	<p>{m.keyStatus()}</p>
{/if}

<p role="status" tabindex="-1" bind:this={statusElement}>{statusMessage}</p>

{#if modelLists}
	<ModelsDialog
		bind:open={modelsOpen}
		models={modelLists}
		{onSaved}
		onCloseAutoFocus={focusStatus}
	/>
{/if}

{#if success}
	<Button href={resolve(localizedHref('/comic/create'))}>{m.createNewComic()}</Button>
{:else}
	<form
		data-testId={loginFormTestId}
		method="POST"
		action={`?/${BYOK_ACTION}`}
		use:enhance={handleSubmit}
	>
		<Field.Field>
			<Field.Label for="{uid}-key">{m.byok()}</Field.Label>
			<Input
				id="{uid}-key"
				type="text"
				name="key"
				autocomplete="off"
				placeholder={m.keyPlaceholder()}
				aria-invalid={fieldErrors.key ? 'true' : undefined}
				aria-describedby={describedBy(['key-hint'], 'key-error', fieldErrors.key)}
			/>
			<Field.Description id="key-hint">{m.keyHint()}</Field.Description>
		</Field.Field>
		<Field.Error id="key-error" errors={[{ message: fieldErrors.key }]} />

		<Button type="submit" class="mt-3">{m.add()}</Button>
	</form>
{/if}
