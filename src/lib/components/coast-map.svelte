<script lang="ts">
	import MinusIcon from '@lucide/svelte/icons/minus';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { untrack } from 'svelte';
	import { gsap, motionOk } from '$lib/motion/gsap';
	import { NAMES, onMap, PICTURES, spotsIn, type Region } from '$lib/surf/coast-map';
	import { SPOTS, type SurfSpot } from '$lib/surf/spots';
	import { getSurfView } from '$lib/surf/view.svelte';
	import { angleBetween, surfLabel } from '$lib/surf/waves';
	import SurfRegions from './surf-regions.svelte';

	interface Props {
		/** The wave height of each beach at the time on the timeline. */
		heights: Record<SurfSpot['id'], number>;
		/** The beaches that pass the filters. */
		matches: SurfSpot[];
		activeId: string | undefined;
		/** The map comes closer to a beach that the list opens. */
		openId: string | null;
		onselect: (id: string) => void;
		/** The size of the button at the top right. No label goes there. */
		corner: { width: number; height: number };
	}
	let { heights, matches, activeId, openId, onselect, corner }: Props = $props();

	const view = getSurfView();

	/** The middle of the view on the first picture, and the screen pixels for each of its pixels. */
	interface Camera {
		x: number;
		y: number;
		k: number;
	}
	interface Point {
		x: number;
		y: number;
	}

	const pictures = PICTURES.map(({ file, west, east, north, south, zoom }) => {
		const from = onMap({ lat: north, lon: west });
		const to = onMap({ lat: south, lon: east });
		return { file, zoom, ...from, w: to.x - from.x, h: to.y - from.y };
	});
	const [coast] = pictures;
	const places = SPOTS.map((spot) => ({ spot, ...onMap(spot) }));
	const pinOf = (id: string) => places.find(({ spot }) => spot.id === id)!;
	const pins = $derived(places.filter(({ spot }) => matches.includes(spot) || spot.id === activeId));
	const names = NAMES.map((name) => ({ ...name, ...onMap(name) }));

	const MOST = 12;
	const CLOSE = 4;

	let host: HTMLDivElement;
	let width = $state(0);
	let height = $state(0);
	/** The map of a phone on its side has no space for the legend. */
	const low = $derived(height < 320);
	/** The space for the labels at the sides, and for the buttons at the bottom. */
	const edge = $derived({ x: 56, top: 48, bottom: low ? 100 : 164 });
	/** The buttons and the legend start here. Below this line, the map shows no beach. */
	const tools = $derived(height - (low ? 60 : 104));
	let camera = $state.raw<Camera>({ x: coast.w / 2, y: coast.h / 2, k: 0.5 });
	/** The camera at the end of its flight. The labels get their places from it. */
	let goal = $state.raw(untrack(() => camera));
	let flight: gsap.core.Tween | null = null;

	const onScreen = ({ x, y }: Point, from = camera) => ({
		x: (x - from.x) * from.k + width / 2,
		y: (y - from.y) * from.k + height / 2
	});

	/** The picture always covers the map. */
	function inside({ x, y, k }: Camera): Camera {
		const size = Math.min(MOST, Math.max(k, width / coast.w, height / coast.h));
		const [spaceX, spaceY] = [width / 2 / size, height / 2 / size];
		return {
			k: size,
			x: Math.min(coast.w - spaceX, Math.max(spaceX, x)),
			y: Math.min(coast.h - spaceY, Math.max(spaceY, y))
		};
	}

	function cameraFor(region: Region): Camera {
		const inRegion = spotsIn(region).map((spot) => pinOf(spot.id));
		const [xs, ys] = [inRegion.map(({ x }) => x), inRegion.map(({ y }) => y)];
		const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
		const k = Math.min(
			(width - 2 * edge.x) / (right - left),
			(height - edge.top - edge.bottom) / (bottom - top)
		);
		return inside({
			k,
			x: (left + right) / 2,
			y: (top + bottom) / 2 + (edge.bottom - edge.top) / 2 / k
		});
	}

	function look(next: Camera) {
		flight?.kill();
		camera = inside(next);
	}

	function fly(to: Camera, duration = 0.9, ease = 'power3.inOut') {
		flight?.kill();
		const [start, end] = [camera, inside(to)];
		goal = end;
		if (!motionOk()) {
			camera = end;
			return;
		}
		const zoom = end.k / start.k;
		const way = { t: 0 };
		flight = gsap.to(way, {
			t: 1,
			duration,
			ease,
			onUpdate() {
				const k = start.k * zoom ** way.t;
				// One point of the map stays at its place on the screen during a zoom.
				const part = Math.abs(zoom - 1) < 0.001 ? way.t : (1 - start.k / k) / (1 - 1 / zoom);
				camera = { k, x: start.x + (end.x - start.x) * part, y: start.y + (end.y - start.y) * part };
			}
		});
	}

	const zoomBy = (factor: number) => fly({ ...goal, k: goal.k * factor }, 0.4, 'power2.out');

	let region: Region | null = null;
	$effect(() => {
		// A phone gives the map its size when the user opens it.
		if (!width || !height) return;
		const next = view.region;
		const target = cameraFor(next);
		untrack(() => {
			if (region === null) look(target);
			else if (region === next) look(goal);
			else fly(target);
			if (region === null || region === next) goal = camera;
		});
		region = next;
	});
	// The map moves only when the beach is not in view, or is at the edge.
	$effect(() => {
		if (!activeId || !width || !height) return;
		const pin = pinOf(activeId);
		untrack(() => {
			const { x, y } = onScreen(pin, goal);
			// The view of a region puts its outer beaches exactly on the edge.
			const seen =
				x > edge.x - 1 &&
				x < width - edge.x + 1 &&
				y > edge.top - 1 &&
				y < height - edge.bottom + 24;
			if (!seen) fly({ k: goal.k, x: pin.x, y: pin.y + 40 / goal.k }, 0.6, 'power2.out');
		});
	});
	$effect(() => {
		if (openId && width) untrack(() => comeCloser(openId));
	});
	$effect(() => () => flight?.kill());

	function comeCloser(id: string) {
		if (goal.k >= CLOSE) return;
		const pin = pinOf(id);
		fly({ k: CLOSE, x: pin.x, y: pin.y + 40 / CLOSE });
	}

	/** The areas of two dots can overlap. A tap goes to the nearest dot, a tap on a label to its beach. */
	function tap(event: MouseEvent, id: string) {
		// The keyboard sends a click without a position.
		if (!event.detail || (event.target as Element).closest('.pill')) return select(id);
		const box = host.getBoundingClientRect();
		const far = (pin: Point) => {
			const { x, y } = onScreen(pin);
			return Math.hypot(event.clientX - box.left - x, event.clientY - box.top - y);
		};
		select(pins.reduce((best, pin) => (far(pin) < far(best) ? pin : best)).spot.id);
	}

	function select(id: string) {
		const pin = pinOf(id);
		// Two beaches at one place need a closer map.
		if (pins.some((other) => other !== pin && Math.hypot(other.x - pin.x, other.y - pin.y) * goal.k < 26)) {
			comeCloser(id);
		}
		onselect(id);
	}

	const fingers = new Map<number, Point>();
	let dragged = false;
	let speed = { x: 0, y: 0, ms: 0 };

	/** The middle of the fingers, and the distance between them. */
	function hand() {
		const at = [...fingers.values()];
		const box = host.getBoundingClientRect();
		const [a, b] = [at[0], at.at(-1)!];
		return {
			x: (a.x + b.x) / 2 - box.left - width / 2,
			y: (a.y + b.y) / 2 - box.top - height / 2,
			size: Math.hypot(a.x - b.x, a.y - b.y) || 1
		};
	}

	/** The point of the map below `from` goes to `to`. */
	function pull(from: Point, to: Point, factor: number) {
		const point = { x: camera.x + from.x / camera.k, y: camera.y + from.y / camera.k };
		const { k } = inside({ ...camera, k: camera.k * factor });
		look({ k, x: point.x - to.x / k, y: point.y - to.y / k });
	}

	function touch(event: PointerEvent) {
		if (event.button) return;
		flight?.kill();
		fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
		dragged = fingers.size > 1;
	}
	function drag(event: PointerEvent) {
		const last = fingers.get(event.pointerId);
		if (!last) return;
		const next = { x: event.clientX, y: event.clientY };
		if (!dragged) {
			if (Math.hypot(next.x - last.x, next.y - last.y) < 5) return;
			dragged = true;
			host.setPointerCapture(event.pointerId);
		}
		const before = hand();
		fingers.set(event.pointerId, next);
		const after = hand();
		pull(before, after, after.size / before.size);
		const ms = Math.max(8, event.timeStamp - speed.ms);
		speed = { x: (after.x - before.x) / ms, y: (after.y - before.y) / ms, ms: event.timeStamp };
	}
	function letGo(event: PointerEvent) {
		if (!fingers.delete(event.pointerId) || fingers.size) return;
		if (!dragged) return void fly(goal, 0.3);
		// The map slides a little after a fast drag.
		const slide = event.timeStamp - speed.ms < 60 ? 160 / camera.k : 0;
		fly({ k: camera.k, x: camera.x - speed.x * slide, y: camera.y - speed.y * slide }, 0.6, 'power3.out');
	}
	let turning: ReturnType<typeof setTimeout>;
	function turn(event: WheelEvent) {
		event.preventDefault();
		const box = host.getBoundingClientRect();
		const at = { x: event.clientX - box.left - width / 2, y: event.clientY - box.top - height / 2 };
		const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 33 : 1;
		pull(at, at, 2 ** (-event.deltaY * lines * (event.ctrlKey ? 0.01 : 0.0025)));
		clearTimeout(turning);
		turning = setTimeout(() => (goal = camera), 120);
	}

	/** The badge of a pin gets bigger with the wave. */
	const badge = (heightM: number) => Math.round(19 + Math.min(4, heightM) * 3);
	const GAP = 11;
	const SIDES = [
		{ deg: 0, x: 0, y: -1 },
		{ deg: 90, x: 1, y: 0 },
		{ deg: 180, x: 0, y: 1 },
		{ deg: 270, x: -1, y: 0 }
	];

	/**
	 * The middle of each label, in pixels from its beach. A label goes to the side of the sea,
	 * or to the next free side. Without a free side, only the dot of the beach shows.
	 */
	const labels = $derived.by(() => {
		interface Box extends Point {
			id: string;
			w: number;
			h: number;
		}
		const sides: Record<string, Point> = {};
		const taken: Box[] = pins.map((pin) => ({ id: pin.spot.id, ...onScreen(pin, goal), w: 12, h: 12 }));
		const covered = (box: Box) =>
			taken.filter(
				(other) =>
					other.id !== box.id &&
					Math.abs(other.x - box.x) * 2 < other.w + box.w &&
					Math.abs(other.y - box.y) * 2 < other.h + box.h
			).length;
		const seen = ({ x, y, w, h }: Box) =>
			x - w / 2 > 4 &&
			x + w / 2 < width - 4 &&
			y - h / 2 > 4 &&
			y + h / 2 < tools &&
			(x + w / 2 < width - corner.width || y - h / 2 > corner.height);
		const active = pins.find(({ spot }) => spot.id === activeId);
		for (const pin of new Set([active ?? [], pins].flat())) {
			const { id, facingDeg, name } = pin.spot;
			const [w, h] = [pin === active ? 100 + name.length * 8.5 : 74, 36];
			const middle = onScreen(pin, goal);
			// A label above or below its beach can move sideways, to stay in the map and off the button.
			const shift = (y: number) => {
				const right = width - (middle.y + y - h / 2 > corner.height ? 6 : corner.width + 1);
				return Math.max(w / 2 + 6, Math.min(right - w / 2, middle.x)) - middle.x;
			};
			const box = (at: Point) => ({ id, x: middle.x + at.x, y: middle.y + at.y, w, h });
			const options = SIDES.toSorted(
				(a, b) => angleBetween(a.deg, facingDeg) - angleBetween(b.deg, facingDeg)
			)
				.map((side) => {
					const y = side.y * (h / 2 + GAP);
					return { x: side.x ? side.x * (w / 2 + GAP) : pin === active ? shift(y) : 0, y };
				})
				.filter((at) => seen(box(at)));
			// The active label always shows. It covers as few beaches as possible.
			const side =
				pin === active
					? options.toSorted((a, b) => covered(box(a)) - covered(box(b)))[0]
					: options.find((at) => !covered(box(at)));
			if (!side) continue;
			sides[id] = side;
			taken.push(box(side));
		}
		const towns = names.filter((name) => {
			if (goal.k < name.from || goal.k > name.to) return false;
			const box = { id: name.text, ...onScreen(name, goal), w: name.text.length * 8 + 12, h: 22 };
			if (covered(box) || !seen(box)) return false;
			taken.push(box);
			return true;
		});
		return { sides, towns };
	});

	/** The pictures that the view needs, for the pixels of this screen. */
	const near = $derived(
		pictures.slice(1).filter(({ x, y, w, h }) => {
			const [spaceX, spaceY] = [width / 2 / goal.k, height / 2 / goal.k];
			return (
				width > 0 &&
				goal.k * devicePixelRatio > 1.2 &&
				goal.x + spaceX > x &&
				goal.x - spaceX < x + w &&
				goal.y + spaceY > y &&
				goal.y - spaceY < y + h
			);
		})
	);
</script>

<div
	class="map relative h-full touch-none overflow-clip rounded-3xl bg-[#0f3b50] text-[#e2f1f1] select-none"
	bind:this={host}
	bind:clientWidth={width}
	bind:clientHeight={height}
	role="group"
	aria-label="Map of the surf beaches"
	onpointerdown={touch}
	onpointermove={drag}
	onpointerup={letGo}
	onpointercancel={letGo}
	onwheel={turn}
	ondblclick={({ target }) => (target as Element).closest('button') || zoomBy(2)}
	onclickcapture={(event) => {
		if (dragged) event.stopPropagation();
		dragged = false;
	}}
>
	<div
		class="absolute top-0 left-0 origin-top-left"
		class:invisible={!width}
		style:transform={`translate(${width / 2 - camera.x * camera.k}px, ${height / 2 - camera.y * camera.k}px) scale(${camera.k})`}
	>
		<img src="/surf/coast.webp" alt="" loading="lazy" draggable="false" style:width={`${coast.w}px`} style:height={`${coast.h}px`} />
		{#each near as { file, x, y, w, h } (file)}
			<img
				class="near"
				src={`/surf/${file}.webp`}
				alt=""
				draggable="false"
				style:left={`${x}px`}
				style:top={`${y}px`}
				style:width={`${w}px`}
				style:height={`${h}px`}
				onload={(event) => event.currentTarget.classList.add('ready')}
			/>
		{/each}
	</div>

	<!-- The buttons stand on a dark sea in each part of the coast. -->
	<div class="pointer-events-none absolute inset-x-0 bottom-0 h-[min(11rem,40%)] bg-linear-to-b from-transparent to-[#0b3146e6] to-75%"></div>

	{#if width}
		{#each labels.towns as name (name.text)}
			{@const { x, y } = onScreen(name)}
			<span class={['name', name.sea && 'sea']} style:transform={`translate(${x}px, ${y}px) translate(-50%, -50%)`} aria-hidden="true">
				{name.text}
			</span>
		{/each}
		{#each pins as pin (pin.spot.id)}
			{@const { id, name, minLabel } = pin.spot}
			{@const { x, y } = onScreen(pin)}
			{@const side = labels.sides[id]}
			{@const active = id === activeId}
			<button
				type="button"
				class={['pin', active && 'active', y > tools && 'pointer-events-none opacity-0']}
				data-label={surfLabel(heights[id], minLabel)}
				style:transform={`translate(${x}px, ${y}px)`}
				onclick={(event) => tap(event, id)}
				onfocus={(event) => event.currentTarget.matches(':focus-visible') && onselect(id)}
				title={name}
			>
				<span class="sr-only">{name}, {heights[id].toFixed(1)} m</span>
				{#if side}
					<span
						class="pill"
						style:left={`${side.x}px`}
						style:top={`${side.y}px`}
						style:--size={`${badge(heights[id])}px`}
						aria-hidden="true"
					>
						<span class="badge">
							<svg viewBox="0 0 68 41">
								<path
									d="M1 40C17 39 29 33 29 23 29 15 22 11 15 14 10 16 8 20 7 25 3 12 13 1 29 1 46 1 47 28 67 40Z"
								/>
							</svg>
						</span>
						{#if active}{name}{/if}
						<b>{heights[id].toFixed(1)}{active ? ' m' : ''}</b>
					</span>
				{/if}
			</button>
		{/each}
	{/if}

	<div class="tools absolute inset-x-0 bottom-0 grid grid-cols-1 gap-3 px-4 pb-4">
		<div class={['items-end gap-4 text-sm font-medium', low ? 'hidden' : 'flex']}>
			{#each ['Gentle', 'Medium', 'Powerful'] as label (label)}
				<span class="flex items-center gap-1.5">
					<i class="size-2.5 rounded-full bg-(--label)" data-label={label}></i>{label}
				</span>
			{/each}
			<div class="zoom ml-auto grid overflow-hidden rounded-full max-sm:hidden">
				<button type="button" aria-label="Zoom in" onclick={() => zoomBy(2)}><PlusIcon class="size-4.5" /></button>
				<button type="button" aria-label="Zoom out" onclick={() => zoomBy(0.5)}><MinusIcon class="size-4.5" /></button>
			</div>
		</div>
		<div class="-mx-4"><SurfRegions class="px-4" onpick={(region) => fly(cameraFor(region))} /></div>
	</div>
</div>

<style>
	.map {
		cursor: grab;
	}
	.map:active {
		cursor: grabbing;
	}
	.near {
		position: absolute;
		max-width: none;
		opacity: 0;
		transition: opacity 300ms ease-out;
		/* The edge of a near picture goes over softly into the picture of the full coast. */
		mask:
			linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent),
			linear-gradient(transparent, #000 6%, #000 94%, transparent);
		mask-composite: intersect;
	}
	.near:global(.ready) {
		opacity: 1;
	}
	img {
		max-width: none;
	}
	.name {
		position: absolute;
		top: 0;
		left: 0;
		font-size: 0.8125rem;
		font-weight: 600;
		white-space: nowrap;
		color: #62553d;
		-webkit-text-stroke: 3px #f3e7cde0;
		paint-order: stroke fill;
		pointer-events: none;
	}
	.name.sea {
		font-family: var(--font-display);
		font-size: 0.9375rem;
		font-weight: 500;
		color: #d3ebe8;
		-webkit-text-stroke: 0;
	}
	/* The button is wider than its dot, so a thumb can tap it. */
	.pin {
		position: absolute;
		top: -0.875rem;
		left: -0.875rem;
		width: 1.75rem;
		height: 1.75rem;
		border-radius: 50%;
		cursor: pointer;
	}
	.pin::before {
		content: '';
		position: absolute;
		inset: 0.4375rem;
		border: 2.5px solid var(--background);
		border-radius: 50%;
		background: var(--label);
		box-shadow: 0 1px 3px oklch(0.24 0.05 240 / 0.4);
	}
	.pin:hover {
		z-index: 2;
	}
	.pin.active {
		z-index: 3;
	}
	.pin:focus-visible {
		outline: none;
	}
	.pin:focus-visible .pill {
		outline: 3px solid var(--background);
		outline-offset: 2px;
	}
	.pill {
		position: absolute;
		display: flex;
		align-items: center;
		gap: 0.375rem;
		margin: 0.875rem;
		padding: 0.1875rem 0.6875rem 0.1875rem 0.1875rem;
		border-radius: 999px;
		translate: -50% -50%;
		font-size: 0.9375rem;
		font-weight: 600;
		line-height: 1;
		white-space: nowrap;
		color: var(--foreground);
		background: var(--background);
		box-shadow: 0 2px 6px oklch(0.24 0.05 240 / 0.3);
		transition: scale 200ms cubic-bezier(0.22, 1, 0.36, 1);
	}
	.pin:hover .pill {
		scale: 1.06;
	}
	.pin.active .pill {
		padding-right: 0.9375rem;
		color: var(--background);
		background: var(--foreground);
	}
	.pill b {
		font-variant-numeric: tabular-nums;
	}
	.badge {
		display: grid;
		place-items: center;
		width: var(--size);
		height: var(--size);
		border-radius: 50%;
		background: var(--label);
	}
	.badge svg {
		width: 74%;
		fill: var(--label-ink);
	}
	.tools {
		pointer-events: none;
		--chip: oklch(1 0 0 / 0.14);
		--chip-hover: oklch(1 0 0 / 0.24);
		--chip-on: var(--background);
		--chip-ink: var(--foreground);
	}
	.tools > :global(*) {
		pointer-events: auto;
	}
	.zoom button {
		display: grid;
		place-items: center;
		width: 2.5rem;
		height: 2.25rem;
		background: oklch(1 0 0 / 0.14);
		cursor: pointer;
		transition: background-color 150ms ease-out;
	}
	.zoom button:hover {
		background: oklch(1 0 0 / 0.26);
	}
	.zoom button:focus-visible {
		outline: 2px solid var(--background);
		outline-offset: -3px;
	}
	@media (prefers-reduced-motion: reduce) {
		.near,
		.pill {
			transition: none;
		}
	}
</style>
