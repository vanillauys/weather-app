<script lang="ts">
	import { beforeNavigate } from '$app/navigation';
	import { onMount } from 'svelte';
	import { EASE_ARRIVE, gsap, motionOk } from '$lib/motion/gsap';
	import type { Place } from '$lib/entities/weather';
	import { readRelief } from '$lib/places/terrain-format';
	import type { Stage } from '$lib/stage/stage';
	import { getStation } from '$lib/state/station.svelte';
	import { placeLabel, shortSummary, windSentence } from '$lib/weather/describe';
	import { fmtTime } from '$lib/weather/format';
	import { moonAt, moonTimes, sunAt, sunTimes, type SkyPosition } from '$lib/weather/sun';
	import { DAY_MS } from '$lib/weather/timeline';

	let {
		room,
		narrow,
		exploring,
		onexplore,
		heading = $bindable(0),
		above = $bindable(false),
		touched = $bindable(false),
		supported = $bindable(true)
	}: {
		/** On a phone, the model fits into this free part of the page. */
		room: HTMLElement | undefined;
		narrow: boolean;
		/** The map mode of the phone. */
		exploring: boolean;
		onexplore: () => void;
		heading?: number;
		/** True when the camera looks from above. */
		above?: boolean;
		/** True after the first gesture in the map mode. */
		touched?: boolean;
		supported?: boolean;
	} = $props();

	const station = getStation();
	const place = $derived(station.report.place);
	const tz = $derived(station.report.timezoneOffsetSeconds);
	const description = $derived(
		`3D relief model of the land around ${placeLabel(place)}. ${shortSummary(station.conditions)}. ${windSentence(station.conditions)}`
	);

	let host: HTMLDivElement;
	let canvas: HTMLCanvasElement;
	let peakLabel: HTMLSpanElement;
	let stage = $state.raw<Stage | null>(null);
	let ready = $state(false);
	let peakText = $state('');

	const marks = $derived([
		markOf('sun', 'Sun', 'Sunrise', sunAt, (ms) => sunTimes(place, ms, tz).sunriseMs),
		markOf('moon', 'Moon', 'Moonrise', moonAt, (ms) => moonTimes(place, ms, tz).moonriseMs)
	]);
	const markLabels: HTMLSpanElement[] = $state([]);

	/** The label of the sun or the moon. Below the horizon, it shows the next rise. */
	function markOf(
		body: 'sun' | 'moon',
		name: string,
		riseName: string,
		positionAt: (place: Place, ms: number) => SkyPosition,
		riseOn: (ms: number) => number | null
	): { body: 'sun' | 'moon'; text: string; rise: SkyPosition | null } {
		const now = station.clockMs;
		if (positionAt(place, now).altitude > 0) return { body, text: name, rise: null };
		const next = [0, 1, 2].map((day) => riseOn(now + day * DAY_MS)).find((ms) => ms && ms > now);
		if (!next) return { body, text: '', rise: null };
		return { body, text: `${riseName} ${fmtTime(next, tz)}`, rise: positionAt(place, next) };
	}

	/** The points that the button "Open map" covers. No label goes there. */
	let behindButton: { x: number; y: number }[] = [];

	/** Move the labels of the highest point, the sun, and the moon. No label covers another. */
	function moveLabels(current: Stage) {
		const taken = [...current.letters, ...behindButton];
		const { peak } = current;
		peakLabel.style.opacity = String(peak ? peak.opacity * (1 - scrolled()) : 0);
		if (peak) {
			peakLabel.style.transform = `translate(${peak.x.toFixed(1)}px, ${peak.y.toFixed(1)}px)`;
			taken.push({ x: peak.x + 30, y: peak.y - 32 });
		}
		const edge = 56;
		for (const [i, { body, text, rise }] of marks.entries()) {
			const label = markLabels[i];
			const at = current.bodyAt(body, rise);
			const outside = at.x < -edge || at.x > host.clientWidth + edge;
			const x = gsap.utils.clamp(edge, host.clientWidth - edge, at.x);
			const y = [at.y - 30, at.y + 28, at.y - 52, at.y - 74].find((y) =>
				taken.every((other) => Math.abs(other.x - x) > 80 || Math.abs(other.y - y) > 20)
			);
			const hidden = !text || outside || y === undefined;
			label.style.opacity = String(hidden ? 0 : 1 - current.flat);
			if (y === undefined) continue;
			taken.push({ x, y });
			label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
		}
	}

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
				above = created.flat > 0.5;
				moveLabels(created);
			};
			stage = created;
		});

		// Draw only when the user can see the model.
		let inView = true;
		const update = () => (inView && !document.hidden ? stage?.start() : stage?.stop());
		const watcher = new IntersectionObserver(([entry]) => {
			inView = entry.isIntersecting;
			update();
		});
		watcher.observe(host);
		document.addEventListener('visibilitychange', update);
		return () => {
			disposed = true;
			watcher.disconnect();
			document.removeEventListener('visibilitychange', update);
			stage?.dispose();
		};
	});

	/** On a wide screen, the scroll turns the model into a map. */
	const scrolled = () => (narrow ? 0 : Math.min(1, window.scrollY / (window.innerHeight * 0.85)));

	function wideFrame() {
		const { clientWidth: w, clientHeight: h } = host;
		const mix = (a: number, b: number) => a + (b - a) * scrolled();
		return {
			x: mix(w * 0.63, w * 0.24),
			y: mix(h * 0.51, h * 0.5),
			diameter: mix(Math.min(w * 0.51, h * 0.81), Math.min(w * 0.36, h * 0.72)),
			tilt: 0
		};
	}

	/** Fill the free part of a phone. A tall part shows more of the ground. */
	function narrowFrame(free: HTMLElement, round: boolean) {
		const w = host.clientWidth;
		const { top, height } = free.getBoundingClientRect();
		// From above, the model is a full circle with letters around it.
		const diameter = round ? Math.min(w * 0.8, height * 0.8) : Math.min(w * 0.84, height * 1.12);
		return {
			x: w / 2,
			y: top - host.getBoundingClientRect().top + height / 2 + (round ? 0 : diameter * 0.05),
			diameter,
			tilt: gsap.utils.clamp(0.08, 0.36, (height / w - 0.5) * 0.55)
		};
	}

	const frame = { x: 0, y: 0, diameter: 0, tilt: 0 };

	$effect(() => {
		if (!stage) return;
		const current = stage;
		const free = room;
		const round = exploring && above;
		const layout = () => {
			const next = narrow && free ? narrowFrame(free, round) : wideFrame();
			const x = host.clientWidth - 89;
			const y = (free?.offsetTop ?? 0) + (free?.offsetHeight ?? 0) - 24;
			behindButton =
				narrow && !exploring
					? [-34, 34].flatMap((dx) => [-12, 12].map((dy) => ({ x: x + dx, y: y + dy })))
					: [];
			const glides = narrow && frame.diameter > 0 && station.moving;
			gsap.to(frame, {
				...next,
				duration: glides ? 0.6 : 0,
				ease: EASE_ARRIVE,
				overwrite: true,
				onUpdate: () => current.setFrame({ ...frame })
			});
			current.setPlan(scrolled());
		};
		const resize = new ResizeObserver(() => {
			layout();
			current.resize(host.clientWidth, host.clientHeight);
		});
		resize.observe(host);
		if (free) resize.observe(free);
		window.addEventListener('scroll', layout, { passive: true });
		return () => {
			resize.disconnect();
			window.removeEventListener('scroll', layout);
		};
	});

	$effect(() => {
		stage?.setExploring(exploring);
		if (!exploring) touched = false;
	});

	$effect(() => {
		if (!stage) return;
		stage.setMoment({
			ms: station.ms,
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
	const population = $derived(place.kind === 'town' ? place.population : null);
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

	export function zoom(ratio: number) {
		stage?.zoomBy(ratio);
	}

	export function lookFromAbove(on: boolean) {
		stage?.lookFromAbove(on);
	}

	// One finger turns the model. On the page, a vertical move scrolls. In the
	// map mode, it tilts the model, and two fingers zoom, turn, and move it.
	const fingers = new Map<number, { x: number; y: number }>();
	let dragging = $state(false);
	let tapStart: { x: number; y: number; ms: number } | null = null;

	function down(event: PointerEvent) {
		if (!stage || event.button !== 0) return;
		fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
		tapStart =
			fingers.size === 1 ? { x: event.clientX, y: event.clientY, ms: event.timeStamp } : null;
		if (fingers.size === 2) onexplore();
		dragging = true;
		host.setPointerCapture(event.pointerId);
	}

	function move(event: PointerEvent) {
		const last = fingers.get(event.pointerId);
		if (!last || !stage) return;
		const now = { x: event.clientX, y: event.clientY };
		fingers.set(event.pointerId, now);
		const other = [...fingers].find(([id]) => id !== event.pointerId)?.[1];
		if (other) {
			const before = { x: last.x - other.x, y: last.y - other.y };
			const after = { x: now.x - other.x, y: now.y - other.y };
			const twist = Math.atan2(after.y, after.x) - Math.atan2(before.y, before.x);
			const box = host.getBoundingClientRect();
			stage.pinch(
				Math.hypot(after.x, after.y) / Math.max(1, Math.hypot(before.x, before.y)),
				gsap.utils.wrap(-Math.PI, Math.PI, twist),
				(now.x + other.x) / 2 - box.left,
				(now.y + other.y) / 2 - box.top,
				(now.x - last.x) / 2,
				(now.y - last.y) / 2
			);
		} else {
			const tilts = exploring || event.pointerType !== 'touch';
			stage.drag((last.x - now.x) * 0.0062, tilts ? (now.y - last.y) * 0.004 : 0);
		}
		if (exploring) touched = true;
	}

	function up(event: PointerEvent) {
		fingers.delete(event.pointerId);
		dragging = fingers.size > 0;
		const far = tapStart && Math.hypot(event.clientX - tapStart.x, event.clientY - tapStart.y) > 8;
		if (far || event.type === 'pointercancel') tapStart = null;
	}

	/** A short tap opens the map. The click comes last, so the focus can move after it. */
	function tap(event: MouseEvent) {
		if (tapStart && event.timeStamp - tapStart.ms < 400) onexplore();
		tapStart = null;
	}
</script>

<!-- The button "Open map" does the same as a tap. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<div
	bind:this={host}
	class="stage"
	class:dragging
	class:exploring
	role="img"
	aria-label={description}
	onpointerdown={down}
	onpointermove={move}
	onpointerup={up}
	onpointercancel={up}
	onclick={tap}
>
	<canvas bind:this={canvas} class:ready class:instant={!motionOk()} aria-hidden="true"></canvas>
	<span bind:this={peakLabel} class="peak" aria-hidden="true">
		{#if peakText}<i></i>{peakText}{/if}
	</span>
	{#each marks as mark, i (mark.body)}
		<span bind:this={markLabels[i]} class="mark" aria-hidden="true">{mark.text}</span>
	{/each}
</div>

<style>
	.stage {
		position: fixed;
		z-index: -1;
		inset: 0;
		height: 100lvh;
		pointer-events: auto;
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
	.stage.exploring {
		touch-action: none;
	}
	/* On a phone, the model is a part of the page and scrolls with it. */
	@media (max-width: 899px) {
		.stage {
			position: absolute;
			height: auto;
		}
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
	.peak,
	.mark {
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
