<script lang="ts">
	import WeatherGlyph from './weather-glyph.svelte';
	import type { DailyForecast } from '$lib/entities/weather';
	import { getStation } from '$lib/state/station.svelte';
	import { airName, sentenceCase, visibility, windSentence } from '$lib/weather/describe';
	import { compass, fmtDayLong, fmtTime, fmtWeekday } from '$lib/weather/format';
	import { moonPhase, moonTimes, sunTimes } from '$lib/weather/sun';

	const station = getStation();
	const report = $derived(station.report);
	const conditions = $derived(station.conditions);
	const tz = $derived(report.timezoneOffsetSeconds);
	const sun = $derived(sunTimes(report.place, station.ms, tz));
	const moon = $derived(moonPhase(station.ms));
	const moonPath = $derived.by(() => {
		const { moonriseMs, moonsetMs } = moonTimes(report.place, station.ms, tz);
		const events = [
			{ name: 'rises', ms: moonriseMs },
			{ name: 'sets', ms: moonsetMs }
		];
		return events
			.flatMap(({ name, ms }) => (ms === null ? [] : { name, ms }))
			.sort((a, b) => a.ms - b.ms)
			.map(({ name, ms }) => `, ${name} at ${fmtTime(ms, tz)}`)
			.join('');
	});

	const low = $derived(Math.min(...report.daily.map((day) => day.minC)));
	const high = $derived(Math.max(...report.daily.map((day) => day.maxC)));

	function bar(day: DailyForecast): string {
		const span = Math.max(1, high - low);
		return `left:${((day.minC - low) / span) * 100}%;right:${((high - day.maxC) / span) * 100}%`;
	}

	const KIND_NAMES: Record<DailyForecast['kind'], string> = {
		clear: 'Clear',
		partly: 'Partly cloudy',
		clouds: 'Cloudy',
		fog: 'Fog',
		drizzle: 'Drizzle',
		rain: 'Rain',
		snow: 'Snow',
		thunder: 'Thunderstorms'
	};

	function dayLength(): string {
		if (sun.sunriseMs === null || sun.sunsetMs === null) return '';
		const minutes = Math.round((sun.sunsetMs - sun.sunriseMs) / 60_000);
		return `${Math.floor(minutes / 60)} h ${minutes % 60} min of daylight`;
	}
</script>

<div class="outlook">
	{#if report.daily.length > 0}
		<section aria-labelledby="week-title">
			<h2 id="week-title">The week ahead</h2>
			<ol>
				{#each report.daily as day, i (day.epochMs)}
					<li>
						<span class="day">{i === 0 ? 'Today' : fmtWeekday(day.epochMs)}</span>
						<span class="kind"><WeatherGlyph kind={day.kind} size={24} /> {KIND_NAMES[day.kind]}</span>
						<span class="chance">
							{#if day.precipitationPercent >= 5}
								{day.precipitationPercent}%<span class="sr-only"> chance of rain</span>
							{/if}
						</span>
						<span class="temps">
							<span><span class="sr-only">Low </span>{Math.round(day.minC)}°</span>
							<span class="bar" aria-hidden="true"><i style={bar(day)}></i></span>
							<strong><span class="sr-only">High </span>{Math.round(day.maxC)}°</strong>
						</span>
					</li>
				{/each}
			</ol>
		</section>
	{/if}

	<section aria-labelledby="detail-title">
		<h2 id="detail-title">
			{station.live ? 'Right now' : `${fmtDayLong(station.clockMs, tz)}, ${fmtTime(station.clockMs, tz)}`}
		</h2>
		<dl>
			<div class="wide">
				<dt>Wind</dt>
				<dd>
					<svg class="vane" viewBox="-24 -24 48 48" width="56" height="56" aria-hidden="true">
						<circle r="21" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.5" />
						<g style:transform={`rotate(${conditions.windDeg}deg)`}>
							<path d="M0 17L-7 -13L0 -8L7 -13Z" fill="var(--accent)" />
						</g>
					</svg>
					<span>
						<b>{Math.round(conditions.windKmh)} km/h {compass(conditions.windDeg)}</b>
						{windSentence(conditions)}
					</span>
				</dd>
			</div>
			<div>
				<dt>Humidity</dt>
				<dd><b>{Math.round(conditions.humidityPercent)}%</b></dd>
			</div>
			<div>
				<dt>Cloud cover</dt>
				<dd><b>{Math.round(conditions.cloudPercent)}%</b></dd>
			</div>
			<div>
				<dt>Pressure</dt>
				<dd><b>{Math.round(conditions.pressureHpa)} hPa</b></dd>
			</div>
			{#if conditions.visibilityKm !== null}
				<div>
					<dt>Visibility</dt>
					<dd><b>{visibility(conditions.visibilityKm)}</b></dd>
				</div>
			{/if}
			<div>
				<dt>Sun</dt>
				<dd>
					{#if sun.sunriseMs !== null && sun.sunsetMs !== null}
						<b>{fmtTime(sun.sunriseMs, tz)} to {fmtTime(sun.sunsetMs, tz)}</b>
						{dayLength()}
					{:else}
						<b>{station.sun.altitude > 0 ? 'Up all day' : 'Down all day'}</b>
					{/if}
				</dd>
			</div>
			<div>
				<dt>Moon</dt>
				<dd><b>{moon.name}</b> {moon.litPercent}% lit{moonPath}</dd>
			</div>
			{#if report.air}
				<div>
					<dt>Air quality now</dt>
					<dd><b>{airName(report.air)}</b> PM2.5: {report.air.pm25.toFixed(0)} µg/m³</dd>
				</div>
			{/if}
			{#if conditions.rainMmPerHour + conditions.snowMmPerHour > 0.05}
				<div>
					<dt>{sentenceCase(conditions.snowMmPerHour > 0 ? 'snow' : 'rain')}</dt>
					<dd><b>{(conditions.rainMmPerHour + conditions.snowMmPerHour).toFixed(1)} mm/h</b></dd>
				</div>
			{/if}
		</dl>
	</section>
</div>

<style>
	.outlook {
		display: grid;
		gap: 3.5rem;
	}
	h2 {
		font-family: var(--font-display);
		font-weight: 700;
		font-size: clamp(1.75rem, 1.4rem + 1.4vw, 2.5rem);
		line-height: 1.1;
		margin-bottom: 1rem;
	}
	li {
		display: grid;
		grid-template-columns: 4rem minmax(0, 1fr) 3.25rem minmax(9rem, 14rem);
		align-items: center;
		gap: 0.75rem;
		min-height: 3.5rem;
		border-top: 1px solid var(--panel-line);
		font-size: 1.0625rem;
		font-variant-numeric: tabular-nums;
	}
	.day {
		font-weight: 700;
	}
	.kind {
		display: flex;
		align-items: center;
		gap: 0.625rem;
	}
	.chance {
		text-align: right;
		font-weight: 650;
		color: var(--panel-rain);
	}
	.temps {
		display: grid;
		grid-template-columns: 2.25rem 1fr 2.25rem;
		align-items: center;
		gap: 0.5rem;
		text-align: right;
	}
	.temps strong {
		text-align: left;
	}
	.bar {
		position: relative;
		height: 0.5rem;
		border-radius: 0.25rem;
		background: var(--panel-line);
	}
	.bar i {
		position: absolute;
		top: 0;
		bottom: 0;
		border-radius: 0.25rem;
		background: var(--accent);
	}
	dl {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
		column-gap: 2rem;
	}
	dl > div {
		padding: 0.875rem 0 1.125rem;
		border-top: 1px solid var(--panel-line);
	}
	.wide {
		grid-column: 1 / -1;
	}
	.wide dd {
		display: flex;
		align-items: center;
		gap: 1rem;
	}
	dt {
		font-size: 0.9375rem;
		color: var(--panel-soft);
		margin-bottom: 0.125rem;
	}
	dd b {
		display: block;
		font-family: var(--font-display);
		font-weight: 650;
		font-size: 1.375rem;
		line-height: 1.25;
	}
	.vane {
		flex: none;
	}
	.vane g {
		transition: transform 500ms cubic-bezier(0.22, 1, 0.36, 1);
	}
	@media (max-width: 560px) {
		li {
			grid-template-columns: 3.25rem 1.5rem 2.75rem minmax(0, 1fr);
		}
		.kind {
			font-size: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.vane g {
			transition: none;
		}
	}
</style>
