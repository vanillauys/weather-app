<script lang="ts">
	import './layout.css';
	import favicon from '$lib/assets/favicon.svg';
	import { page } from '$app/state';
	import { invalidateAll } from '$app/navigation';
	import IslandSelector from '$lib/components/island-selector.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const activeSlug = $derived(page.params.slug ?? data.locations[0]?.slug ?? '');

	// Refresh the report every ten minutes while the tab is visible.
	$effect(() => {
		const interval = setInterval(() => {
			if (!document.hidden) void invalidateAll();
		}, 10 * 60_000);
		return () => clearInterval(interval);
	});
</script>

<svelte:head><link rel="icon" href={favicon} /></svelte:head>

{#if data.locations.length > 0}
	<IslandSelector locations={data.locations} {activeSlug} />
{/if}
{@render children()}
