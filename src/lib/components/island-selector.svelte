<script lang="ts">
	import type { StationLocation } from '$lib/entities/weather';
	import { EASE_ARRIVE, gsap, motionOk } from '$lib/motion/gsap';

	let { locations, activeSlug }: { locations: StationLocation[]; activeSlug: string } = $props();

	let nav: HTMLElement | undefined = $state();
	let thumb: HTMLSpanElement | undefined = $state();
	let hasPlacedThumb = false;

	const shortLabel = (label: string) => label.split(',')[0].trim();

	// Slide the thumb under the active chip whenever the active slug changes.
	$effect(() => {
		const slug = activeSlug;
		if (!nav || !thumb) return;
		const target = nav.querySelector<HTMLElement>(`[data-slug="${CSS.escape(slug)}"]`);
		if (!target) return;
		const x = target.offsetLeft;
		const width = target.offsetWidth;
		if (!hasPlacedThumb || !motionOk()) {
			gsap.set(thumb, { x, width, opacity: 1 });
			hasPlacedThumb = true;
			return;
		}
		gsap.to(thumb, { x, width, duration: 0.45, ease: EASE_ARRIVE });
	});

	// Drop the island in from the top on first paint.
	$effect(() => {
		if (!nav || !motionOk()) return;
		const tween = gsap.from(nav, {
			y: -26,
			opacity: 0,
			scale: 0.94,
			duration: 0.7,
			ease: EASE_ARRIVE,
			delay: 0.15
		});
		return () => {
			tween.kill();
		};
	});
</script>

<nav bind:this={nav} class="island" aria-label="Locations">
	<span bind:this={thumb} class="thumb" aria-hidden="true"></span>
	{#each locations as location (location.slug)}
		<a
			href={`/${location.slug}`}
			data-slug={location.slug}
			class="chip"
			class:active={location.slug === activeSlug}
			aria-current={location.slug === activeSlug ? 'page' : undefined}
		>{shortLabel(location.label)}</a>
	{/each}
</nav>

<style>
	.island {
		position: fixed;
		top: max(0.9rem, env(safe-area-inset-top));
		left: 50%;
		translate: -50% 0;
		z-index: 40;
		display: flex;
		gap: 0.25rem;
		align-items: center;
		max-width: min(92vw, 34rem);
		overflow-x: auto;
		scrollbar-width: none;
		padding: 0.3rem;
		border-radius: 999px;
		background: oklch(0.13 0.01 270 / 0.55);
		border: 1px solid oklch(1 0 0 / 0.1);
		backdrop-filter: blur(18px);
		-webkit-backdrop-filter: blur(18px);
		box-shadow: 0 12px 32px oklch(0.05 0.02 270 / 0.35);
	}
	.island::-webkit-scrollbar {
		display: none;
	}
	.thumb {
		position: absolute;
		top: 0.3rem;
		bottom: 0.3rem;
		left: 0;
		width: 0;
		opacity: 0;
		border-radius: 999px;
		background: oklch(1 0 0 / 0.14);
		border: 1px solid oklch(1 0 0 / 0.1);
		pointer-events: none;
	}
	.chip {
		position: relative;
		z-index: 1;
		white-space: nowrap;
		/* At least 40px tall: a comfortable touch target inside the pill. */
		padding: 0.55rem 0.95rem;
		border-radius: 999px;
		font-family: var(--font-mono);
		font-size: 0.78rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: oklch(0.85 0.01 260 / 0.75);
		text-decoration: none;
		transition: color 160ms ease;
	}
	.chip:hover {
		color: oklch(0.97 0.005 260);
	}
	.chip.active {
		color: oklch(0.99 0.005 260);
	}
</style>
