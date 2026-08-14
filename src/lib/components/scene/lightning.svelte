<script lang="ts">
	import { gsap, motionOk } from '$lib/motion/gsap';

	let flash: HTMLDivElement | undefined = $state();

	// Random double-blink flashes, a few seconds apart.
	$effect(() => {
		if (!flash || !motionOk()) return;
		const el = flash;
		let call: gsap.core.Tween | null = null;
		let timeline: gsap.core.Timeline | null = null;
		const strike = () => {
			timeline = gsap
				.timeline({ onComplete: schedule })
				.to(el, { opacity: 0.85, duration: 0.05, ease: 'power4.out' })
				.to(el, { opacity: 0.08, duration: 0.08 })
				.to(el, { opacity: 0.6, duration: 0.05 })
				.to(el, { opacity: 0, duration: 0.45, ease: 'power2.out' });
		};
		const schedule = () => {
			call = gsap.delayedCall(gsap.utils.random(3.5, 9), strike);
		};
		schedule();
		return () => {
			call?.kill();
			timeline?.kill();
			gsap.set(el, { opacity: 0 });
		};
	});
</script>

<div bind:this={flash} class="flash"></div>

<style>
	.flash {
		position: absolute;
		inset: 0;
		opacity: 0;
		pointer-events: none;
		background: radial-gradient(
			ellipse at 50% -10%,
			oklch(0.98 0.02 285 / 0.95),
			oklch(0.85 0.05 285 / 0.35) 45%,
			transparent 75%
		);
		mix-blend-mode: screen;
	}
</style>
