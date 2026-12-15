<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Button } from '#lib/components/ui/button/index.js';
	import { addPage } from '#lib/features/comics/client/add-page.ts';
	import { getAddPageValues } from '#lib/features/comics/contracts/addPage.ts';
	import { enhanceLocalCommand } from '#lib/forms/enhance-local-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { AddPageFormProps } from './addPageFormTypes';

	let { comicId }: AddPageFormProps = $props();

	const handleSubmit = enhanceLocalCommand(getAddPageValues, addPage, {
		onSuccess: () => void invalidateAll(),
	});
</script>

<form method="POST" use:enhance={handleSubmit}>
	<input type="hidden" name="comicId" value={comicId} />
	<Button type="submit" variant="outline">{m.addPage()}</Button>
</form>
