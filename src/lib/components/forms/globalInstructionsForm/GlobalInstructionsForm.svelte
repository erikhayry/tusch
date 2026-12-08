<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { enhance } from '$app/forms';
	import { tick } from 'svelte';
	import Heading from '#lib/components/relativeHeading/Heading.svelte';
	import Section from '#lib/components/relativeHeading/Section.svelte';
	import {
		readGlobalInstructions,
		saveGlobalInstructions,
	} from '#lib/features/settings/client/global-instructions.ts';
	import {
		GLOBAL_INSTRUCTIONS_MAX_LENGTH,
		GLOBAL_INSTRUCTIONS_VALUE_KEY,
		getSaveGlobalInstructionsValues,
	} from '#lib/features/settings/contracts/globalInstructions.ts';
	import { enhanceLocalCommand } from '#lib/forms/enhance-local-command.ts';
	import { m } from '#lib/paraglide/messages.js';

	// The page is server-rendered, so the stored text is only known after hydration.
	// No `maxlength`: an over-long value must reach the contract and show its error.
	// A `$derived` would read localStorage during hydration and disagree with the server HTML.

	let text = $state('');
	// Before hydration a click would post the form natively to an action Settings doesn't
	// have (404), and the field is still empty, so Save stays off until then (#489).
	let hydrated = $state(false);
	$effect(() => {
		text = readGlobalInstructions();
		hydrated = true;
	});

	// Counts UTF-16 code units, as the contract's `max` does, so the counter and the
	// rejection agree.
	const over = $derived(text.length > GLOBAL_INSTRUCTIONS_MAX_LENGTH);

	let saved = $state(false);

	// Clear first and set the text after a tick, so a second save in a row changes the DOM
	// and is announced again.
	async function confirmSaved() {
		saved = false;
		await tick();
		saved = true;
	}

	// Nothing here needs the server (REQ-022, REQ-033).
	const handleSubmit = enhanceLocalCommand(
		getSaveGlobalInstructionsValues,
		saveGlobalInstructions,
		{
			onStart: () => (saved = false),
			onSuccess: confirmSaved,
		},
	);
</script>

<Section>
	<Heading>{m.globalInstructions()}</Heading>
	<form method="POST" use:enhance={handleSubmit}>
		<Field.Field>
			<Field.Label for="global-instructions">{m.globalInstructionsLabel()}</Field.Label>
			<Field.Description id="global-instructions-hint">
				{m.globalInstructionsHint()}
			</Field.Description>
			<Textarea
				id="global-instructions"
				name={GLOBAL_INSTRUCTIONS_VALUE_KEY}
				rows={5}
				placeholder={m.globalInstructionsPlaceholder()}
				aria-describedby="global-instructions-hint global-instructions-count"
				bind:value={text}
			/>
			<!-- Not a live region: it follows typing, and the saved status below is what gets announced. -->
			<Field.Description
				id="global-instructions-count"
				class={over ? 'text-destructive' : undefined}
			>
				{m.globalInstructionsCount({ count: text.length, max: GLOBAL_INSTRUCTIONS_MAX_LENGTH })}
			</Field.Description>
		</Field.Field>
		<Button type="submit" class="mt-3" disabled={!hydrated}>{m.saveGlobalInstructions()}</Button>
		<!-- Always rendered so screen readers announce the text when it appears. -->
		<p role="status">{saved ? m.globalInstructionsSaved() : ''}</p>
	</form>
</Section>
