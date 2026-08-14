<script lang="ts">
	import { gsap, motionOk } from '$lib/motion/gsap';

	let { drops, windKmh }: { drops: number; windKmh: number } = $props();

	let field: HTMLDivElement | undefined = $state();

	const slant = $derived(Math.min(24, 4 + windKmh * 0.35));

	// The field tilts with the wind; the drops fall straight inside it.
	// Negative delays start every drop mid-flight, so the rain is already
	// falling on the first frame.
	$effect(() => {
		const total = drops;
		if (!field || !motionOk() || total === 0) return;
		const made: HTMLSpanElement[] = [];
		const height = field.clientHeight || window.innerHeight;
		for (let i = 0; i < total; i++) {
			const drop = document.createElement('span');
			drop.className = 'drop';
			drop.style.left = `${Math.random() * 104 - 2}%`;
			drop.style.height = `${10 + Math.random() * 13}px`;
			field.appendChild(drop);
			made.push(drop);
			const duration = 0.55 + Math.random() * 0.5;
			gsap.fromTo(
				drop,
				{ y: -40 },
				{ y: height + 40, duration, ease: 'none', repeat: -1, delay: -Math.random() * duration }
			);
		}
		return () => {
			gsap.killTweensOf(made);
			for (const drop of made) drop.remove();
		};
	});
</script>

<div bind:this={field} class="field" style={`transform:rotate(${slant.toFixed(1)}deg)`}></div>

<style>
	.field {
		position: absolute;
		inset: -12%;
		pointer-events: none;
	}
	.field :global(.drop) {
		position: absolute;
		top: 0;
		width: 1.5px;
		border-radius: 1px;
		background: linear-gradient(to bottom, transparent, var(--drop));
	}
</style>
