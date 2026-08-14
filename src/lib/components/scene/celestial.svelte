<script lang="ts">
	import { gsap, motionOk } from '$lib/motion/gsap';

	let { night }: { night: boolean } = $props();

	let el: HTMLDivElement | undefined = $state();

	// A slow breath: the glow swells and settles.
	$effect(() => {
		if (!el || !motionOk()) return;
		const tween = gsap.to(el, {
			scale: 1.04,
			duration: 5.5,
			yoyo: true,
			repeat: -1,
			ease: 'sine.inOut'
		});
		return () => {
			tween.kill();
		};
	});
</script>

<div bind:this={el} class="celestial">
	{#if night}
		<svg viewBox="0 0 100 100" class="moon">
			<path d="M63 12a36 36 0 1 0 24 60A30 30 0 0 1 63 12Z" fill="var(--halo)" />
		</svg>
	{:else}
		<div class="core"></div>
	{/if}
</div>

<style>
	.celestial {
		position: absolute;
		top: 8%;
		right: 12%;
		width: clamp(90px, 13vw, 170px);
		aspect-ratio: 1;
	}
	@media (max-width: 720px) {
		.celestial {
			/* A smaller body, clear of the title block. */
			top: 9%;
			right: 4%;
			width: clamp(64px, 17vw, 110px);
		}
	}
	.celestial::before {
		content: '';
		position: absolute;
		inset: -85%;
		border-radius: 50%;
		background: radial-gradient(
			circle,
			color-mix(in oklab, var(--halo) 45%, transparent) 0%,
			transparent 62%
		);
	}
	.core {
		position: absolute;
		inset: 18%;
		border-radius: 50%;
		background: var(--halo);
		box-shadow: 0 0 60px 14px color-mix(in oklab, var(--halo) 60%, transparent);
	}
	.moon {
		position: absolute;
		inset: 14%;
		filter: drop-shadow(0 0 26px color-mix(in oklab, var(--halo) 45%, transparent));
	}
</style>
