<script lang="ts">
	import { gsap, motionOk } from '$lib/motion/gsap';

	let el: HTMLDivElement | undefined = $state();

	// Banks of mist slide across the valley floor.
	$effect(() => {
		if (!el || !motionOk()) return;
		const ctx = gsap.context(() => {
			gsap.utils.toArray<Element>('.band').forEach((band, i) => {
				gsap.to(band, {
					x: i % 2 === 0 ? 70 : -70,
					duration: 20 + i * 6,
					yoyo: true,
					repeat: -1,
					ease: 'sine.inOut'
				});
			});
		}, el);
		return () => ctx.revert();
	});
</script>

<div bind:this={el} class="fog">
	<i class="band" style="top:48%;opacity:0.5"></i>
	<i class="band" style="top:60%;opacity:0.7"></i>
	<i class="band" style="top:72%;opacity:0.85"></i>
</div>

<style>
	.fog {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}
	.band {
		position: absolute;
		left: -20%;
		width: 140%;
		height: 16%;
		border-radius: 50%;
		background: color-mix(in oklab, var(--cloud) 65%, transparent);
		filter: blur(22px);
	}
</style>
