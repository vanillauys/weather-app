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
		const { lookDeg, topDeg, layers } = (
			skylines as Record<string, { lookDeg: number; topDeg: number; layers: number[][] }>
		)[id];
		const peak = topDeg * 100;
		const skyline = {
			lookDeg,
			peakDeg: topDeg,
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
	import { browser } from '$app/environment';
	import { motionOk } from '$lib/motion/gsap';
	import { lightLand, loadLand, type Land } from '$lib/surf/land';
	import { litClouds } from '$lib/surf/clouds';
	import { drawBehind, drawFront, drawSky, play, type Life } from '$lib/surf/life';
	import { placeOf, SPOTS, type SurfSpot } from '$lib/surf/spots';
	import { windState } from '$lib/surf/waves';
	import { skyCss, skyFor } from '$lib/weather/sky';
	import { sunAt } from '$lib/weather/sun';
	import WavePicture, { shapeFor } from './wave-picture.svelte';

	interface Props {
		spot: SurfSpot;
		ms: number;
		now: Record<'heightM' | 'periodS' | 'windKmh' | 'windDeg' | 'cloudPercent', number>;
		/** Pixels for each metre of wave. */
		scale: number;
		/** The heights of the water in front of the surfer and behind the wave, in pixels. */
		front: number;
		back: number;
		/** The place of the surfer, in percent from the left. */
		at: number;
		/** The wind and the water move. The other pictures are still. */
		lively?: boolean;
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
		lively = false,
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
		skyFor(Math.max(LOWEST_SUN_DEG, sun.altitude), {
			kind: now.cloudPercent < 30 ? 'clear' : now.cloudPercent < 75 ? 'partly' : 'clouds',
			cloudPercent: now.cloudPercent
		})
	);
	const colours = $derived(skyCss(sky));
	const sunX = $derived(
		((((sun.azimuth - skyline.lookDeg + 540) % 360) - 180) / VIEW_DEG + 0.5) * 100
	);

	/** The direction of the sun on the screen, for the light on the clouds. */
	const toSun = $derived.by(() => {
		const x = Math.sin(((sun.azimuth - skyline.lookDeg) * Math.PI) / 180);
		const y = Math.max(0.15, Math.sin((sun.altitude * Math.PI) / 180));
		const size = Math.hypot(x, y);
		return { x: x / size, y: y / size };
	});

	let host: HTMLDivElement;
	let width = $state(0);
	let height = $state(0);
	let inView = $state(false);
	let landCanvas = $state<HTMLCanvasElement>();
	let above = $state<HTMLCanvasElement>();
	let behind = $state<HTMLCanvasElement>();
	let ahead = $state<HTMLCanvasElement>();
	let land = $state.raw<{ id: string; land: Land } | null>(null);
	/** The canvas has the light of this land. Until then, the flat skyline shows. */
	const lit = $derived(land?.id === spot.id);

	const life = $derived.by((): Life => {
		const { top, face } = shapeFor(spot.hollow);
		const waterY = height - front;
		const size = now.heightM * scale;
		const footX = (width * at) / 100 + scale * 0.7;
		// The wind blows to this direction. In the picture, the sea is on the right side.
		const toSea = ((now.windDeg + 180 - spot.facingDeg) * Math.PI) / 180;
		const most = Math.max(...sky.light);
		return {
			width,
			height,
			waterY,
			horizonY: waterY - back,
			acrossKmh: now.windKmh * Math.cos(toSea),
			awayKmh: now.windKmh * Math.sin(toSea),
			messy: wind === 'messy',
			sunX: (Math.min(120, Math.max(-20, sunX)) * width) / 100,
			sunDeg: Math.max(LOWEST_SUN_DEG, sun.altitude),
			sunlight: Math.max(0.15, 1 - now.cloudPercent / 120),
			sunColour: `rgb(${sky.light.map((part) => 255 * (0.35 + (0.65 * part) / most)).join()})`,
			skyColour: colours.horizon,
			crestX: footX + top[0] * size,
			crestY: waterY + top[1] * size,
			footX,
			waveSize: size,
			face,
			land: lit ? landCanvas! : null,
			landHeight: Math.min(((skyline.peakDeg * RISE) / VIEW_DEG) * width, 0.44 * height),
			clouds: browser ? litClouds(sky, toSun, now.cloudPercent) : [],
			cloudPercent: now.cloudPercent,
			seed: SPOTS.findIndex(({ id }) => id === spot.id) * 97
		};
	});

	$effect(() => {
		const watch = new IntersectionObserver(([entry]) => (inView = entry.isIntersecting), {
			rootMargin: '120px'
		});
		watch.observe(host);
		return () => watch.disconnect();
	});

	$effect(() => {
		if (!inView || !width) return;
		const { id } = spot;
		let old = false;
		loadLand(id, width * devicePixelRatio < 800).then(
			(next) => {
				if (!old) land = { id, land: next };
			},
			() => {
				// The flat skyline stays.
			}
		);
		return () => (old = true);
	});

	$effect(() => {
		if (!inView || !land || !landCanvas) return;
		const { width, height } = land.land;
		landCanvas.width = width;
		landCanvas.height = height;
		const ctx = landCanvas.getContext('2d')!;
		const picture = ctx.createImageData(width, height);
		lightLand(land.land, sky, sun, picture.data);
		ctx.putImageData(picture, 0, 0);
	});

	$effect(() => {
		if (!inView || !width || !scale || !above || !behind || !ahead) return;
		// More pixels cost much work, and nobody sees them in a thing that moves.
		const sharp = Math.min(1.5, devicePixelRatio);
		const layers = ([[above, drawSky], [behind, drawBehind], [ahead, drawFront]] as const).map(([canvas, draw]) => {
			canvas.width = width * sharp;
			canvas.height = height * sharp;
			return { ctx: canvas.getContext('2d')!, draw };
		});
		const paint = (t: number, frame = 0) => {
			for (const { ctx, draw } of layers) {
				// The clouds are slow.
				if (draw === drawSky && frame % 8) continue;
				ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
				ctx.clearRect(0, 0, width, height);
				draw(ctx, life, t);
			}
		};
		paint(40);
		if (lively && motionOk()) return play(paint);
	});
</script>

<div
	bind:this={host}
	bind:clientWidth={width}
	bind:clientHeight={height}
	class={['scene relative overflow-hidden', className]}
	style={`${colours.style};${morph ? 'view-transition-name:beach' : ''}`}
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
		<canvas class="absolute top-0 left-0" style:width={`${width}px`} style:height={`${height}px`} bind:this={above}></canvas>
		<!-- A picture that measures its own space has no scale on the server. -->
		{#if scale}
			<div
				class="land"
				style:bottom={`${back - 1}px`}
				style:height={`min(${((skyline.peakDeg * RISE) / VIEW_DEG) * 100}cqw, 44cqh)`}
			>
				<svg class={[lit && 'opacity-0']} viewBox="0 -100 144 100" preserveAspectRatio="none">
					{#each skyline.layers.toReversed() as { depth, d } (depth)}
						<path {d} data-depth={depth} />
					{/each}
				</svg>
				<canvas class={['absolute inset-0 size-full', !lit && 'opacity-0']} bind:this={landCanvas}></canvas>
			</div>
			<div class="sea" style:height={`${back}px`}></div>
		{/if}
	</div>
	<canvas class="absolute inset-0 size-full" bind:this={behind} aria-hidden="true"></canvas>
	{#if scale}
		<div class="absolute top-0 right-0" style:left={`${at}%`} style:bottom={`${front}px`}>
			<WavePicture
				heightM={now.heightM}
				hollow={spot.hollow}
				{scale}
				{wind}
				periodS={now.periodS}
				lively={lively && inView}
			/>
		</div>
	{/if}
	<!-- The water hides the legs of the surfer. -->
	<div class="water absolute inset-x-0 bottom-0" style:height={`${front}px`}></div>
	<canvas class="absolute inset-0 size-full" bind:this={ahead} aria-hidden="true"></canvas>
	<div class="relative h-full text-(--ink-upper)">{@render children()}</div>
</div>

<style>
	.scene {
		container-type: size;
		/* The browser does no work for the pictures that are not in view. */
		content-visibility: auto;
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
	.water {
		background: linear-gradient(
			color-mix(in oklab, var(--sky-low) 8%, #1b6076),
			color-mix(in oklab, var(--sky-low) 4%, #0e3a52)
		);
	}
</style>
