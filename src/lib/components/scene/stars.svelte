<script lang="ts" module>
	import { mulberry32 } from '$lib/weather/rng';

	const rand = mulberry32(20260814);
	const STARS = Array.from({ length: 90 }, () => ({
		x: rand() * 1000,
		y: rand() * 520,
		r: 0.6 + rand() * 1.7,
		dim: 0.2 + rand() * 0.5,
		dur: 1.6 + rand() * 3.4
	}));
</script>

<script lang="ts">
	import { gsap, motionOk } from '$lib/motion/gsap';

	let svg: SVGSVGElement | undefined = $state();

	// Twinkle: each star fades toward its own dim level and back.
	$effect(() => {
		if (!svg || !motionOk()) return;
		const ctx = gsap.context(() => {
			gsap.utils.toArray<Element>('.star').forEach((star, i) => {
				gsap.to(star, {
					opacity: STARS[i].dim,
					duration: STARS[i].dur,
					yoyo: true,
					repeat: -1,
					ease: 'sine.inOut',
					delay: (-STARS[i].dur * ((i * 7) % 10)) / 10
				});
			});
		}, svg);
		return () => ctx.revert();
	});
</script>

<svg bind:this={svg} class="stars" viewBox="0 0 1000 600" preserveAspectRatio="xMidYMid slice">
	{#each STARS as star, i (i)}
		<circle class="star" cx={star.x} cy={star.y} r={star.r} />
	{/each}
</svg>

<style>
	.stars {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.star {
		fill: oklch(0.97 0.01 260 / 0.9);
	}
</style>
