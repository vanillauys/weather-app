<script lang="ts">
	import WeatherReadout from '$lib/components/weather-readout.svelte';
	import WeatherScene from '$lib/components/weather-scene.svelte';
	import { paletteFor } from '$lib/weather/palette';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const report = $derived(data.report);
	const palette = $derived(paletteFor(report.current.kind, report.current.isDay));
</script>

<svelte:head>
	<title>{report.location.label} · vanillauys weather</title>
	<meta name="description" content={`Live weather for ${report.location.label}.`} />
	<meta name="theme-color" content={palette.skyTop} />
</svelte:head>

{#key report.location.slug}
	<main class="relative min-h-svh overflow-hidden">
		<WeatherScene {report} {palette} />
		<WeatherReadout {report} {palette} />
	</main>
{/key}
