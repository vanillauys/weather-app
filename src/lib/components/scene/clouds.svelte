<script lang="ts" module>
	import { mulberry32 } from '$lib/weather/rng';

	const rand = mulberry32(707);
	const MAX_CLOUDS = 7;
	const CLOUDS = Array.from({ length: MAX_CLOUDS }, () => ({
		top: 3 + rand() * 30,
		width: 16 + rand() * 18,
		phase: rand(),
		blur: rand() * 2.5,
		thin: 0.75 + rand() * 0.25
	}));
</script>

<script lang="ts">
	import { gsap, motionOk } from '$lib/motion/gsap';

	let { count, windKmh }: { count: number; windKmh: number } = $props();

	let layer: HTMLDivElement | undefined = $state();

	const clouds = $derived(CLOUDS.slice(0, Math.min(count, MAX_CLOUDS)));

	// Drift: the wind pushes the clouds. Each keeps its own phase, so the
	// sky is populated from the first frame.
	$effect(() => {
		const active = clouds.length;
		const speed = 14 + windKmh * 1.7;
		if (!layer || !motionOk() || active === 0) return;
		const ctx = gsap.context(() => {
			gsap.utils.toArray<HTMLElement>('.cloud').forEach((node, i) => {
				const width = node.offsetWidth || 300;
				const travel = window.innerWidth + width * 2;
				const tween = gsap.fromTo(
					node,
					{ x: -width },
					{ x: window.innerWidth + width, duration: travel / speed, ease: 'none', repeat: -1 }
				);
				tween.progress(CLOUDS[i].phase);
			});
		}, layer);
		return () => ctx.revert();
	});
</script>

<div bind:this={layer} class="layer">
	{#each clouds as cloud, i (i)}
		<svg
			class="cloud"
			viewBox="0 0 200 60"
			style={`top:${cloud.top}%;width:${cloud.width}vw;filter:blur(${cloud.blur}px);opacity:calc(var(--cloud-opacity) * ${cloud.thin});transform:translateX(${(cloud.phase * 88 - 5).toFixed(1)}vw)`}
		>
			<ellipse cx="60" cy="42" rx="52" ry="16" />
			<ellipse cx="105" cy="30" rx="42" ry="20" />
			<ellipse cx="150" cy="42" rx="46" ry="15" />
		</svg>
	{/each}
</div>

<style>
	.layer {
		position: absolute;
		inset: 0;
	}
	.cloud {
		position: absolute;
		left: 0;
		fill: var(--cloud);
		will-change: transform;
	}
</style>
