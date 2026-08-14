<script lang="ts">
	import { gsap, motionOk } from '$lib/motion/gsap';

	const FLAKES = 70;

	let field: HTMLDivElement | undefined = $state();

	// Two motions per flake: a slow fall and a sideways sway.
	$effect(() => {
		if (!field || !motionOk()) return;
		const made: HTMLSpanElement[] = [];
		const height = field.clientHeight || window.innerHeight;
		for (let i = 0; i < FLAKES; i++) {
			const flake = document.createElement('span');
			flake.className = 'flake';
			const size = 3 + Math.random() * 3.5;
			flake.style.left = `${Math.random() * 100}%`;
			flake.style.width = `${size}px`;
			flake.style.height = `${size}px`;
			flake.style.opacity = `${0.5 + Math.random() * 0.5}`;
			field.appendChild(flake);
			made.push(flake);
			const duration = 6 + Math.random() * 6;
			gsap.fromTo(
				flake,
				{ y: -20 },
				{ y: height + 20, duration, ease: 'none', repeat: -1, delay: -Math.random() * duration }
			);
			gsap.to(flake, {
				x: `+=${14 + Math.random() * 22}`,
				duration: 1.8 + Math.random() * 1.6,
				yoyo: true,
				repeat: -1,
				ease: 'sine.inOut'
			});
		}
		return () => {
			gsap.killTweensOf(made);
			for (const flake of made) flake.remove();
		};
	});
</script>

<div bind:this={field} class="field"></div>

<style>
	.field {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}
	.field :global(.flake) {
		position: absolute;
		top: 0;
		border-radius: 50%;
		background: var(--drop);
	}
</style>
