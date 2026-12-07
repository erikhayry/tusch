<script lang="ts" module>
	export const loginFormTestId = 'loginform-test-id';
</script>

<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';

	import { localizedHref } from '#lib/components/header/header-navigation.ts';
	import { m } from '#lib/paraglide/messages.js';

	import {
		BYOK_ACTION,
		type ValidateApiKeyResult,
	} from '#lib/features/settings/contracts/validateApiKey.ts';
	import { enhanceAction } from '#lib/forms/enhance-action.ts';
	import type { FieldMessages } from '#lib/forms/form-failure.ts';
	import FieldError from '#lib/components/fieldError/FieldError.svelte';
	import { describedBy } from '#lib/components/fieldError/describedBy.ts';
	import { tick } from 'svelte';

	import { type LoginFormProps } from './loginFormTypes';

	let { hasKey, onSaved }: LoginFormProps = $props();
	const uid = $props.id();

	let success = $state<boolean | null>(null);
	let statusElement = $state<HTMLElement>();
	let fieldErrors = $state<FieldMessages>({});

	// Failures (invalid input, rate limits, provider errors) surface in the global
	// error region via the shared enhancer.
	const handleSubmit = enhanceAction<ValidateApiKeyResult>(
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
		},
		{
			onFieldErrors: (messages) => {
				fieldErrors = messages;
			},
		},
	);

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
		<FieldError id="key-error" message={fieldErrors.key} />

		<Button type="submit" class="mt-3">{m.add()}</Button>
	</form>
{/if}
