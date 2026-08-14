<script lang="ts">
	import type { WeatherReport } from '$lib/entities/weather';
	import type { ScenePalette } from '$lib/weather/palette';
	import { EASE_ARRIVE, gsap, motionOk } from '$lib/motion/gsap';
	import { compass, fmtDay, fmtHour, fmtOffset, fmtTime } from '$lib/weather/format';
	import WeatherGlyph from './weather-glyph.svelte';

	let { report, palette }: { report: WeatherReport; palette: ScenePalette } = $props();

	const current = $derived(report.current);
	const tz = $derived(report.timezoneOffsetSeconds);
	const condition = $derived(current.description || current.kind);
	const showGusts = $derived(
		current.windGustKmh !== null && current.windGustKmh > current.windKmh + 8
	);

	let root: HTMLElement | undefined = $state();
	let tempEl: HTMLSpanElement | undefined = $state();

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

	<footer>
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
		{#if report.forecast.length > 0}
			<ol class="strip" data-rise>
				{#each report.forecast as step (step.epochMs)}
					<li>
						<span class="hour">{fmtHour(step.epochMs, tz)}</span>
						<WeatherGlyph kind={step.kind} isDay={step.isDay} size={18} />
						<span class="deg">{Math.round(step.tempC)}°</span>
						{#if step.precipitationPercent >= 25}
							<span class="pop">{step.precipitationPercent}%</span>
						{/if}
					</li>
				{/each}
			</ol>
		{/if}
	</footer>

	<p class="colophon">live from openweather · a vanillauys station</p>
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
	.clock {
		font-family: var(--font-mono);
		font-size: 0.78rem;
		letter-spacing: 0.08em;
		color: var(--ink-soft);
		margin-top: 0.55rem;
	}
	.hero {
		margin-block: auto;
		padding-block: 2rem;
	}
	.temp {
		font-family: var(--font-display);
		font-weight: 720;
		font-size: clamp(6.5rem, 21vw, 15rem);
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
	.strip {
		display: flex;
		gap: 0.5rem;
		overflow-x: auto;
		margin-top: 1.15rem;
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
		gap: 0.3rem;
		padding: 0.6rem 0.85rem;
		border-radius: 1rem;
		background: var(--chip);
		border: 1px solid var(--chip-border);
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
		min-width: 3.7rem;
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
