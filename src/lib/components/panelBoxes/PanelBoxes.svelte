<script lang="ts">
	import * as Card from '#lib/components/ui/card/index.js';
	import { boxLookClasses, boxLookStyle } from './boxLookClasses.ts';
	import type { PanelBoxesProps } from './panelBoxesTypes.ts';

	let { captions, dialogue, overlay, looks }: PanelBoxesProps = $props();

	const LIST = 'm-0 flex max-w-full list-none flex-col items-start gap-2 p-0';
</script>

<!--
	Overlay: the grid's top row holds captions (top-left), its bottom row the speech
	(bottom). Each column is half the picture, so a caption box can't cross the middle.
-->
<div
	class={overlay
		? 'absolute inset-0 grid grid-cols-2 grid-rows-2'
		: 'mt-2 flex flex-col items-start gap-2'}
>
	{#if captions.length > 0}
		<ul class={[LIST, overlay && 'col-start-1 row-start-1 m-2 self-start justify-self-start']}>
			{#each captions as caption, index (index)}
				<li>
					<Card.Root class={boxLookClasses(looks.caption)} style={boxLookStyle(looks.caption)}>
						{caption}
					</Card.Root>
				</li>
			{/each}
		</ul>
	{/if}
	{#if dialogue.length > 0}
		<ul class={[LIST, overlay && 'col-span-2 row-start-2 m-2 self-end justify-self-start']}>
			{#each dialogue as line, index (index)}
				<li>
					<Card.Root class={boxLookClasses(looks.speech)} style={boxLookStyle(looks.speech)}>
						<p class="m-0">
							{#if line.speaker}
								<strong class="text-xs not-italic uppercase">{line.speaker}</strong>
							{/if}
							{line.text}
						</p>
					</Card.Root>
				</li>
			{/each}
		</ul>
	{/if}
</div>
