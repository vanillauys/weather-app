<script lang="ts">
	import { pushState } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount, tick } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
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
	const narrow = new MediaQuery('max-width: 899px', false);
	let heading = $state(0);
	let above = $state(false);
	let touched = $state(false);
	let supported = $state(true);
	let room = $state<HTMLElement>();
	let exploreButton = $state<HTMLButtonElement>();
	let closeButton = $state<HTMLButtonElement>();
	let stage: StageCanvas;

	const exploring = $derived(narrow.current && page.state.exploring === true);

	onMount(() => {
		station.moving = motionOk() && localStorage.getItem(MOTION_KEY) !== 'off';
	});

	function toggleMotion() {
		station.moving = !station.moving;
		localStorage.setItem(MOTION_KEY, station.moving ? 'on' : 'off');
	}

	/** Open the map on the full screen of a phone. The Back button closes it. */
	async function explore() {
		if (!narrow.current || exploring) return;
		window.scrollTo({ top: 0, behavior: 'instant' });
		pushState('', { exploring: true });
		await tick();
		closeButton?.focus({ preventScroll: true });
	}

	async function closeMap() {
		history.back();
		await new Promise((done) => window.addEventListener('popstate', done, { once: true }));
		await tick();
		exploreButton?.focus({ preventScroll: true });
	}

	function lookFromOtherSide() {
		// The letter N of the map needs the place of the hint.
		touched = true;
		stage.lookFromAbove(!above);
	}

	function escape(event: KeyboardEvent) {
		if (event.key === 'Escape' && exploring && !document.querySelector('dialog[open]')) closeMap();
	}
</script>

<svelte:window onkeydown={escape} />

{#snippet compassNeedle()}
	<svg viewBox="-12 -12 24 24" width="24" height="24" aria-hidden="true">
		<g style:transform={`rotate(${-heading}deg)`}>
			<path d="M0-10L4.5 0H-4.5Z" fill="var(--accent)" />
			<path d="M0 10L4.5 0H-4.5Z" fill="currentColor" opacity="0.55" />
		</g>
	</svg>
{/snippet}

<main class="app" class:exploring data-tone={station.css.tone} style={station.css.style}>
	<a class="skip" href="#week">Skip to the week ahead</a>
	<div class="page">
		<div class="hero">
			<StageCanvas
				bind:this={stage}
				bind:heading
				bind:above
				bind:touched
				bind:supported
				{room}
				narrow={narrow.current}
				{exploring}
				onexplore={explore}
			/>
			<div class="top">
				<PlacePicker />
				{#if exploring}
					<button type="button" class="close-map" bind:this={closeButton} onclick={closeMap}>
						Close map
					</button>
				{:else}
					<div class="controls">
						<a href="/surf">
							<svg viewBox="-3 -8 74 56" width="26" height="24" aria-hidden="true">
								<path
									d="M1 40C17 39 29 33 29 23 29 15 22 11 15 14 10 16 8 20 7 25 3 12 13 1 29 1 46 1 47 28 67 40Z"
									fill="none"
									stroke="currentColor"
									stroke-width="5.5"
									stroke-linejoin="round"
								/>
							</svg>
							<!-- On a phone, a long name of a place needs the space of this word. -->
							<span class={['max-[24rem]:sr-only', report.place.name.length > 10 && 'text']}>Surf</span>
						</a>
						{#if supported}
							<button type="button" class="turn" onclick={() => stage.turn(45)}>
								{@render compassNeedle()}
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
						{/if}
					</div>
				{/if}
			</div>
			<Readout compact={exploring} />
			<!-- On a phone, the model fills this free part. -->
			<div class="room" bind:this={room}>
				{#if exploring}
					<p class="hint" class:touched>Drag to turn and tilt. Pinch to zoom.</p>
					<div class="map-controls" role="group" aria-label="Map">
						<button type="button" onclick={() => stage.zoom(1.6)}>
							<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
								<path d="M12 5v14M5 12h14" />
							</svg>
							<span class="sr-only">Zoom in</span>
						</button>
						<button type="button" onclick={() => stage.zoom(1 / 1.6)}>
							<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
								<path d="M5 12h14" />
							</svg>
							<span class="sr-only">Zoom out</span>
						</button>
						<button type="button" onclick={() => stage.turn(45)}>
							{@render compassNeedle()}
							<span class="sr-only">Turn the model. Facing {compass(heading)}</span>
						</button>
						<button type="button" onclick={lookFromOtherSide}>
							{above ? '3D' : '2D'}
							<span class="sr-only">{above ? 'view from the side' : 'view from above'}</span>
						</button>
					</div>
				{:else if supported}
					<button type="button" class="explore" bind:this={exploreButton} onclick={explore}>
						<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
							<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" />
						</svg>
						Open map
					</button>
				{/if}
			</div>
			<div class="bottom"><Timeline /></div>
		</div>

		<div class="sheet" id="week" tabindex="-1" hidden={exploring}>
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
					<a href="https://www.geonames.org/">GeoNames</a> and
					<a href="https://en.wikipedia.org/">Wikipedia</a>. Land by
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
		--gutter: clamp(1.25rem, 4vw, 3.5rem);
		min-height: 100svh;
		padding: max(1.5rem, env(safe-area-inset-top)) var(--gutter)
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
	.controls :is(a, button) {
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
	.controls :is(a, button):hover,
	.controls button[aria-pressed='true'] {
		background: color-mix(in oklab, currentColor 14%, transparent);
	}
	.room {
		display: none;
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
		.hero {
			--floor: max(0.75rem, env(safe-area-inset-bottom));
			position: relative;
			padding-top: max(0.75rem, env(safe-area-inset-top));
			padding-bottom: var(--floor);
		}
		.top {
			margin-bottom: 0.5rem;
		}
		.sheet {
			width: 100%;
		}
		.sheet[hidden] {
			display: none;
		}
		.exploring .hero {
			height: 100dvh;
			min-height: 0;
		}
		/* The land can fill the screen. The text keeps a calm ground behind it. */
		.exploring .hero::after {
			content: '';
			position: absolute;
			z-index: -1;
			inset: 0 0 auto;
			height: 11rem;
			background: linear-gradient(to bottom, var(--sky-top) 55%, transparent);
			pointer-events: none;
		}
		.exploring .bottom {
			--ink-lower: var(--panel-ink);
			margin: 0 calc(-1 * var(--gutter)) calc(-1 * var(--floor));
			padding: 0.5rem var(--gutter) var(--floor);
			background: var(--panel);
			transition: background-color 400ms ease;
		}
		.controls button {
			padding: 0;
		}
		/* The map has its own compass, near the thumb. */
		.controls .turn {
			display: none;
		}
		.controls .text {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
		.room {
			position: relative;
			display: block;
			flex: 1 1 auto;
			min-height: 13rem;
		}
		.exploring .room {
			min-height: 0;
			margin-bottom: 0.5rem;
		}
		.close-map,
		.explore,
		.map-controls {
			pointer-events: auto;
			font-weight: 650;
			color: var(--panel-ink);
			background: var(--panel);
			transition:
				color 400ms ease,
				background-color 400ms ease;
		}
		.close-map,
		.explore {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			min-height: 3rem;
			padding: 0 1rem;
			border-radius: 0.875rem;
			white-space: nowrap;
			cursor: pointer;
		}
		.explore {
			position: absolute;
			right: 0;
			bottom: 0;
		}
		.room svg path:not([fill]) {
			fill: none;
			stroke: currentColor;
			stroke-width: 2.2;
			stroke-linecap: round;
			stroke-linejoin: round;
		}
		.map-controls {
			position: absolute;
			right: 0;
			bottom: 0.5rem;
			display: grid;
			border-radius: 0.875rem;
			overflow: hidden;
		}
		.map-controls button {
			display: grid;
			place-items: center;
			width: 3rem;
			height: 3rem;
			cursor: pointer;
		}
		.map-controls button + button {
			border-top: 1px solid var(--panel-line);
		}
		.map-controls button:active,
		.close-map:active,
		.explore:active {
			background: var(--panel-hover);
		}
		.map-controls button:focus-visible {
			outline-offset: -3px;
		}
		.hint {
			position: absolute;
			left: 0;
			top: 0.25rem;
			font-size: 0.9375rem;
			color: var(--ink-upper);
			transition: opacity 300ms ease;
		}
		.hint.touched {
			opacity: 0;
		}
	}
	/* A phone in landscape is too short for the map and the timeline together. */
	@media (max-width: 899px) and (max-height: 500px) {
		.exploring .bottom {
			display: none;
		}
	}
</style>
