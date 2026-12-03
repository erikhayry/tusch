<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { enhance, type SubmitFunction } from '$app/forms';
	import FieldError from '#lib/components/fieldError/FieldError.svelte';
	import { describedBy } from '#lib/components/fieldError/describedBy.ts';
	import { editComicTitle } from '#lib/features/comics/client/edit-comic-title.ts';
	import {
		COMIC_TITLE_VALUE_KEY,
		getEditComicTitleValues,
	} from '#lib/features/comics/contracts/editComicTitle.ts';
	import { enhanceLocalCommand } from '#lib/forms/enhance-local-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { tick } from 'svelte';
	import type { EditTitleFormProps } from './editTitleFormTypes';

	let { comicId, title }: EditTitleFormProps = $props();

	const ERROR_ID = 'edit-title-error';

	let editing = $state(false);
	let refused = $state(false);
	const error = $derived(refused ? m.titleRequired() : undefined);

	let editButton: HTMLButtonElement | undefined = $state();
	let titleInput: HTMLInputElement | undefined = $state();

	// Focus returns to the button that opened the form, so a keyboard user stays in place.
	async function stopEditing() {
		editing = false;
		refused = false;
		await tick();
		editButton?.focus();
	}

	async function startEditing() {
		editing = true;
		await tick();
		titleInput?.focus();
	}

	// The page's load reads the store, so it has to run again to show the saved title.
	async function saved() {
		await invalidateAll();
		await stopEditing();
	}

	// Commits in the submit handler itself (no server round trip), so a reload right after
	// Save keeps the title. The one check that can refuse is done here, not by the enhancer,
	// whose error would go to the page-wide message: this one sits beside the field and
	// keeps the typed text.
	const commit = enhanceLocalCommand(getEditComicTitleValues, editComicTitle, {
		onSuccess: () => void saved(),
	});

	const handleSubmit: SubmitFunction = (input) => {
		if (!getEditComicTitleValues(input.formData).success) {
			refused = true;
			input.cancel();
			return;
		}

		refused = false;
		return commit(input);
	};
</script>

{#if editing}
	<form method="POST" use:enhance={handleSubmit}>
		<input type="hidden" name="comicId" value={comicId} />
		<label>
			<span>{m.titleLabel()}</span>
			<input
				bind:this={titleInput}
				type="text"
				name={COMIC_TITLE_VALUE_KEY}
				value={title}
				aria-describedby={describedBy([], ERROR_ID, error) || undefined}
			/>
		</label>
		<FieldError id={ERROR_ID} message={error} />
		<button type="submit">{m.saveTitle()}</button>
		<button type="button" onclick={stopEditing}>{m.cancel()}</button>
	</form>
{:else}
	<button type="button" bind:this={editButton} onclick={startEditing}>{m.editTitle()}</button>
{/if}

<style>
	form {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--space-2);
	}
</style>
