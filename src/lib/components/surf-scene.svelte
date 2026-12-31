<script lang="ts" module>
	import skylines from '$lib/surf/skylines.json';

	/** The width of a skyline in degrees. `scripts/coast/skylines.ts` calculates them. */
	const VIEW_DEG = 72;
	/** Mountains look higher to the eye than they are, so the picture makes them higher too. */
	const RISE = 1.9;

	interface Skyline {
		lookDeg: number;
		peakDeg: number;
		/** From the near hills, 0, to the far mountains, 5. */
		layers: { depth: number; d: string }[];
	}
	const kept = new Map<string, Skyline>();

	function skylineOf(id: string): Skyline {
		const ready = kept.get(id);
		if (ready) return ready;
		const { lookDeg, layers } = (skylines as Record<string, { lookDeg: number; layers: number[][] }>)[id];
		const peak = Math.max(...layers.flat());
		const skyline = {
			lookDeg,
			peakDeg: peak / 100,
			layers: layers
				.map((layer, depth) => ({
					depth,
					d: `M0 0L${layer.map((height, i) => `${i} ${((-100 * height) / peak).toFixed(1)}`).join('L')}L${layer.length - 1} 0Z`
				}))
				.filter((_, depth) => layers[depth].length)
		};
		kept.set(id, skyline);
		return skyline;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { placeOf, SPOTS, type SurfSpot } from '$lib/surf/spots';
	import { windState } from '$lib/surf/waves';
	import { skyCss, skyFor } from '$lib/weather/sky';
	import { sunAt } from '$lib/weather/sun';
	import WavePicture from './wave-picture.svelte';

	interface Props {
		spot: SurfSpot;
		ms: number;
		now: Record<'heightM' | 'windKmh' | 'windDeg' | 'cloudPercent', number>;
		/** Pixels for each metre of wave. */
		scale: number;
		/** The heights of the water in front of the surfer and behind the wave, in pixels. */
		front: number;
		back: number;
		/** The place of the surfer, in percent from the left. */
		at: number;
		/** This picture goes over into the picture of the next page. A page can have one. */
		morph?: boolean;
		children: Snippet;
		class?: string;
	}
	let {
		spot,
		ms,
		now,
		scale,
		front,
		back,
		at,
		morph = false,
		children,
		class: className
	}: Props = $props();

	const skyline = $derived(skylineOf(spot.id));
	const wind = $derived(windState(now.windDeg, now.windKmh, spot.facingDeg));
	const sun = $derived(sunAt(placeOf(spot), ms));
	/** With a lower sun, the sky is too dark for the text. */
	const LOWEST_SUN_DEG = 2;
	const sky = $derived(
		skyCss(
			skyFor(Math.max(LOWEST_SUN_DEG, sun.altitude), {
				kind: now.cloudPercent < 30 ? 'clear' : now.cloudPercent < 75 ? 'partly' : 'clouds',
				cloudPercent: now.cloudPercent
			})
		)
	);
	const sunX = $derived(
		((((sun.azimuth - skyline.lookDeg + 540) % 360) - 180) / VIEW_DEG + 0.5) * 100
	);
	/** The same clouds for a beach each time, in the right part of the sky. */
	const clouds = $derived.by(() => {
		const seed = SPOTS.indexOf(spot) + 1;
		return Array.from({ length: Math.min(3, Math.round(now.cloudPercent / 30)) }, (_, i) => {
			const part = (k: number) => Math.abs((Math.sin(seed * 12.9 + i * 78.2 + k * 37.7) * 43758.5) % 1);
			return {
				x: 52 + 17 * i + 8 * part(1),
				y: 18 + 13 * ((i * 2) % 3) + 5 * part(2),
				w: 18 + 11 * part(3)
			};
		});
	});
</script>

<div
	class={['scene relative overflow-hidden', className]}
	style={`${sky.style};${morph ? 'view-transition-name:beach' : ''}`}
>
	<div class="absolute inset-x-0 top-0" style:bottom={`${front}px`} aria-hidden="true">
		{#if sunX > -8 && sunX < 108}
			<i
				class="sun"
				style:left={`${sunX}%`}
				style:bottom={`calc(${back}px + ${(sun.altitude * 100) / VIEW_DEG}cqw)`}
				style:opacity={1 - now.cloudPercent / 130}
			></i>
		{/if}
		{#each clouds as { x, y, w }, i (i)}
			<svg class="cloud" viewBox="0 0 100 26" style:left={`${x}%`} style:top={`${y}%`} style:width={`${w}%`}>
				<path d="M0 26C2 17 9 16 15 17 18 6 29 3 37 8 44-2 60-1 65 8 75 4 84 9 85 17 93 16 99 19 100 26Z" />
			</svg>
		{/each}
		<!-- A picture that measures its own space has no scale on the server. -->
		{#if scale}
			<div
				class="land"
				style:bottom={`${back - 1}px`}
				style:height={`min(${((skyline.peakDeg * RISE) / VIEW_DEG) * 100}cqw, 44cqh)`}
			>
				<svg viewBox="0 -100 144 100" preserveAspectRatio="none">
					{#each skyline.layers.toReversed() as { depth, d } (depth)}
						<path {d} data-depth={depth} />
					{/each}
				</svg>
			</div>
			<div class={['sea', wind === 'messy' && 'messy']} style:height={`${back}px`}></div>
			<div class="absolute inset-y-0 right-0" style:left={`${at}%`}>
				<WavePicture heightM={now.heightM} hollow={spot.hollow} {scale} {wind} />
			</div>
		{/if}
	</div>
	<div class="water absolute inset-x-0 bottom-0" style:height={`${front}px`}></div>
	<div class="relative h-full text-(--ink-upper)">{@render children()}</div>
</div>

<style>
	.scene {
		container-type: size;
		background: linear-gradient(var(--sky-top), var(--sky-mid) 45%, var(--sky-low) 88%);
	}
	.sun {
		position: absolute;
		width: 2.25rem;
		height: 2.25rem;
		translate: -50% 50%;
		border-radius: 50%;
		background: oklch(0.985 0.04 95);
		box-shadow: 0 0 2.5rem 1.25rem oklch(0.97 0.07 90 / 0.5);
	}
	.cloud {
		position: absolute;
		max-width: 14rem;
		fill: color-mix(in oklab, var(--sky-low) 45%, #fff);
		opacity: 0.5;
	}
	.land {
		position: absolute;
		inset-inline: -1px;
	}
	.land svg {
		width: 100%;
		height: 100%;
	}
	/* The haze above the sea. */
	.land::after {
		content: '';
		position: absolute;
		inset: 35% 0 0;
		background: linear-gradient(transparent, color-mix(in oklab, var(--sky-low) 38%, transparent));
	}
	/* The air between makes a mountain take the colour of the sky. */
	[data-depth='0'] {
		fill: color-mix(in oklab, var(--sky-low) 20%, #5d7c66);
	}
	[data-depth='1'] {
		fill: color-mix(in oklab, var(--sky-low) 27%, #5f806e);
	}
	[data-depth='2'] {
		fill: color-mix(in oklab, var(--sky-low) 34%, #5f8279);
	}
	[data-depth='3'] {
		fill: color-mix(in oklab, var(--sky-low) 42%, #5b7f87);
	}
	[data-depth='4'] {
		fill: color-mix(in oklab, var(--sky-low) 51%, #587b93);
	}
	[data-depth='5'] {
		fill: color-mix(in oklab, var(--sky-low) 62%, #56789b);
	}
	.sea {
		position: absolute;
		inset-inline: 0;
		bottom: 0;
		border-top: 1.5px solid color-mix(in oklab, var(--sky-low) 40%, #f4e6c4);
		background: linear-gradient(
			color-mix(in oklab, var(--sky-low) 42%, #2f8f96),
			color-mix(in oklab, var(--sky-low) 12%, #1f6c7e)
		);
	}
	/* White caps, when the wind makes the sea messy. */
	.sea.messy::after {
		content: '';
		position: absolute;
		inset: 3px 0 0;
		opacity: 0.55;
		background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='74' height='13' fill='none' stroke='%23fff' stroke-width='1.4' stroke-linecap='round'%3E%3Cpath d='M4 3q4-3 8 0M40 6q5-3.500 10 0M20 11q5-3 10 0M62 11q3-2 6 0'/%3E%3C/svg%3E")
			repeat;
	}
	.water {
		background: linear-gradient(
			color-mix(in oklab, var(--sky-low) 8%, #1b6076),
			color-mix(in oklab, var(--sky-low) 4%, #0e3a52)
		);
	}
</style>
