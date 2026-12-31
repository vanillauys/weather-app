<script lang="ts">
	import * as ToggleGroup from '$lib/components/ui/toggle-group';
	import { REGIONS, type Region } from '$lib/surf/coast-map';
	import { getSurfView } from '$lib/surf/view.svelte';

	interface Props {
		onpick?: (region: Region) => void;
		class?: string;
	}
	let { onpick, class: className }: Props = $props();

	const view = getSurfView();
</script>

<!-- The colours come from the parent: the sea of the map, or the paper of the list. -->
<ToggleGroup.Root
	type="single"
	aria-label="Part of the coast"
	spacing={1}
	class={['w-full overflow-x-auto [scrollbar-width:none]', className].join(' ')}
	bind:value={
		() => view.region,
		(value) => {
			// A tap on the open part gives an empty value. Then the map goes back to that part.
			if (value) view.openRegion(value as Region);
			onpick?.(view.region);
		}
	}
>
	{#each REGIONS as region (region)}
		<ToggleGroup.Item
			value={region}
			class="h-10 flex-none rounded-full bg-(--chip) px-3.5 text-sm font-semibold text-current hover:bg-(--chip-hover) hover:text-current data-[state=on]:bg-(--chip-on) data-[state=on]:text-(--chip-ink)"
		>
			{region}
		</ToggleGroup.Item>
	{/each}
</ToggleGroup.Root>
