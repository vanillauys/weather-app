<script lang="ts">
	import { beforeNavigate } from '$app/navigation';
	import { onMount } from 'svelte';
	import { motionOk } from '$lib/motion/gsap';
	import { readRelief } from '$lib/places/terrain-format';
	import type { Stage } from '$lib/stage/stage';
	import { getStation } from '$lib/state/station.svelte';
	import { placeLabel, shortSummary, windSentence } from '$lib/weather/describe';

	let {
		heading = $bindable(0),
		supported = $bindable(true)
	}: { heading?: number; supported?: boolean } = $props();

	const station = getStation();
	const description = $derived(
		`3D relief model of the land around ${placeLabel(station.report.place)}. ${shortSummary(station.conditions)}. ${windSentence(station.conditions)}`
	);

	let host: HTMLDivElement;
	let canvas: HTMLCanvasElement;
	let peakLabel: HTMLSpanElement;
	let stage = $state.raw<Stage | null>(null);
	let ready = $state(false);
	let peakText = $state('');

	onMount(() => {
		let disposed = false;
		const probe = document.createElement('canvas').getContext('webgl2');
		if (!probe) {
			supported = false;
			return;
		}
		probe.getExtension('WEBGL_lose_context')?.loseContext();

		const small = window.matchMedia('(max-width: 820px), (pointer: coarse)').matches;
		void Promise.all([
			import('$lib/stage/stage'),
			document.fonts.load('700 40px "National Park Variable"')
		]).then(([module]) => {
			if (disposed) return;
			const created = new module.Stage(canvas, small);
			created.onFrame = () => {
				heading = Math.round(created.heading / 3) * 3;
				const peak = created.peak;
				peakLabel.style.opacity = String(peak ? peak.opacity * (1 - scrolled()) : 0);
				if (!peak) return;
				peakLabel.style.transform = `translate(${peak.x.toFixed(1)}px, ${peak.y.toFixed(1)}px)`;
			};
			stage = created;
		});

		const visibility = () => (document.hidden ? stage?.stop() : stage?.start());
		document.addEventListener('visibilitychange', visibility);
		return () => {
			disposed = true;
			document.removeEventListener('visibilitychange', visibility);
			stage?.dispose();
		};
	});

	const scrolled = () => Math.min(1, window.scrollY / (window.innerHeight * 0.85));

	// Fit the model between the reading and the timeline.
	$effect(() => {
		if (!stage) return;
		const current = stage;
		const layout = () => {
			const { clientWidth: w, clientHeight: h } = host;
			const plan = scrolled();
			const mix = (a: number, b: number) => a + (b - a) * plan;
			if (w >= 900) {
				const diameter = Math.min(w * 0.51, h * 0.81);
				current.setFrame({
					x: mix(w * 0.63, w * 0.24),
					y: mix(h * 0.51, h * 0.5),
					diameter: mix(diameter, Math.min(w * 0.36, h * 0.72))
				});
			} else {
				const diameter = Math.min(w * 0.82, h * 0.6);
				current.setFrame({ x: w / 2, y: mix(h * 0.585, h * 0.34), diameter });
			}
			current.setPlan(plan);
		};
		const resize = new ResizeObserver(() => {
			layout();
			current.resize(host.clientWidth, host.clientHeight);
		});
		resize.observe(host);
		window.addEventListener('scroll', layout, { passive: true });
		return () => {
			resize.disconnect();
			window.removeEventListener('scroll', layout);
		};
	});

	$effect(() => {
		if (!stage) return;
		stage.setMoment({
			place: station.report.place,
			conditions: station.conditions,
			sky: station.sky,
			sun: station.sun,
			moon: station.moon,
			dayStartMs: station.days[station.dayIndex].startMs,
			darkInk: station.css.darkInk
		});
	});

	$effect(() => {
		if (!stage) return;
		stage.setMotion(station.moving);
		stage.start();
		ready = true;
	});

	// Load the land of each new place, then let it rise.
	const slug = $derived(station.report.place.slug);
	const population = $derived(station.report.place.population);
	$effect(() => {
		if (!stage) return;
		const current = stage;
		const people = population;
		const abort = new AbortController();
		peakText = '';
		void fetch(`/api/terrain/${slug}`, { signal: abort.signal })
			.then(async (response) => {
				if (!response.ok) throw new Error(`The terrain request answered ${response.status}.`);
				const relief = readRelief(await response.arrayBuffer());
				current.rise(relief, people);
				const peak = current.peak;
				peakText = peak ? `${Math.round(peak.elevationM)} m` : '';
			})
			.catch((cause: unknown) => {
				if (!abort.signal.aborted) throw cause;
			});
		return () => abort.abort();
	});

	beforeNavigate(({ to, willUnload }) => {
		if (willUnload || !to?.route.id || to.url.pathname === location.pathname) return;
		stage?.sink();
	});

	/** Turn the model by a number of degrees. */
	export function turn(degrees: number) {
		if (!stage) return;
		stage.drag((-degrees * Math.PI) / 180, 0);
	}

	// Drag to turn. A vertical move on a touch screen scrolls the page.
	let from: { x: number; y: number } | null = null;
	let dragging = $state(false);

	function down(event: PointerEvent) {
		if (!stage || event.button !== 0) return;
		from = { x: event.clientX, y: event.clientY };
		dragging = true;
		host.setPointerCapture(event.pointerId);
	}

	function move(event: PointerEvent) {
		if (!from || !stage) return;
		const pitch = event.pointerType === 'touch' ? 0 : (event.clientY - from.y) * 0.004;
		stage.drag((from.x - event.clientX) * 0.0062, pitch);
		from = { x: event.clientX, y: event.clientY };
	}

	function up() {
		from = null;
		dragging = false;
	}
</script>

<div
	bind:this={host}
	class="stage"
	class:dragging
	role="img"
	aria-label={description}
	onpointerdown={down}
	onpointermove={move}
	onpointerup={up}
	onpointercancel={up}
>
	<canvas bind:this={canvas} class:ready class:instant={!motionOk()} aria-hidden="true"></canvas>
	<span bind:this={peakLabel} class="peak" aria-hidden="true">
		{#if peakText}<i></i>{peakText}{/if}
	</span>
</div>

<style>
	.stage {
		position: fixed;
		inset: 0;
		height: 100lvh;
		overflow: hidden;
		touch-action: pan-y;
		cursor: grab;
		user-select: none;
		-webkit-user-select: none;
		background: linear-gradient(to bottom, var(--sky-top), var(--sky-mid) 50%, var(--sky-low));
	}
	.stage.dragging {
		cursor: grabbing;
	}
	canvas {
		display: block;
		width: 100%;
		height: 100%;
		opacity: 0;
		transition: opacity 900ms ease;
	}
	canvas.ready {
		opacity: 1;
	}
	canvas.instant {
		transition: none;
	}
	.peak {
		position: absolute;
		left: 0;
		top: 0;
		opacity: 0;
		pointer-events: none;
		font-size: 0.8125rem;
		font-weight: 600;
		white-space: nowrap;
		color: var(--ink-upper);
		transition: color 400ms ease;
	}
	.peak i {
		position: absolute;
		left: 0;
		bottom: 0;
		width: 1px;
		height: 2.25rem;
		background: currentColor;
		opacity: 0.6;
	}
	.peak {
		padding: 0 0 0 0.375rem;
		margin-top: -2.4rem;
		height: 2.4rem;
		line-height: 1;
	}
</style>
