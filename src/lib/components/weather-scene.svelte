<script lang="ts">
	import type { WeatherReport } from '$lib/entities/weather';
	import type { ScenePalette } from '$lib/weather/palette';
	import { gsap, motionOk } from '$lib/motion/gsap';
	import Celestial from './scene/celestial.svelte';
	import Clouds from './scene/clouds.svelte';
	import Fog from './scene/fog.svelte';
	import Lightning from './scene/lightning.svelte';
	import Rain from './scene/rain.svelte';
	import Snow from './scene/snow.svelte';
	import Stars from './scene/stars.svelte';
	import Terrain from './scene/terrain.svelte';

	let { report, palette }: { report: WeatherReport; palette: ScenePalette } = $props();

	const current = $derived(report.current);
	const kind = $derived(current.kind);
	const night = $derived(!current.isDay);

	const showCelestial = $derived(kind === 'clear' || kind === 'partly');
	const cloudCount = $derived.by(() => {
		if (kind === 'clear') return 0;
		if (kind === 'fog') return 2;
		return Math.max(2, Math.min(7, Math.round(current.cloudPercent / 15)));
	});
	const rainDrops = $derived.by(() => {
		if (kind === 'drizzle') return 45;
		if (kind === 'thunder') return 130;
		if (kind === 'rain') return current.rainMmPerHour > 2.5 ? 150 : 90;
		return 0;
	});

	const styleVars = $derived(
		[
			`--sky-top:${palette.skyTop}`,
			`--sky-mid:${palette.skyMid}`,
			`--sky-low:${palette.skyLow}`,
			`--hill-back:${palette.hillBack}`,
			`--hill-mid:${palette.hillMid}`,
			`--hill-front:${palette.hillFront}`,
			`--tree:${palette.tree}`,
			`--cloud:${palette.cloud}`,
			`--cloud-opacity:${palette.cloudOpacity}`,
			`--halo:${palette.halo}`,
			`--drop:${palette.drop}`
		].join(';')
	);

	let root: HTMLDivElement | undefined = $state();

	// The scene breathes in on arrival.
	$effect(() => {
		if (!root || !motionOk()) return;
		const tween = gsap.from(root, { opacity: 0, duration: 0.9, ease: 'power1.out' });
		return () => {
			tween.kill();
		};
	});
</script>

<div bind:this={root} class="scene" style={styleVars} aria-hidden="true">
	<div class="sky"></div>
	{#if night}
		<Stars />
	{/if}
	{#if showCelestial}
		<Celestial {night} />
	{/if}
	{#if cloudCount > 0}
		<Clouds count={cloudCount} windKmh={current.windKmh} />
	{/if}
	<Terrain windKmh={current.windKmh} backdrop={report.location.backdrop} {night} />
	{#if kind === 'fog'}
		<Fog />
	{/if}
	{#if rainDrops > 0}
		<Rain drops={rainDrops} windKmh={current.windKmh} />
	{/if}
	{#if kind === 'snow'}
		<Snow />
	{/if}
	{#if kind === 'thunder'}
		<Lightning />
	{/if}
</div>

<style>
	.scene {
		position: absolute;
		inset: 0;
		overflow: hidden;
	}
	.sky {
		position: absolute;
		inset: 0;
		background: linear-gradient(
			to bottom,
			var(--sky-top) 0%,
			var(--sky-mid) 46%,
			var(--sky-low) 82%
		);
	}
</style>
