<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import FieldError from '#lib/components/fieldError/FieldError.svelte';
	import { describedBy } from '#lib/components/fieldError/describedBy.ts';
	import { editComicTitle } from '#lib/features/comics/client/edit-comic-title.ts';
	import {
		COMIC_TITLE_VALUE_KEY,
		EDIT_COMIC_TITLE_ACTION,
		getEditComicTitleValues,
	} from '#lib/features/comics/contracts/editComicTitle.ts';
	import { enhanceClientCommand } from '#lib/forms/enhance-client-command.ts';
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

	const save = enhanceClientCommand(
		m.loadingEdit(),
		getEditComicTitleValues,
		editComicTitle,
		async ({ update }) => {
			// update() reloads the page data, so the heading shows the saved title.
			await update();
			await stopEditing();
		},
	);

	// An empty title is refused here, not by the enhancer: its error goes to the page-wide
	// message, and this one has to sit beside the field and keep the typed text.
	const handleSubmit: SubmitFunction = (input) => {
		if (!getEditComicTitleValues(input.formData).success) {
			refused = true;
			input.cancel();
			return;
		}

		refused = false;
		return save(input);
	};
</script>

{#if editing}
	<form method="POST" action={`?/${EDIT_COMIC_TITLE_ACTION}`} use:enhance={handleSubmit}>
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
