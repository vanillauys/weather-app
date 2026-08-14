<script lang="ts">
	import type { DailyForecast, WeatherReport } from '$lib/entities/weather';
	import type { ScenePalette } from '$lib/weather/palette';
	import { EASE_ARRIVE, gsap, motionOk } from '$lib/motion/gsap';
	import { compass, fmtDay, fmtHour, fmtOffset, fmtTime, fmtWeekday } from '$lib/weather/format';
	import WeatherGlyph from './weather-glyph.svelte';

	let {
		report,
		palette,
		dockHeight = $bindable(0)
	}: { report: WeatherReport; palette: ScenePalette; dockHeight?: number } = $props();

	const current = $derived(report.current);
	const tz = $derived(report.timezoneOffsetSeconds);
	const condition = $derived(current.description || current.kind);
	const showGusts = $derived(
		current.windGustKmh !== null && current.windGustKmh > current.windKmh + 8
	);

	// The forecast dock: hours from OpenWeather, the week from Open-Meteo.
	let view: 'hours' | 'week' = $state('hours');
	const daily = $derived(report.daily);
	const weekMin = $derived(daily.length > 0 ? Math.min(...daily.map((d) => d.minC)) : 0);
	const weekMax = $derived(daily.length > 0 ? Math.max(...daily.map((d) => d.maxC)) : 1);
	const weekSpan = $derived(Math.max(1, weekMax - weekMin));

	function rangeStyle(day: DailyForecast): string {
		const left = ((day.minC - weekMin) / weekSpan) * 100;
		const width = Math.max(8, ((day.maxC - day.minC) / weekSpan) * 100);
		return `left:${left.toFixed(1)}%;width:${width.toFixed(1)}%`;
	}

	let root: HTMLElement | undefined = $state();
	let tempEl: HTMLSpanElement | undefined = $state();
	let stripEl: HTMLOListElement | undefined = $state();

	// Entrance: the readout assembles from below and the numeral counts up.
	$effect(() => {
		const targetTemp = Math.round(current.tempC);
		if (!root || !motionOk()) return;
		const ctx = gsap.context(() => {
			gsap.from('[data-rise]', {
				y: 28,
				opacity: 0,
				duration: 0.9,
				ease: EASE_ARRIVE,
				stagger: 0.08,
				delay: 0.2
			});
			if (tempEl) {
				const numeral = tempEl;
				const proxy = { value: targetTemp - 12 };
				gsap.to(proxy, {
					value: targetTemp,
					duration: 1.3,
					ease: 'power3.out',
					delay: 0.25,
					onUpdate: () => {
						numeral.textContent = `${Math.round(proxy.value)}`;
					}
				});
			}
		}, root);
		return () => ctx.revert();
	});

	// The strip re-enters whenever the view flips: chips rise in sequence
	// and the week range bars draw from the left.
	$effect(() => {
		void view;
		const el = stripEl;
		if (!el || !motionOk()) return;
		const ctx = gsap.context(() => {
			gsap.from('li', { y: 16, opacity: 0, duration: 0.65, ease: EASE_ARRIVE, stagger: 0.045 });
			gsap.from('.range i', {
				scaleX: 0,
				transformOrigin: '0% 50%',
				duration: 0.8,
				ease: EASE_ARRIVE,
				stagger: 0.05,
				delay: 0.15
			});
		}, el);
		return () => ctx.revert();
	});
</script>

<div
	bind:this={root}
	class="readout"
	style={`--ink:${palette.ink};--ink-soft:${palette.inkSoft};--chip:${palette.chip};--chip-border:${palette.chipBorder}`}
>
	<header data-rise>
		<p class="eyebrow">vanillauys weather station</p>
		<h1>{report.location.label}</h1>
		<p class="clock">
			{fmtDay(report.fetchedAtEpochMs, tz)} · {fmtTime(report.fetchedAtEpochMs, tz)}
			{fmtOffset(tz)}
		</p>
	</header>

	<div class="hero" data-rise>
		<p class="temp"><span bind:this={tempEl}>{Math.round(current.tempC)}</span><sup>°C</sup></p>
		<p class="condition">{condition}</p>
		<p class="feels">
			feels like {Math.round(current.feelsLikeC)}° · high {Math.round(current.maxC)}° · low
			{Math.round(current.minC)}°
		</p>
	</div>

	<footer bind:clientHeight={dockHeight}>
		<ul class="stats" data-rise>
			<li><span>wind</span><strong>{Math.round(current.windKmh)} km/h {compass(current.windDeg)}</strong></li>
			{#if showGusts && current.windGustKmh !== null}
				<li><span>gusts</span><strong>{Math.round(current.windGustKmh)} km/h</strong></li>
			{/if}
			<li><span>humidity</span><strong>{current.humidityPercent}%</strong></li>
			<li><span>cloud</span><strong>{current.cloudPercent}%</strong></li>
			<li><span>sunrise</span><strong>{fmtTime(current.sunriseEpochMs, tz)}</strong></li>
			<li><span>sunset</span><strong>{fmtTime(current.sunsetEpochMs, tz)}</strong></li>
		</ul>

		{#if daily.length > 0}
			<div class="tabs" data-rise role="tablist" aria-label="Forecast range" class:week={view === 'week'}>
				<span class="tab-thumb" aria-hidden="true"></span>
				<button
					type="button"
					role="tab"
					class="tab"
					aria-selected={view === 'hours'}
					class:active={view === 'hours'}
					onclick={() => (view = 'hours')}
				>24h</button>
				<button
					type="button"
					role="tab"
					class="tab"
					aria-selected={view === 'week'}
					class:active={view === 'week'}
					onclick={() => (view = 'week')}
				>7 days</button>
			</div>
		{/if}

		{#if view === 'week' && daily.length > 0}
			<ol bind:this={stripEl} class="strip week">
					{#each daily as day, i (day.epochMs)}
						<li>
							<span class="hour">{i === 0 ? 'today' : fmtWeekday(day.epochMs)}</span>
							<WeatherGlyph kind={day.kind} isDay={true} size={18} />
							<span class="pair">
								<span class="deg">{Math.round(day.maxC)}°</span>
								<span class="lo">{Math.round(day.minC)}°</span>
							</span>
							<span class="range"><i style={rangeStyle(day)}></i></span>
							<!-- Always present, so every chip keeps the same height. -->
							<span class="pop">{day.precipitationPercent >= 30 ? `${day.precipitationPercent}%` : ' '}</span>
						</li>
				{/each}
			</ol>
		{:else if report.forecast.length > 0}
			<ol bind:this={stripEl} class="strip">
					{#each report.forecast as step (step.epochMs)}
						<li>
							<span class="hour">{fmtHour(step.epochMs, tz)}</span>
							<WeatherGlyph kind={step.kind} isDay={step.isDay} size={18} />
							<span class="deg">{Math.round(step.tempC)}°</span>
							<span class="pop">{step.precipitationPercent >= 25 ? `${step.precipitationPercent}%` : ' '}</span>
						</li>
					{/each}
			</ol>
		{/if}
	</footer>

	<p class="colophon">openweather · open-meteo · a vanillauys station</p>
</div>

<style>
	.readout {
		position: relative;
		z-index: 10;
		min-height: 100svh;
		display: flex;
		flex-direction: column;
		padding: calc(env(safe-area-inset-top) + 5.2rem) clamp(1.25rem, 5vw, 4rem)
			clamp(1.1rem, 3.5vh, 2.4rem);
		color: var(--ink);
		text-shadow: 0 1px 22px oklch(0.1 0.02 260 / 0.1);
	}
	.eyebrow {
		font-family: var(--font-mono);
		font-size: 0.68rem;
		letter-spacing: 0.34em;
		text-transform: uppercase;
		color: var(--ink-soft);
	}
	h1 {
		font-family: var(--font-display);
		font-weight: 640;
		font-size: clamp(1.9rem, 4.5vw, 3.2rem);
		line-height: 1;
		letter-spacing: 0.01em;
		text-transform: uppercase;
		margin-top: 0.45rem;
	}
	@media (max-width: 720px) {
		h1 {
			/* Keep the title clear of the moon in the upper right. */
			max-width: 12ch;
		}
	}
	.clock {
		font-family: var(--font-mono);
		font-size: 0.78rem;
		letter-spacing: 0.08em;
		color: var(--ink-soft);
		margin-top: 0.55rem;
	}
	.hero {
		margin-block: auto;
		padding-block: 1.4rem;
	}
	.temp {
		font-family: var(--font-display);
		font-weight: 720;
		font-size: clamp(6rem, 19vw, 14rem);
		line-height: 0.86;
		letter-spacing: -0.01em;
	}
	.temp sup {
		font-size: 0.22em;
		font-weight: 500;
		margin-left: 0.08em;
		color: var(--ink-soft);
	}
	.condition {
		font-size: clamp(1.15rem, 2.2vw, 1.5rem);
		font-weight: 560;
		margin-top: 0.9rem;
	}
	.feels {
		font-family: var(--font-mono);
		font-size: 0.8rem;
		letter-spacing: 0.06em;
		color: var(--ink-soft);
		margin-top: 0.5rem;
	}

	.stats {
		display: flex;
		flex-wrap: wrap;
		gap: 0.55rem 1.7rem;
		font-family: var(--font-mono);
		font-size: 0.78rem;
		list-style: none;
		padding: 0;
	}
	.stats span {
		display: block;
		font-size: 0.6rem;
		letter-spacing: 0.16em;
		text-transform: uppercase;
		color: var(--ink-soft);
		margin-bottom: 0.12rem;
	}
	.stats strong {
		font-weight: 500;
	}
	@media (max-width: 720px) {
		.stats {
			display: grid;
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 0.7rem 1rem;
		}
	}

	.tabs {
		position: relative;
		display: inline-flex;
		width: fit-content;
		margin-top: 1.05rem;
		padding: 3px;
		border-radius: 999px;
		background: var(--chip);
		border: 1px solid var(--chip-border);
	}
	.tab {
		position: relative;
		z-index: 1;
		width: 4.6rem;
		padding: 0.42rem 0;
		border: none;
		background: none;
		border-radius: 999px;
		text-align: center;
		font-family: var(--font-mono);
		font-size: 0.64rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--ink-soft);
		cursor: pointer;
		transition: color 160ms ease;
	}
	.tab.active {
		color: var(--ink);
	}
	.tab-thumb {
		position: absolute;
		top: 3px;
		bottom: 3px;
		left: 3px;
		width: 4.6rem;
		border-radius: 999px;
		background: color-mix(in oklab, var(--ink) 16%, transparent);
		transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
	}
	.tabs.week .tab-thumb {
		transform: translateX(4.6rem);
	}

	.strip {
		display: flex;
		gap: 0.5rem;
		overflow-x: auto;
		margin-top: 0.7rem;
		padding: 0 0 0.25rem 0;
		scrollbar-width: none;
		list-style: none;
	}
	.strip::-webkit-scrollbar {
		display: none;
	}
	.strip li {
		display: grid;
		justify-items: center;
		align-content: start;
		gap: 0.3rem;
		padding: 0.6rem 0.85rem;
		border-radius: 1rem;
		background: var(--chip);
		border: 1px solid var(--chip-border);
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
		min-width: 3.7rem;
	}
	.strip.week li {
		min-width: 4.6rem;
	}
	.hour {
		font-family: var(--font-mono);
		font-size: 0.62rem;
		letter-spacing: 0.1em;
		color: var(--ink-soft);
	}
	.deg {
		font-weight: 600;
		font-size: 0.9rem;
	}
	.pair {
		display: flex;
		align-items: baseline;
		gap: 0.35rem;
	}
	.lo {
		font-weight: 500;
		font-size: 0.78rem;
		color: var(--ink-soft);
	}
	.range {
		position: relative;
		width: 100%;
		height: 3px;
		margin-top: 0.15rem;
		border-radius: 2px;
		background: color-mix(in oklab, var(--ink) 14%, transparent);
		overflow: hidden;
	}
	.range i {
		position: absolute;
		top: 0;
		bottom: 0;
		border-radius: 2px;
		background: linear-gradient(to right, var(--ink-soft), var(--ink));
	}
	.pop {
		font-family: var(--font-mono);
		font-size: 0.6rem;
		color: var(--ink-soft);
	}

	.colophon {
		position: absolute;
		right: clamp(1.25rem, 5vw, 4rem);
		bottom: 0.65rem;
		font-family: var(--font-mono);
		font-size: 0.6rem;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: var(--ink-soft);
	}
	@media (max-width: 720px) {
		.colophon {
			display: none;
		}
	}
</style>
