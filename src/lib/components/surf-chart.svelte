<script lang="ts">
	import { slideHours } from '$lib/surf/slide';
	import type { SurfSpot } from '$lib/surf/spots';
	import { getSurfView, SAST_SECONDS } from '$lib/surf/view.svelte';
	import {
		surfAt,
		surfLabel,
		tideTurns,
		windState,
		type SurfHour,
		type WindState
	} from '$lib/surf/waves';
	import { fmtTime } from '$lib/weather/format';
	import { HOUR_MS } from '$lib/weather/timeline';

	interface Props {
		spot: SurfSpot;
		/** All the hours of the forecast. */
		forecast: SurfHour[];
		heightAt: (ms: number) => number;
		/** The biggest wave of the five days. All the days have one scale. */
		mostM: number;
	}
	let { spot, forecast, heightAt, mostM }: Props = $props();

	const view = getSurfView();
	const time = (ms: number) => fmtTime(ms, SAST_SECONDS);

	const hours = $derived(
		view.day.hours.map((ms) => ({ ...surfAt(forecast, ms), heightM: heightAt(ms) }))
	);
	const index = $derived(view.day.hours.indexOf(view.ms));
	const now = $derived(hours[index]);
	/** The hours that are over are pale. */
	const pale = (i: number) => i !== index && view.isOver(hours[i].ms);
	let width = $state(0);
	/** The width of one hour. */
	const cell = $derived(width / hours.length);
	/** The selected hour, and each third hour that has space next to it. */
	const labelled = (ms: number, i: number) =>
		i === index || (Number(time(ms).slice(0, 2)) % 3 === 0 && Math.abs(i - index) > 1);
	const middle = (ms: number) => ((ms - hours[0].ms) / HOUR_MS + 0.5) * cell;

	const WAVES = 92;
	/** The height of a person. A higher wave goes over the head. */
	const PERSON_M = 1.7;
	const topM = $derived(Math.max(2.2, mostM * 1.12));
	const highest = $derived(
		hours.reduce((best, hour, i) => (hour.heightM > hours[best].heightM ? i : best), 0)
	);

	/** All the days have one scale, with space for a number above the strongest gust. */
	const topKmh = $derived(
		1.35 *
			Math.max(...view.days.flatMap((day) => day.hours.map((ms) => surfAt(forecast, ms).gustKmh)))
	);
	const windiest = $derived(
		hours.reduce((best, hour, i) => (hour.gustKmh > hours[best].gustKmh ? i : best), 0)
	);
	const stateOf = ({ windDeg, windKmh }: SurfHour) => windState(windDeg, windKmh, spot.facingDeg);
	/** The hours next to each other with the same wind are one band. */
	const winds = $derived.by(() => {
		const bands: { state: WindState; from: number; count: number }[] = [];
		hours.forEach((hour, i) => {
			const last = bands.at(-1);
			const state = stateOf(hour);
			if (last?.state === state) last.count++;
			else bands.push({ state, from: i, count: 1 });
		});
		return bands;
	});
	const WORDS: Record<WindState, string> = {
		clean: 'Clean',
		'fairly clean': 'Fairly clean',
		messy: 'Messy',
		'strong, out to sea': 'Strong, out to sea'
	};

	const TIDE = 94;
	const tide = $derived.by(() => {
		const levels = forecast.map((hour) => hour.tideM);
		const [low, high] = [Math.min(...levels), Math.max(...levels)];
		const y = (tideM: number) => 24 + (1 - (tideM - low) / (high - low)) * (TIDE - 52);
		const [first, last] = [hours[0].ms, hours.at(-1)!.ms];
		const points = forecast
			.filter(({ ms }) => ms >= first - HOUR_MS && ms <= last + HOUR_MS)
			.map(({ ms, tideM }) => [middle(ms), y(tideM)]);
		// A smooth line through the hours (Catmull-Rom).
		const line = points.slice(1).reduce((path, [x, y], i) => {
			const [before, a, after] = [points[Math.max(0, i - 1)], points[i], points[i + 2] ?? [x, y]];
			const [c1x, c1y] = [a[0] + (x - before[0]) / 6, a[1] + (y - before[1]) / 6];
			const [c2x, c2y] = [x - (after[0] - a[0]) / 6, y - (after[1] - a[1]) / 6];
			return `${path}C${[c1x, c1y, c2x, c2y, x, y].map((v) => v.toFixed(1)).join(' ')}`;
		}, `M${points[0].map((v) => v.toFixed(1)).join(' ')}`);
		return {
			line,
			area: `${line}L${points.at(-1)![0]} ${TIDE}L${points[0][0]} ${TIDE}Z`,
			y,
			turns: tideTurns(forecast, first - HOUR_MS / 2)
				.filter(({ ms }) => ms < last + HOUR_MS / 2)
				.map((turn) => ({ ...turn, x: middle(turn.ms), y: y(turn.tideM) }))
		};
	});
</script>

<!-- One hour is one column through the three rows. The full chart is the slider for the time. -->
<div
	class="chart relative min-h-105.75 cursor-ew-resize touch-pan-y tabular-nums select-none"
	bind:clientWidth={width}
	{@attach slideHours(view)}
>
	{#if width}
		<div
			class="column absolute top-0 bottom-0 left-0 rounded-xl bg-(--time)/10"
			style:width={`${cell}px`}
			style:transform={`translateX(${index * cell}px)`}
		></div>

		<div class="relative" aria-hidden="true">
			<div class="flex items-center justify-between">
				<h3>Waves, m</h3>
				{#if mostM > PERSON_M}
					<span class="flex items-center gap-2 text-xs text-muted-foreground">
						<i class="w-6 border-t-2 border-dashed border-foreground/60"></i>Your height, {PERSON_M} m
					</span>
				{/if}
			</div>
			<div class="relative mt-2.5 border-b border-foreground/20" style:height={`${WAVES}px`}>
				<div class="absolute inset-0 flex items-end">
					{#each hours as hour, i (hour.ms)}
						<div class="relative flex h-full flex-1 items-end justify-center">
							<i
								class={['w-[calc(100%-4px)] max-w-6 rounded-t-[4px] bg-(--bar)', pale(i) && 'opacity-30']}
								data-label={surfLabel(hour.heightM, spot.minLabel)}
								style:height={`${(hour.heightM / topM) * 100}%`}
							></i>
							{#if i === index || (i === highest && Math.abs(i - index) > 1)}
								<b
									class={['value absolute', i === index ? 'text-base' : 'text-sm font-semibold text-muted-foreground']}
									style:bottom={`calc(${(hour.heightM / topM) * 100}% + 1px)`}
								>
									{hour.heightM.toFixed(1)}
								</b>
							{/if}
						</div>
					{/each}
				</div>
				{#if mostM > PERSON_M}
					<div
						class="absolute inset-x-0 z-1 border-t-2 border-dashed border-foreground/60"
						style:bottom={`${(PERSON_M / topM) * 100}%`}
					></div>
				{/if}
			</div>

			<div class="mt-4 flex items-center justify-between">
				<h3>Wind, km/h</h3>
				<p class="flex items-center gap-1.5 text-xs text-muted-foreground">
					<i class="size-2.5 rounded-xs bg-foreground/75"></i>Average
					<b class="w-5 text-sm leading-4 text-foreground">{Math.round(now.windKmh)}</b>
					<i class="ml-1.5 size-2.5 rounded-xs bg-foreground/25"></i>Gusts
					<b class="w-5 text-sm leading-4 text-foreground">{Math.round(now.gustKmh)}</b>
				</p>
			</div>
			<div class="relative mt-1.5 h-27">
				{#each winds as { state, from, count } (from)}
					<div
						class={['band', state === 'clean' && 'clean', state === 'fairly clean' && 'fair']}
						style:left={`${from * cell + 1}px`}
						style:width={`${count * cell - 2}px`}
					>
						{#if count * cell > WORDS[state].length * 7 + 20}
							<span class="absolute bottom-1 left-2.5 text-xs font-semibold">{WORDS[state]}</span>
						{/if}
					</div>
				{/each}
				<div class="absolute inset-x-0 top-1 bottom-11 flex">
					{#each hours as hour, i (hour.ms)}
						<div class="relative flex h-full w-0 flex-1 items-end justify-center">
							{#each [hour.gustKmh, hour.windKmh] as speed, k (k)}
								<i
									class={['speed', pale(i) ? 'opacity-20' : !k && 'opacity-35']}
									data-messy={stateOf(hour) === 'messy' || undefined}
									style:height={`${(speed / topKmh) * 100}%`}
								></i>
							{/each}
							{#if i === windiest}
								<b
									class="absolute text-xs leading-4 font-semibold"
									style:bottom={`${(hour.gustKmh / topKmh) * 100}%`}
								>
									{Math.round(hour.gustKmh)}
								</b>
							{/if}
						</div>
					{/each}
				</div>
				<div class="absolute inset-x-0 bottom-6 flex">
					{#each hours as hour, i (hour.ms)}
						{@const label = i === index || (i % 3 === 0 && Math.abs(i - index) > 1)}
						<div class="flex w-0 flex-1 items-center justify-center gap-1">
							<svg
								viewBox="-8 -8 16 16"
								class={['size-3.5 flex-none', pale(i) && 'opacity-35']}
								style:rotate={`${hour.windDeg + 180 - spot.facingDeg}deg`}
							>
								<path d="M-6 0H5M1-4.500L5.500 0 1 4.500" />
							</svg>
							{#if cell > 44 || (cell > 30 && label)}
								<span class={i === index ? 'text-sm font-bold' : 'text-xs'}>{Math.round(hour.windKmh)}</span>
							{/if}
						</div>
					{/each}
				</div>
			</div>

			<h3 class="mt-4">Tide, and temperature of the sea</h3>
			<svg {width} height={TIDE} class="mt-1 block overflow-hidden rounded-b-xl">
				<path d={tide.area} fill="var(--tide)" opacity=".14" />
				<path d={tide.line} fill="none" stroke="var(--tide)" stroke-width="2" stroke-linecap="round" />
				<rect width={hours.filter(({ ms }) => view.isOver(ms)).length * cell} height={TIDE} fill="var(--card)" opacity=".65" />
				{#each tide.turns as { kind, ms, x, y } (ms)}
					<circle cx={x} cy={y} r="4" fill="var(--tide)" stroke="var(--card)" stroke-width="2" />
					<text x={Math.min(width - 34, Math.max(34, x))} y={kind === 'High' ? y - 9 : y - 10}>{kind} {time(ms)}</text>
				{/each}
				{#each hours as { ms, waterC }, i (ms)}
					{#if labelled(ms, i)}
						<text class={['water', i === index && 'now']} x={Math.min(width - 20, Math.max(20, middle(ms)))} y={TIDE - 8}>{waterC.toFixed(1)}°</text>
					{/if}
				{/each}
				<circle cx={middle(now.ms)} cy={tide.y(now.tideM)} r="6" fill="var(--time)" stroke="var(--card)" stroke-width="2" />
			</svg>

			<div class="mt-1 flex h-6 items-center text-xs text-muted-foreground">
				{#each hours as { ms }, i (ms)}
					<span class={['flex w-0 flex-1', (i || cell > 44) && 'justify-center']}>
						{#if i === index}
							<b class="badge z-1 rounded-full bg-(--time) px-1.5 text-sm leading-6 whitespace-nowrap text-white">{view.timeText}</b>
						{:else if labelled(ms, i)}
							{time(ms)}
						{/if}
					</span>
				{/each}
			</div>
		</div>
	{/if}

	<!-- For a keyboard and a screen reader. A finger and a mouse use the chart. -->
	<input
		type="range"
		aria-label="Time"
		aria-valuetext={`${time(view.ms)}: waves of ${now.heightM.toFixed(1)} m, wind of ${Math.round(now.windKmh)} km/h, ${stateOf(now)}, gusts of ${Math.round(now.gustKmh)} km/h, sea of ${now.waterC.toFixed(1)} °C`}
		min="0"
		max={hours.length - 1}
		bind:value={() => index, (i) => view.look(view.day.hours[i])}
		onchange={() => view.settle()}
	/>
</div>

<style>
	.chart {
		--tide: oklch(0.47 0.085 225);
	}
	h3 {
		font-size: 0.8125rem;
		font-weight: 600;
		line-height: 1.25;
		color: var(--muted-foreground);
	}
	.column {
		transition: transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
	}
	/* The text stays readable over the dashed line and over the bars. */
	.value {
		z-index: 2;
		white-space: nowrap;
		line-height: 1.2;
		-webkit-text-stroke: 4px var(--card);
		paint-order: stroke fill;
	}
	.band {
		position: absolute;
		inset-block: 0;
		border-radius: 0.625rem;
		background: oklch(0.9 0.035 60);
	}
	.band.clean {
		background: oklch(0.9 0.055 190);
	}
	.band.fair {
		background: oklch(0.945 0.028 190);
	}
	.speed {
		position: absolute;
		bottom: 0;
		width: calc(100% - 6px);
		max-width: 1.25rem;
		border-radius: 3px 3px 0 0;
		background: oklch(0.52 0.085 195);
	}
	.speed[data-messy] {
		background: oklch(0.54 0.09 50);
	}
	path[d^='M-6'] {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	text {
		font-size: 0.8125rem;
		font-weight: 600;
		text-anchor: middle;
		fill: var(--foreground);
		stroke: var(--card);
		stroke-width: 4px;
		paint-order: stroke fill;
	}
	.water {
		font-size: 0.75rem;
		font-weight: 500;
		fill: oklch(0.38 0.07 225);
		stroke: none;
	}
	.water.now {
		font-size: 0.875rem;
		font-weight: 700;
		fill: var(--foreground);
	}
	input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		pointer-events: none;
	}
	.chart:has(input:focus-visible) .badge {
		outline: 3px solid var(--ring);
		outline-offset: 2px;
	}
	@media (prefers-reduced-motion: reduce) {
		.column {
			transition: none;
		}
	}
</style>
