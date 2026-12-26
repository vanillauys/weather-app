<script lang="ts">
	import { onMount } from 'svelte';
	import Outlook from './outlook.svelte';
	import PlacePicker from './place-picker.svelte';
	import Readout from './readout.svelte';
	import StageCanvas from './stage-canvas.svelte';
	import Timeline from './timeline.svelte';
	import type { WeatherReport } from '$lib/entities/weather';
	import { motionOk } from '$lib/motion/gsap';
	import { setStation, Station } from '$lib/state/station.svelte';
	import { placeLabel } from '$lib/weather/describe';
	import { compass, fmtTime } from '$lib/weather/format';

	let { report }: { report: WeatherReport } = $props();

	const station = setStation(new Station(() => report));

	const MOTION_KEY = 'weather.motion';
	let heading = $state(0);
	let supported = $state(true);
	let stage: StageCanvas;

	onMount(() => {
		station.moving = motionOk() && localStorage.getItem(MOTION_KEY) !== 'off';
	});

	function toggleMotion() {
		station.moving = !station.moving;
		localStorage.setItem(MOTION_KEY, station.moving ? 'on' : 'off');
	}
</script>

<main class="app" data-tone={station.css.tone} style={station.css.style}>
	<a class="skip" href="#week">Skip to the week ahead</a>
	<StageCanvas bind:this={stage} bind:heading bind:supported />
	<div class="page">
		<div class="hero">
			<div class="top">
				<PlacePicker />
				<div class="controls" hidden={!supported}>
					<button type="button" onclick={() => stage.turn(45)}>
						<svg viewBox="-12 -12 24 24" width="24" height="24" aria-hidden="true">
							<g style:transform={`rotate(${-heading}deg)`}>
								<path d="M0-10L4.5 0H-4.5Z" fill="var(--accent)" />
								<path d="M0 10L4.5 0H-4.5Z" fill="currentColor" opacity="0.55" />
							</g>
						</svg>
						<span class="sr-only">Turn the model.</span>
						<span class="text">Facing {compass(heading)}</span>
					</button>
					<button type="button" onclick={toggleMotion} aria-pressed={!station.moving}>
						<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
							<path
								d="M3 9h10a3 3 0 1 0-2.8-4M3 13h15a3 3 0 1 1-2.8 4M3 17h7"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
							/>
							{#if !station.moving}
								<path d="M4 21L20 3" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
							{/if}
						</svg>
						<span class="text">Still scene</span>
					</button>
				</div>
			</div>
			<Readout />
			<div class="bottom"><Timeline /></div>
		</div>

		<div class="sheet" id="week" tabindex="-1">
			<Outlook />
			<footer>
				<p>
					{placeLabel(report.place)}, updated at {fmtTime(
						station.startMs,
						report.timezoneOffsetSeconds
					)} local time.
				</p>
				<p>
					Weather by <a href="https://openweathermap.org/">OpenWeather</a>. Week ahead by
					<a href="https://open-meteo.com/">Open-Meteo</a>. Places by
					<a href="https://www.geonames.org/">GeoNames</a>. Land by
					<a href="https://registry.opendata.aws/terrain-tiles/">Terrain Tiles on AWS</a>.
				</p>
				<p>
					For agents: <a href="/llms.txt">llms.txt</a>,
					<a href={`/${report.place.slug}.md`}>this page as Markdown</a>,
					<a href="/openapi.json">API</a>.
				</p>
			</footer>
		</div>
	</div>
</main>

<style>
	.app {
		position: relative;
		isolation: isolate;
		background: var(--sky-mid);
	}
	.skip {
		position: fixed;
		z-index: 10;
		left: 1rem;
		top: 1rem;
		padding: 0.75rem 1rem;
		border-radius: 0.5rem;
		font-weight: 650;
		color: var(--panel-ink);
		background: var(--panel);
		translate: 0 -6rem;
	}
	.skip:focus-visible {
		translate: 0 0;
	}
	/* The empty parts of the page let a drag through to the model. */
	.page {
		position: relative;
		pointer-events: none;
	}
	.hero {
		display: flex;
		flex-direction: column;
		min-height: 100svh;
		padding: max(1.5rem, env(safe-area-inset-top)) clamp(1.25rem, 4vw, 3.5rem)
			max(1.25rem, env(safe-area-inset-bottom));
	}
	.top {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 1rem;
	}
	.controls {
		display: flex;
		flex: none;
		gap: 0.25rem;
		color: var(--ink-upper);
		transition: color 400ms ease;
	}
	.controls[hidden] {
		display: none;
	}
	.controls button {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		min-width: 3rem;
		min-height: 3rem;
		padding: 0 0.75rem;
		border-radius: 0.875rem;
		font-weight: 600;
		pointer-events: auto;
		cursor: pointer;
	}
	.controls button:hover,
	.controls button[aria-pressed='true'] {
		background: color-mix(in oklab, currentColor 14%, transparent);
	}
	.bottom {
		position: relative;
		margin-top: auto;
	}
	.sheet {
		position: relative;
		margin-left: auto;
		width: min(52rem, 52%);
		min-height: 100svh;
		padding: clamp(2rem, 5vw, 4.5rem) clamp(1.25rem, 4vw, 4.5rem) 3rem;
		pointer-events: auto;
		color: var(--panel-ink);
		background: var(--panel);
		outline: none;
		transition:
			color 400ms ease,
			background-color 400ms ease;
	}
	footer {
		display: grid;
		gap: 0.5rem;
		margin-top: 3.5rem;
		padding-top: 1.25rem;
		border-top: 1px solid var(--panel-line);
		font-size: 0.9375rem;
		max-width: 65ch;
	}
	footer a {
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}
	@media (max-width: 899px) {
		.sheet {
			width: 100%;
			margin-top: 1.5rem;
		}
		.controls button {
			padding: 0;
		}
		.controls .text {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
	}
</style>
