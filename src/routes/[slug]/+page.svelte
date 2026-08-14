<script lang="ts">
	import WeatherReadout from '$lib/components/weather-readout.svelte';
	import WeatherScene from '$lib/components/weather-scene.svelte';
	import { paletteFor } from '$lib/weather/palette';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const report = $derived(data.report);
	const palette = $derived(paletteFor(report.current.kind, report.current.isDay));

	// The measured height of the readout dock. The scene raises the
	// artwork above it and paints a solid ground band behind it.
	let dockHeight = $state(0);
</script>

<svelte:head>
	<title>{report.location.label} · vanillauys weather</title>
	<meta name="description" content={`Live weather for ${report.location.label}.`} />
	<meta name="theme-color" content={palette.skyTop} />
</svelte:head>

{#key report.location.slug}
	<main class="relative min-h-svh overflow-hidden">
		<WeatherScene {report} {palette} {dockHeight} />
		<WeatherReadout {report} {palette} bind:dockHeight />
	</main>
{/key}
