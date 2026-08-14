<script lang="ts">
	import type { SceneBackdrop } from '$lib/entities/weather';
	import { gsap, motionOk } from '$lib/motion/gsap';
	import Beachfront from './backdrops/beachfront.svelte';
	import City from './backdrops/city.svelte';
	import Farm from './backdrops/farm.svelte';
	import Forest from './backdrops/forest.svelte';
	import TableMountain from './backdrops/table-mountain.svelte';
	import WineFarm from './backdrops/wine-farm.svelte';

	let {
		windKmh,
		backdrop,
		night
	}: { windKmh: number; backdrop: SceneBackdrop; night: boolean } = $props();

	let svg: SVGSVGElement | undefined = $state();

	// Behavior classes, animated the same way in every backdrop:
	//   .tree    sways around its base; the wind sets the lean and the tempo
	//   .spin    rotates forever; the wind sets the speed (windpump rotor)
	//   .wave    drifts sideways and back (sea swells)
	//   .twinkle flickers at night (windows, beacons)
	$effect(() => {
		const wind = windKmh;
		const dark = night;
		void backdrop;
		if (!svg || !motionOk()) return;
		const amp = Math.min(10, 0.7 + wind * 0.16);
		const base = gsap.utils.clamp(1.2, 3.6, 3.8 - wind * 0.04);
		const ctx = gsap.context(() => {
			gsap.utils.toArray<Element>('.tree').forEach((tree) => {
				const duration = base * gsap.utils.random(0.85, 1.25);
				gsap.fromTo(
					tree,
					{ rotation: amp * 0.15 },
					{
						rotation: amp,
						duration,
						yoyo: true,
						repeat: -1,
						ease: 'sine.inOut',
						delay: -gsap.utils.random(0, duration * 2),
						transformOrigin: '50% 100%'
					}
				);
			});
			gsap.utils.toArray<Element>('.spin').forEach((rotor) => {
				gsap.to(rotor, {
					rotation: '+=360',
					duration: gsap.utils.clamp(1.6, 14, 26 / (1 + wind * 0.35)),
					ease: 'none',
					repeat: -1,
					transformOrigin: '50% 50%'
				});
			});
			gsap.utils.toArray<Element>('.wave').forEach((wave, i) => {
				gsap.to(wave, {
					x: i % 2 === 0 ? 26 : -26,
					duration: 7 + i * 2.5,
					yoyo: true,
					repeat: -1,
					ease: 'sine.inOut'
				});
			});
			if (dark) {
				gsap.utils.toArray<Element>('.twinkle').forEach((light) => {
					gsap.to(light, {
						opacity: 0.15,
						duration: gsap.utils.random(1.5, 4),
						yoyo: true,
						repeat: -1,
						ease: 'sine.inOut',
						delay: -gsap.utils.random(0, 4)
					});
				});
			}
		}, svg);
		return () => ctx.revert();
	});
</script>

<svg
	bind:this={svg}
	class="terrain"
	viewBox="0 0 1440 420"
	preserveAspectRatio="xMidYMax slice"
>
	{#if backdrop === 'farm'}
		<Farm {night} />
	{:else if backdrop === 'wine-farm'}
		<WineFarm {night} />
	{:else if backdrop === 'city'}
		<City {night} />
	{:else if backdrop === 'beachfront'}
		<Beachfront />
	{:else if backdrop === 'forest'}
		<Forest />
	{:else}
		<TableMountain />
	{/if}
</svg>

<style>
	.terrain {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		width: 100%;
		height: clamp(180px, 38vh, 420px);
	}
</style>
