<script lang="ts">
	import './layout.css';
	import favicon from '$lib/assets/favicon.svg';
	import { page } from '$app/state';
	import { invalidateAll } from '$app/navigation';
	import StationView from '$lib/components/station-view.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Refresh the report every ten minutes while the tab is visible.
	$effect(() => {
		const interval = setInterval(() => {
			if (!document.hidden) void invalidateAll();
		}, 10 * 60_000);
		return () => clearInterval(interval);
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} type="image/svg+xml" />
	<link rel="apple-touch-icon" href="/icon-180.png" />
	<link rel="manifest" href="/manifest.webmanifest" />
</svelte:head>

<!-- The pages load the report. The layout draws it, so the scene and the
     numbers move from place to place without a new start. -->
{#if page.data.report}
	<StationView report={page.data.report} />
{/if}
{@render children()}
