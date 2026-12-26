<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import WeatherGlyph from './weather-glyph.svelte';
	import { EASE_ARRIVE, gsap, motionOk } from '$lib/motion/gsap';
	import { getStation } from '$lib/state/station.svelte';
	import { curveAt, curvePath } from '$lib/weather/curve';
	import { shortSummary } from '$lib/weather/describe';
	import { fmtDayLong, fmtTime, fmtWeekdayAt } from '$lib/weather/format';
	import { sunAt, sunTimes } from '$lib/weather/sun';
	import { conditionsAt, DAY_MS, HOUR_MS, series } from '$lib/weather/timeline';

	const station = getStation();
	const narrow = new MediaQuery('max-width: 899px', false);

	const report = $derived(station.report);
	const tz = $derived(report.timezoneOffsetSeconds);
	const steps = $derived(series(report));
	const hour = (ms: number) => (ms - station.startMs) / HOUR_MS;

	const low = $derived(Math.min(...steps.map((step) => step.tempC)));
	const high = $derived(Math.max(...steps.map((step) => step.tempC)));
	/** 0 is the top of the chart, 100 is the bottom. */
	const height = (temp: number) => 26 + (1 - (temp - low) / Math.max(4, high - low)) * 42;
	const points = $derived(steps.map((step) => ({ x: hour(step.epochMs), y: height(step.tempC) })));
	const line = $derived(curvePath(points));

	const days = $derived(
		station.days.map((day, i) => {
			const inside = steps.filter((step) => step.epochMs >= day.startMs && step.epochMs < day.endMs);
			const noon = day.startMs + DAY_MS / 2;
			const { sunriseMs, sunsetMs } = sunTimes(report.place, noon, tz);
			const polarNight = sunriseMs === null && sunAt(report.place, noon).altitude < 0;
			const forecast = report.daily[i];
			const temps = inside.map((step) => step.tempC);
			return {
				...day,
				label: i === 0 ? 'Today' : fmtWeekdayAt(day.startMs, tz),
				longLabel: fmtDayLong(day.startMs, tz),
				kind: forecast?.kind ?? conditionsAt(report, noon).kind,
				maxC: forecast?.maxC ?? Math.max(...temps),
				minC: forecast?.minC ?? Math.min(...temps),
				nights: polarNight
					? [[day.startMs, day.endMs]]
					: sunriseMs === null || sunsetMs === null
						? []
						: [
								[day.startMs, sunriseMs],
								[sunsetMs, day.endMs]
							]
			};
		})
	);

	// A phone shows one day at a time. A wide screen shows all days.
	const domain = $derived.by(() => {
		if (!narrow.current) return { start: station.startMs, end: station.endMs };
		const start = Math.max(station.startMs, station.days[station.dayIndex].startMs);
		const end = Math.min(station.endMs, start + DAY_MS);
		return { start: Math.max(station.startMs, end - DAY_MS), end };
	});
	const view = $state({ start: 0, end: 0 });
	let panned = $state(false);
	const from = $derived(panned ? view.start : domain.start);
	const to = $derived(panned ? view.end : domain.end);
	$effect(() => {
		const next = { start: domain.start, end: domain.end };
		if (!panned || !motionOk()) {
			Object.assign(view, next);
			panned = true;
			return;
		}
		const tween = gsap.to(view, { ...next, duration: 0.6, ease: EASE_ARRIVE });
		return () => {
			tween.kill();
		};
	});

	const percent = (ms: number) => ((ms - from) / (to - from)) * 100;
	const beadY = $derived(curveAt(points, hour(station.ms)));
	const valueText = $derived(
		`${fmtDayLong(station.clockMs, tz)}, ${fmtTime(station.clockMs, tz)}: ${shortSummary(station.conditions)}`
	);

	let chart: HTMLDivElement;
	let slider: HTMLInputElement;
	let dragging = false;

	function lookAt(event: PointerEvent) {
		const box = chart.getBoundingClientRect();
		const share = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
		const day = station.dayIndex;
		const ms = from + share * (to - from);
		// On a phone, a drag stays inside the day on the chart.
		const limit = narrow.current ? station.days[day].endMs - 1 : station.endMs;
		station.look(Math.min(ms, Math.max(limit, from)));
	}

	function down(event: PointerEvent) {
		if (event.button !== 0) return;
		stopPlaying();
		dragging = true;
		chart.setPointerCapture(event.pointerId);
		lookAt(event);
	}

	let film: gsap.core.Tween | null = null;

	function stopPlaying() {
		film?.kill();
		film = null;
		station.playing = false;
	}

	function togglePlaying() {
		if (station.playing) {
			stopPlaying();
			return;
		}
		const start = station.ms > station.endMs - HOUR_MS ? station.startMs : station.ms;
		const head = { ms: start };
		station.playing = true;
		film = gsap.to(head, {
			ms: station.endMs,
			duration: (station.endMs - start) / HOUR_MS / 5,
			ease: 'none',
			onUpdate: () => station.look(head.ms),
			onComplete: stopPlaying
		});
	}

	function openDay(index: number) {
		stopPlaying();
		const day = station.days[index];
		station.look(index === 0 ? station.startMs : day.startMs + 13 * HOUR_MS);
	}

	// Another place starts at its present.
	$effect(() => {
		void report.place.id;
		return () => {
			stopPlaying();
			station.backToNow();
		};
	});
</script>

<section class="timeline" aria-label="Forecast for the next five days">
	<button type="button" class="play" onclick={togglePlaying}>
		<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
			{#if station.playing}
				<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
			{:else}
				<path d="M8 4.8v14.4a.8.8 0 0 0 1.2.7l11.3-7.2a.8.8 0 0 0 0-1.4L9.2 4.1A.8.8 0 0 0 8 4.8Z" />
			{/if}
		</svg>
		<span class="sr-only">{station.playing ? 'Stop the forecast film' : 'Play the forecast as a film'}</span>
	</button>

	<div class="track">
		<ul class="days">
			{#each days as day, i (day.startMs)}
				{@const left = Math.max(0, percent(day.startMs))}
				{@const right = Math.min(100, percent(day.endMs))}
				<li style:--left={`${left}%`} style:--width={`${right - left}%`}>
					<button
						type="button"
						aria-pressed={station.dayIndex === i}
						onclick={() => openDay(i)}
					>
						<span class="name">{day.label}</span>
						<span class="sr-only">{day.longLabel}, {day.kind}, high and low:</span>
						<WeatherGlyph kind={day.kind} size={20} />
						<span class="range">{Math.round(day.maxC)}° <span class="min">{Math.round(day.minC)}°</span></span>
					</button>
				</li>
			{/each}
		</ul>

		<div
			bind:this={chart}
			class="chart"
			role="presentation"
			onpointerdown={down}
			onpointermove={(event) => dragging && lookAt(event)}
			onpointerup={() => (dragging = false)}
			onpointercancel={() => (dragging = false)}
			onclick={() => slider.focus({ preventScroll: true })}
		>
			<svg
				viewBox={`${hour(from)} 0 ${(to - from) / HOUR_MS} 100`}
				preserveAspectRatio="none"
				aria-hidden="true"
			>
				{#each days as day (day.startMs)}
					{#each day.nights as [start, end] (start)}
						<rect class="night" x={hour(start)} width={(end - start) / HOUR_MS} y="0" height="100" />
					{/each}
				{/each}
				{#each report.forecast as step (step.epochMs)}
					{#if step.precipitationPercent >= 5}
						<rect
							class="rain"
							x={hour(step.epochMs) - 1.4}
							width="2.8"
							y={100 - step.precipitationPercent * 0.4}
							height={step.precipitationPercent * 0.4}
						/>
					{/if}
				{/each}
				<path d={line} vector-effect="non-scaling-stroke" />
			</svg>

			<div class="head" style:left={`${percent(station.ms)}%`} aria-hidden="true">
				<span class="bead" style:top={`${beadY}%`}></span>
				<span class="tag" class:flip={percent(station.ms) > 85} class:start={percent(station.ms) < 8}>
					{station.live ? 'Now' : `${narrow.current ? '' : `${fmtWeekdayAt(station.clockMs, tz)} `}${fmtTime(station.clockMs, tz)}`}
				</span>
			</div>
			<input
				bind:this={slider}
				type="range"
				class="sr-only"
				aria-label="Time of the forecast"
				aria-valuetext={valueText}
				min={station.startMs}
				max={station.endMs}
				step={HOUR_MS}
				value={station.ms}
				oninput={(event) => {
					stopPlaying();
					station.look(Number(event.currentTarget.value));
				}}
			/>
		</div>
		<p class="key">
			<span class="line-key">Temperature</span>
			<span class="rain-key">Chance of rain</span>
			<span class="hint">Drag to move through time</span>
		</p>
	</div>
</section>

<style>
	.timeline {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 0 1.5rem;
		align-items: center;
		color: var(--ink-lower);
		transition: color 400ms ease;
		pointer-events: auto;
	}
	.play {
		display: grid;
		place-items: center;
		width: 3.5rem;
		height: 3.5rem;
		border-radius: 50%;
		color: oklch(0.985 0.01 60);
		background: var(--accent-strong);
		cursor: pointer;
		transition: scale 200ms cubic-bezier(0.22, 1, 0.36, 1);
	}
	.play:hover {
		scale: 1.06;
	}
	.play:active {
		scale: 0.96;
	}
	.days {
		position: relative;
		height: 3rem;
	}
	.days li {
		position: absolute;
		left: var(--left);
		width: var(--width);
		top: 0;
		bottom: 0;
	}
	.days button {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: 100%;
		height: 100%;
		padding-right: 0.5rem;
		overflow: hidden;
		white-space: nowrap;
		font-size: 0.9375rem;
		font-variant-numeric: tabular-nums;
		cursor: pointer;
	}
	.name {
		font-weight: 700;
	}
	.days button[aria-pressed='true'] .name {
		text-decoration: underline;
		text-decoration-color: var(--accent);
		text-decoration-thickness: 3px;
		text-underline-offset: 0.35em;
	}
	/* A short part of a day has less space for its label. */
	@media (min-width: 900px) {
		.days li {
			container-type: inline-size;
		}
		@container (max-width: 7.75rem) {
			.range,
			.days :global(svg) {
				display: none;
			}
		}
		@container (max-width: 3rem) {
			.days button {
				visibility: hidden;
			}
		}
	}
	.min {
		opacity: 0.78;
	}
	.chart {
		position: relative;
		height: 5.5rem;
		cursor: ew-resize;
		touch-action: pan-y;
		border-block: 1px solid color-mix(in oklab, currentColor 28%, transparent);
	}
	.chart svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.chart path {
		fill: none;
		stroke: currentColor;
		stroke-width: 2.5;
	}
	.night {
		fill: currentColor;
		opacity: 0.09;
	}
	.rain {
		fill: var(--rain);
		opacity: 0.85;
	}
	.head {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 2px;
		margin-left: -1px;
		background: var(--accent);
	}
	.bead {
		position: absolute;
		left: 50%;
		width: 1.125rem;
		height: 1.125rem;
		border-radius: 50%;
		translate: -50% -50%;
		background: var(--accent);
		border: 3px solid oklch(0.985 0.01 60);
	}
	.chart:has(input:focus-visible) .bead {
		outline: 3px solid currentColor;
		outline-offset: 3px;
	}
	.tag {
		position: absolute;
		bottom: 0.375rem;
		left: 0.5rem;
		padding: 0.125rem 0.5rem;
		border-radius: 0.375rem;
		font-size: 0.8125rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
		color: oklch(0.985 0.01 60);
		background: var(--accent-strong);
	}
	.tag.flip {
		left: auto;
		right: 0.5rem;
	}
	.key {
		display: flex;
		flex-wrap: wrap;
		gap: 0 1.25rem;
		margin-top: 0.5rem;
		font-size: 0.8125rem;
	}
	.line-key::before,
	.rain-key::before {
		content: '';
		display: inline-block;
		margin-right: 0.5rem;
		vertical-align: middle;
		width: 1.125rem;
		height: 2.5px;
		background: currentColor;
	}
	.rain-key::before {
		width: 0.625rem;
		height: 0.75rem;
		background: var(--rain);
	}
	.hint {
		margin-left: auto;
	}
	/* On a phone, the days use the full width and the film button stands beside the chart. */
	@media (max-width: 899px) {
		.timeline {
			gap: 0 0.875rem;
			grid-template-areas:
				'days days'
				'play chart'
				'key key';
		}
		.track {
			display: contents;
		}
		.play {
			grid-area: play;
			width: 3.25rem;
			height: 3.25rem;
		}
		.key {
			grid-area: key;
		}
		.days {
			grid-area: days;
			display: flex;
			height: auto;
			margin-bottom: 0.25rem;
		}
		.days li {
			position: static;
			flex: 1 1 0;
			width: auto;
			min-width: 0;
		}
		.days button {
			flex-direction: column;
			gap: 0.25rem;
			padding: 0.375rem 0;
			font-size: 0.8125rem;
			min-height: 4rem;
		}
		.chart {
			grid-area: chart;
			height: 4.75rem;
		}
		.hint {
			display: none;
		}
	}
</style>
