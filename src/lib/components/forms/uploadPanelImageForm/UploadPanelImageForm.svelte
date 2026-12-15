<script lang="ts">
	import { buttonVariants } from '#lib/components/ui/button/index.js';
	import { workflowDeps } from '#lib/client/workflow-deps.ts';
	import { expectWorkflow } from '#lib/features/comics/client/workflows/asset-workflow.ts';
	import { UPLOAD_IMAGE_FIELD } from '#lib/features/comics/contracts/uploadImage.ts';
	import { uploadPanelImage } from '#lib/features/panels/client/workflows/upload-panel-image.ts';
	import { getUploadPanelImageValues } from '#lib/features/panels/contracts/uploadPanelImage.ts';
	import { enhanceLocalCommand } from '#lib/forms/enhance-local-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { cn } from '#lib/utils.ts';
	import { invalidateAll } from '$app/navigation';
	import { enhance } from '$app/forms';
	import type { UploadPanelImageFormProps } from './uploadPanelImageFormTypes';

	let { comicId, panelId, onSuccess }: UploadPanelImageFormProps = $props();

	// Browser-only: no route action (REQ-033), so the request is cancelled and nothing is sent.
	const handleSubmit = enhanceLocalCommand(
		getUploadPanelImageValues,
		async (values) => expectWorkflow(await uploadPanelImage(workflowDeps, values)),
		{
			// The page's data is loaded once, so it reloads to show the upload (as EditTitleForm does).
			onSuccess: async () => {
				await invalidateAll();
				onSuccess?.();
			},
		},
	);

	function chooseFile(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		if (!input.files?.length) {
			return;
		}
		input.form?.requestSubmit();
		// Cleared so that choosing the same file again still fires `change`.
		input.value = '';
	}
</script>

<form method="POST" use:enhance={handleSubmit}>
	<input type="hidden" name="comicId" value={comicId} />
	<input type="hidden" name="panelId" value={panelId} />
	<label
		class={cn(
			buttonVariants({ variant: 'outline' }),
			'cursor-pointer has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50',
		)}
	>
		<input
			type="file"
			accept="image/png,image/jpeg,image/webp"
			name={UPLOAD_IMAGE_FIELD}
			class="sr-only"
			onchange={chooseFile}
		/>
		{m.uploadImage()}
	</label>
</form>
