<script lang="ts">
	import * as Card from '#lib/components/ui/card/index.js';
	import { BOX_LOOKS, type BoxLook } from './boxLooks.ts';
	import type { PanelBoxesProps } from './panelBoxesTypes.ts';

	let { captions, dialogue, overlay, comicStyle }: PanelBoxesProps = $props();
	const looks = $derived(BOX_LOOKS[comicStyle]);

	/** A Card per box, as tight as its text. The look comes from boxLooks.ts. */
	const BOX = 'max-w-full gap-0 p-2 text-sm wrap-anywhere ring-0 border-foreground';
	const LIST = 'm-0 flex max-w-full list-none flex-col items-start gap-2 p-0';

	// Each token's classes are written out in full, so Tailwind finds them in this file.
	const COLOURS = {
		secondary: 'bg-secondary text-secondary-foreground',
		card: 'bg-card text-card-foreground',
		muted: 'bg-muted text-foreground',
		accent: 'bg-accent text-accent-foreground',
		ink: 'bg-secondary-foreground text-secondary',
	} as const;
	const SHAPES = { square: 'rounded-none', rounded: 'rounded-2xl', oval: 'rounded-full' } as const;
	const BORDERS = { none: 'border-0', thin: 'border', thick: 'border-3' } as const;

	function boxClass(look: BoxLook) {
		return [
			BOX,
			COLOURS[look.colour],
			SHAPES[look.shape],
			BORDERS[look.border],
			look.italic && 'italic',
			look.capitals && 'uppercase',
			look.bold && 'font-bold',
		];
	}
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
					<Card.Root class={boxClass(looks.caption)}>{caption}</Card.Root>
				</li>
			{/each}
		</ul>
	{/if}
	{#if dialogue.length > 0}
		<ul class={[LIST, overlay && 'col-span-2 row-start-2 m-2 self-end justify-self-start']}>
			{#each dialogue as line, index (index)}
				<li>
					<Card.Root class={boxClass(looks.speech)}>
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
