<script lang="ts" module>
	/** The drawing is 360 units wide, and 1 m has 24 units. The still water is at 0. The beach is on the left side. */
	const [WIDTH, METRE] = [360, 24];
	const COLUMNS = [
		{ name: 'Knee-deep', depthM: 0.5 },
		{ name: 'Waist-deep', depthM: 1 },
		{ name: '2 m deep', depthM: 2 },
		{ name: '4 m deep', depthM: 4 }
	].map((column, i) => ({ ...column, x: 45 + 90 * i }));
	/** The edge of the water. */
	const EDGE = 14;
	const FLOOR_M = 4.3;
	const BOTTOM = FLOOR_M * METRE + 6;

	/** From column to column, the water gets two times as deep. */
	const depthAt = (x: number) =>
		x < COLUMNS[0].x
			? (COLUMNS[0].depthM * (x - EDGE)) / (COLUMNS[0].x - EDGE)
			: COLUMNS[0].depthM * 2 ** ((x - COLUMNS[0].x) / 90);
	const placeOf = (depthM: number) =>
		depthM < COLUMNS[0].depthM
			? EDGE + ((COLUMNS[0].x - EDGE) * depthM) / COLUMNS[0].depthM
			: COLUMNS[0].x + 90 * Math.log2(depthM / COLUMNS[0].depthM);

	const clamp = (value: number) => Math.min(1, Math.max(0, value));
	const XS = Array.from({ length: WIDTH / 3 + 1 }, (_, i) => i * 3);
	const line = (points: number[][]) => points.map((point) => point.map((v) => v.toFixed(1)).join(' ')).join('L');
	/** The floor becomes flat at the edge of the drawing. */
	const floorAt = (x: number) => depthAt(x) / (1 + Math.max(0, depthAt(x) / FLOOR_M) ** 8) ** 0.125;
	const floor = `M${line(XS.map((x) => [x, floorAt(x) * METRE]))}`;

	/** The units between two waves. */
	const GAP = 96;

	interface Wave {
		x: number;
		heightM: number;
		/** 0 is a smooth wave, and 1 is foam. */
		foam: number;
		front: number;
		back: number;
	}

	/** All the waves in the drawing. `part` runs from 0 to 1 while a wave goes to the place of the next wave. */
	function wavesAt(breakerM: number, part: number): Wave[] {
		const breakM = breakDepth(breakerM);
		const first = placeOf(breakM) - part * GAP;
		const count = Math.ceil(first / GAP);
		return Array.from({ length: 7 }, (_, i) => first + (i - count) * GAP)
			.filter((x) => x > EDGE && x < WIDTH + GAP)
			.map((x) => {
				const depthM = depthAt(x);
				const back = 17 + 8 * breakerM;
				// The front gets steep before the break.
				const steep = clamp(1.8 - (0.8 * depthM) / breakM);
				return {
					x,
					heightM: heightAtDepth(breakerM, depthM),
					foam: clamp((3 * (1.12 * breakM - depthM)) / breakM),
					front: back + (6 + 4 * breakerM - back) * steep,
					back
				};
			});
	}

	/** The height of one wave, 0 to 1, at a distance behind its top. */
	const shapeOf = ({ front, back }: Wave, behind: number) => {
		const up = clamp(1 + behind / front);
		return behind < 0 ? up * up * (3 - 2 * up) : 1 / Math.cosh(behind / back) ** 2;
	};
	const surfaceY = (waves: Wave[], x: number) =>
		-METRE * waves.reduce((sum, wave) => sum + wave.heightM * shapeOf(wave, x - wave.x), 0);

	/** The foam is a row of round lumps. It starts at the top, and then falls down the front. */
	function foamOf(waves: Wave[], { x, heightM, foam, front, back }: Wave): string {
		const size = foam * heightM * METRE;
		const start = front * (0.3 + 0.65 * foam);
		const length = start + back * (0.25 + 0.5 * foam);
		return Array.from({ length: 13 }, (_, i) => {
			const part = i / 12;
			const at = x - start + part * length;
			const radius = size * (0.1 + 0.16 * Math.sin(Math.PI * (0.12 + 0.8 * part)) + 0.05 * ((i * 7) % 3));
			const y = Math.min(-radius * 0.4, surfaceY(waves, at) + radius * 0.55);
			const [left, r, wide] = [at - radius, radius, radius * 2].map((value) => value.toFixed(1));
			return `M${left} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${wide} 0a${r} ${r} 0 1 0-${wide} 0`;
		}).join('');
	}

	/** A distance that is as exact as the data. */
	const about = (m: number) => {
		const step = m < 100 ? 10 : m < 400 ? 50 : 100;
		return Math.max(step, Math.round(m / step) * step);
	};
</script>

<script lang="ts">
	import { motionOk } from '$lib/motion/gsap';
	import { play } from '$lib/surf/life';
	import type { SurfSpot } from '$lib/surf/spots';
	import { breakDepth, distanceTo, heightAtDepth } from '$lib/surf/waves';
	import { rider } from './wave-picture.svelte';

	interface Props {
		spot: SurfSpot;
		/** The height of the breaking waves. */
		heightM: number;
		/** The biggest wave of the five days. The drawing has space for it. */
		mostM: number;
		periodS: number;
		/** The shape of the sand below the water. */
		sand: number;
	}
	let { spot, heightM, mostM, periodS, sand }: Props = $props();

	const id = $props.id();
	let host: HTMLElement;
	let part = $state(0);
	const waves = $derived(wavesAt(heightM, part));
	const surface = $derived(line(XS.map((x) => [x, surfaceY(waves, x)])));
	const water = $derived(`M${surface}V${BOTTOM - 2}H0Z`);
	/** The surfer on the biggest wave also has space. */
	const top = $derived((mostM + 1.05) * METRE);
	const breakM = $derived(breakDepth(heightM));
	const breakPercent = $derived((100 * placeOf(breakM)) / WIDTH);
	const surfer = $derived.by(() => {
		// The surfer waits behind the break.
		const x = Math.min(WIDTH - 34, placeOf(breakM) + 36);
		const tilt = Math.atan2(surfaceY(waves, x + 12) - surfaceY(waves, x - 12), 24) * 20;
		return `translate(${x} ${(surfaceY(waves, x) + 2).toFixed(1)}) rotate(${tilt.toFixed(1)}) scale(${METRE / 100})`;
	});

	/** Rock has no even slope of sand, so a distance is not possible there. */
	const outM = (depthM: number) => spot.kind === 'beach' && about(distanceTo(depthM, sand));

	$effect(() => {
		if (!motionOk()) return;
		let stop: (() => void) | undefined;
		const watch = new IntersectionObserver(([entry]) => {
			stop?.();
			if (!entry.isIntersecting) return;
			let last = 0;
			// One wave comes in the real time between two waves.
			stop = play((t) => {
				if (last) part = (part + (t - last) / periodS) % 1;
				last = t;
			});
		});
		watch.observe(host);
		return () => {
			watch.disconnect();
			stop?.();
		};
	});
</script>

{#snippet person({ x, depthM }: { x: number; depthM: number })}
	<g transform={`translate(${x} ${depthM * METRE}) scale(${METRE / 100})`}>
		<path d="M-7-4-6-82M8-4 6-82" stroke="#14202b" stroke-width="15" stroke-linecap="round" />
		<path d="M-17-138C-20-118-15-102-14-78H14C15-102 20-118 17-138Q0-150-17-138Z" fill="#14202b" />
		<path
			d="M-17-134-27-108-25-84M17-134 27-108 25-84"
			fill="none"
			stroke="#22313d"
			stroke-width="9"
			stroke-linecap="round"
			stroke-linejoin="round"
		/>
		<path d="M0-140V-150" stroke="#a8694a" stroke-width="9" />
		<ellipse cy="-158" rx="9.5" ry="12" fill="#a8694a" />
		<path d="M-10-157C-12-173 12-173 10-157 6-164-6-164-10-157Z" fill="#14202b" />
	</g>
{/snippet}

<section bind:this={host} class="overflow-hidden rounded-3xl bg-card" aria-labelledby={`${id}-title`}>
	<div class="px-4 pt-4">
		<h2 id={`${id}-title`} class="font-display text-xl leading-tight font-bold">Waves at each depth</h2>
		<p class="mt-1 leading-snug text-pretty tabular-nums">
			The waves break {#if outM(breakM)}about {outM(breakM)} m from the sand,{/if} where the water is {breakM.toFixed(1)}&nbsp;m deep.
		</p>
	</div>
	<!-- The list below has the same numbers, so a screen reader skips the drawing. -->
	<svg viewBox={`0 ${-top} ${WIDTH} ${top + BOTTOM}`} class="-mb-px block w-full" aria-hidden="true">
		<linearGradient id={`${id}-sky`} x1="0" x2="0" y1="0" y2="1">
			<stop offset="0" stop-color="#a9d3e4" stop-opacity="0" />
			<stop offset="1" stop-color="#a9d3e4" />
		</linearGradient>
		<linearGradient {id} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={-heightM * METRE} y2={BOTTOM}>
			<stop offset="0" stop-color="#7fd6c4" />
			<stop offset=".35" stop-color="#3d9fa2" />
			<stop offset="1" stop-color="#14506a" />
		</linearGradient>
		<linearGradient id={`${id}-line`}>
			<stop offset={`${breakPercent}%`} stop-color="#fdfcf8" />
			<stop offset={`${breakPercent + 8}%`} stop-color="#d8f1ea" stop-opacity=".6" />
		</linearGradient>
		<rect y={-top} width={WIDTH} height={top + 4} fill={`url(#${id}-sky)`} />
		<path d={water} fill={`url(#${id})`} />
		{@render person(COLUMNS[0])}
		{@render person(COLUMNS[1])}
		<g transform={surfer}>{@render rider()}</g>
		<path d={water} fill={`url(#${id})`} opacity=".6" />
		<path d={`M${surface}`} fill="none" stroke={`url(#${id}-line)`} stroke-width="1.5" />
		{#each waves as wave, i (i)}
			{#if wave.foam}<path d={foamOf(waves, wave)} fill="#fdfcf8" />{/if}
		{/each}
		<path d={`${floor}V${BOTTOM}H0Z`} fill="#e6d3a6" />
		<path d={floor} fill="none" stroke="#c9b17c" />
		{#each COLUMNS as { x } (x)}
			<path d={`M${x} ${floorAt(x) * METRE + 5}V${BOTTOM}`} stroke="#b79e66" stroke-dasharray="1 4" stroke-linecap="round" />
		{/each}
	</svg>
	<ol class="grid grid-cols-4 bg-[#e6d3a6] pt-1 pb-3.5 text-center leading-tight text-foreground tabular-nums">
		{#each COLUMNS as { name, depthM } (name)}
			<li>
				<p class="text-sm font-semibold">{name}</p>
				<p class="mt-1 font-display text-xl font-bold">{heightAtDepth(heightM, depthM).toFixed(1)} m</p>
				{#if outM(depthM)}<p class="text-sm">{outM(depthM)} m out</p>{/if}
			</li>
		{/each}
	</ol>
</section>
