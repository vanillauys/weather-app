<script lang="ts" module>
	// Google counts each new map as one load, so the app makes one map and keeps it.
	interface LatLng {
		lat: number;
		lng: number;
	}
	interface GoogleMap {
		panTo(at: LatLng): void;
		setCenter(at: LatLng): void;
		getZoom(): number;
		setZoom(zoom: number): void;
		fitBounds(bounds: Record<'north' | 'south' | 'east' | 'west', number>, padding: number): void;
		addListener(event: 'idle', run: () => void): { remove(): void };
	}
	type Pixel = { x: number; y: number };
	interface Overlay {
		onAdd(): void;
		draw(): void;
		onRemove(): void;
		setMap(map: GoogleMap | null): void;
		getPanes(): { overlayMouseTarget: HTMLElement } | null;
		getProjection(): Record<
			'fromLatLngToDivPixel' | 'fromLatLngToContainerPixel',
			(at: unknown) => Pixel | null
		>;
	}
	interface Maps {
		Map: new (el: HTMLElement, options: Record<string, unknown>) => GoogleMap;
		OverlayView: { new (): Overlay; preventMapHitsFrom(el: Element): void };
		LatLng: new (lat: number, lng: number) => unknown;
	}

	/** The paper, the sand, and the sea of the pages. Only the names of towns stay. */
	const THEME = [
		{ elementType: 'geometry', stylers: [{ color: '#f3ead6' }] },
		{ elementType: 'labels', stylers: [{ visibility: 'off' }] },
		{ featureType: 'landscape.natural.landcover', elementType: 'geometry', stylers: [{ color: '#e6e3c3' }] },
		{ featureType: 'landscape.man_made', elementType: 'geometry', stylers: [{ color: '#ebdfc6' }] },
		{ featureType: 'administrative', elementType: 'geometry', stylers: [{ visibility: 'off' }] },
		{ featureType: 'administrative.locality', elementType: 'labels.text', stylers: [{ visibility: 'on' }] },
		{ featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#77725f' }] },
		{ featureType: 'administrative.locality', elementType: 'labels.text.stroke', stylers: [{ color: '#f3ead6' }] },
		{ featureType: 'poi', stylers: [{ visibility: 'off' }] },
		{ featureType: 'transit', stylers: [{ visibility: 'off' }] },
		{ featureType: 'road', stylers: [{ visibility: 'off' }] },
		{ featureType: 'road.highway', elementType: 'geometry', stylers: [{ visibility: 'simplified' }, { color: '#fdf9ef' }] },
		{ featureType: 'water', elementType: 'geometry', stylers: [{ color: '#1f6a80' }] }
	];

	let loading: Promise<Maps> | null = null;
	let kept: { el: HTMLDivElement; map: GoogleMap } | null = null;

	function loadMaps(key: string): Promise<Maps> {
		loading ??= new Promise((resolve, reject) => {
			const page = window as unknown as Record<string, unknown>;
			page.surfMapReady = () => resolve((page.google as { maps: Maps }).maps);
			// Google calls this function when it refuses the key.
			page.gm_authFailure = () => window.dispatchEvent(new Event('surf-map-refused'));
			const script = document.createElement('script');
			script.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({
				key,
				v: 'quarterly',
				loading: 'async',
				callback: 'surfMapReady'
			})}`;
			script.onerror = () => {
				loading = null;
				reject(new Error('Google Maps did not load.'));
			};
			document.head.append(script);
		});
		return loading;
	}
</script>

<script lang="ts">
	import MinusIcon from '@lucide/svelte/icons/minus';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { untrack } from 'svelte';
	import { env } from '$env/dynamic/public';
	import { motionOk } from '$lib/motion/gsap';
	import { findSpot, SPOTS, type SurfSpot } from '$lib/surf/spots';
	import { angleBetween, surfLabel } from '$lib/surf/waves';

	interface Props {
		now: Record<SurfSpot['id'], { heightM: number }>;
		activeId: string;
		/** The map comes closer to a beach that the list opens. */
		openId: string | null;
		shown: boolean;
		/** Start with the whole coast, not with the active beach. */
		overview: boolean;
		onselect: (id: string) => void;
	}
	let { now, activeId, openId, shown, overview, onselect }: Props = $props();

	let host: HTMLDivElement;
	let layer: HTMLDivElement;
	let map = $state.raw<GoogleMap | null>(null);
	let failed = $state(false);
	let places = $state.raw<Record<string, Pixel>>({});
	let frame = $state.raw({ left: 0, top: 0, right: 0, bottom: 0 });
	const CLOSE = 10;
	const inFrame = ({ x, y }: Pixel, spaceX: number, spaceY: number) =>
		x - spaceX >= frame.left &&
		x + spaceX <= frame.right &&
		y - spaceY >= frame.top &&
		y + spaceY <= frame.bottom;

	/** The round badge of a pin gets bigger with the wave. */
	const badge = (heightM: number) => Math.round(18 + heightM * 2.4);
	const GAP = 10;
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
		if (!places[activeId]) return {};
		type Box = { id: string; x: number; y: number; w: number; h: number };
		const taken: Box[] = SPOTS.map(({ id }) => ({ id, ...places[id], w: 12, h: 12 }));
		const free = (box: Box) =>
			taken.every(
				(other) =>
					other.id === box.id ||
					Math.abs(other.x - box.x) * 2 >= other.w + box.w ||
					Math.abs(other.y - box.y) * 2 >= other.h + box.h
			);
		const found: Record<string, { x: number; y: number }> = {};
		const active = findSpot(activeId)!;
		for (const spot of [active, ...SPOTS.filter((other) => other !== active)]) {
			const size = badge(now[spot.id].heightM);
			const w = size + (spot === active ? 72 + spot.name.length * 8.5 : 46);
			const h = size + 8;
			const options = SIDES.toSorted(
				(a, b) => angleBetween(a.deg, spot.facingDeg) - angleBetween(b.deg, spot.facingDeg)
			).map((side) => ({ x: side.x * (w / 2 + GAP), y: side.y * (h / 2 + GAP) }));
			const box = (at: { x: number; y: number }) => ({
				id: spot.id,
				x: places[spot.id].x + at.x,
				y: places[spot.id].y + at.y,
				w,
				h
			});
			const spaces = options.filter((at) => free(box(at)));
			const place =
				spaces.find((at) => inFrame(box(at), w / 2, h / 2)) ??
				spaces[0] ??
				(spot === active ? options[0] : null);
			if (!place) continue;
			found[spot.id] = place;
			taken.push(box(place));
		}
		return found;
	});

	const at = (id: string): LatLng => {
		const { lat, lon } = findSpot(id)!;
		return { lat, lng: lon };
	};

	// On a phone, the map loads only when the user opens it.
	$effect(() => {
		if (shown) return untrack(attach);
	});

	function attach() {
		let overlay: Overlay | null = null;
		let idle: { remove(): void } | null = null;
		let gone = false;
		const whole = overview;
		const refuse = () => (failed = true);
		window.addEventListener('surf-map-refused', refuse);

		if (!env.PUBLIC_GOOGLE_MAPS_API_KEY) refuse();
		else loadMaps(env.PUBLIC_GOOGLE_MAPS_API_KEY).then((maps) => {
			if (gone) return;
			if (!kept) {
				const el = document.createElement('div');
				el.style.cssText = 'width:100%;height:100%';
				kept = {
					el,
					map: new maps.Map(el, {
						center: at(activeId),
						zoom: CLOSE,
						minZoom: 6,
						mapTypeId: 'roadmap',
						styles: THEME,
						disableDefaultUI: true,
						gestureHandling: 'greedy',
						keyboardShortcuts: false,
						backgroundColor: '#1f6a80'
					})
				};
			}
			host.append(kept.el);
			if (whole && !openId) showCoast(kept.map);
			else kept.map.setCenter(at(activeId));

			overlay = new maps.OverlayView();
			const pins = overlay;
			overlay.onAdd = () => {
				pins.getPanes()!.overlayMouseTarget.append(layer);
				maps.OverlayView.preventMapHitsFrom(layer);
			};
			overlay.draw = () => {
				const projection = pins.getProjection();
				const pixels = SPOTS.map(({ lat, lon }) => new maps.LatLng(lat, lon));
				places = Object.fromEntries(
					SPOTS.map(({ id }, i) => [id, projection.fromLatLngToDivPixel(pixels[i])!])
				);
				const first = projection.fromLatLngToContainerPixel(pixels[0])!;
				const left = places[SPOTS[0].id].x - first.x;
				const top = places[SPOTS[0].id].y - first.y;
				frame = { left, top, right: left + host.clientWidth, bottom: top + host.clientHeight };
			};
			overlay.onRemove = () => layer.remove();
			overlay.setMap(kept.map);
			idle = kept.map.addListener('idle', () => pins.getProjection() && pins.draw());
			map = kept.map;
		}, refuse);

		return () => {
			gone = true;
			window.removeEventListener('surf-map-refused', refuse);
			idle?.remove();
			overlay?.setMap(null);
			kept?.el.remove();
		};
	}

	function showCoast(maps: GoogleMap) {
		const bounds = {
			north: Math.max(...SPOTS.map(({ lat }) => lat)),
			south: Math.min(...SPOTS.map(({ lat }) => lat)),
			west: Math.min(...SPOTS.map(({ lon }) => lon)),
			east: Math.max(...SPOTS.map(({ lon }) => lon))
		};
		maps.fitBounds(bounds, 48);
	}

	function comeCloser(id: string) {
		if (!map || map.getZoom() >= CLOSE) return;
		map.setCenter(at(id));
		map.setZoom(CLOSE);
	}

	// The map moves only when the beach is not in view, or is at the edge.
	$effect(() => {
		if (!map) return;
		const place = untrack(() => places)[activeId];
		if (!place || untrack(() => inFrame(place, 48, 48))) return;
		if (motionOk()) map.panTo(at(activeId));
		else map.setCenter(at(activeId));
	});
	$effect(() => {
		if (openId) comeCloser(openId);
	});
</script>

<div class="flex h-full flex-col overflow-hidden rounded-3xl bg-[#1f6a80] text-[#e2f1f1]">
	<div class="relative min-h-0 flex-1">
		<div class="tiles absolute inset-0" bind:this={host}></div>
		{#if failed}
			<p class="absolute inset-x-6 top-1/2 text-center">
				The map did not load. The list still works.
			</p>
		{/if}
	</div>
	<!-- The bar keeps the round corners away from the name of Google. -->
	<div class="flex h-13 items-center gap-4 bg-linear-to-b from-[#1b6076] to-[#0e3a52] px-5 text-sm font-medium">
		{#each ['Gentle', 'Medium', 'Powerful'] as label (label)}
			<span class="flex items-center gap-1.5">
				<i class="size-2.5 rounded-full bg-(--label)" data-label={label}></i>{label}
			</span>
		{/each}
		{#if map}
			{@const maps = map}
			<div class="tools ml-auto flex gap-1.5 max-sm:hidden">
				<button type="button" onclick={() => showCoast(maps)}>Whole coast</button>
				<button type="button" aria-label="Zoom out" onclick={() => maps.setZoom(maps.getZoom() - 1)}>
					<MinusIcon class="size-4.5" />
				</button>
				<button type="button" aria-label="Zoom in" onclick={() => maps.setZoom(maps.getZoom() + 1)}>
					<PlusIcon class="size-4.5" />
				</button>
			</div>
		{/if}
	</div>
</div>

<div class="pins" bind:this={layer} hidden={!map}>
	{#each SPOTS as spot (spot.id)}
		{@const height = now[spot.id].heightM}
		{@const place = places[spot.id]}
		{@const label = labels[spot.id]}
		{#if place}
			<button
				type="button"
				class="pin"
				class:active={spot.id === activeId}
				data-label={surfLabel(height, spot.minLabel)}
				style:left={`${place.x}px`}
				style:top={`${place.y}px`}
				title={spot.name}
				onclick={() => {
					onselect(spot.id);
					comeCloser(spot.id);
				}}
			>
				<span class="sr-only">{spot.name}, {height.toFixed(1)} m</span>
				{#if label}
					<span
						class="pill"
						style:left={`${label.x}px`}
						style:top={`${label.y}px`}
						style:--size={`${badge(height)}px`}
						aria-hidden="true"
					>
						<span class="badge">
							<svg viewBox="0 0 68 41">
								<path
									d="M1 40C17 39 29 33 29 23 29 15 22 11 15 14 10 16 8 20 7 25 3 12 13 1 29 1 46 1 47 28 67 40Z"
								/>
							</svg>
						</span>
						{#if spot.id === activeId}{spot.name}{/if}
						<b>{height.toFixed(1)}{spot.id === activeId ? ' m' : ''}</b>
					</span>
				{/if}
			</button>
		{/if}
	{/each}
</div>

<style>
	/* At a screen scale of 1.25 or 1.5, thin lines show between the tiles. A bigger tile covers them. */
	.tiles :global(img[src*='/maps/vt']) {
		width: 256.6px !important;
		height: 256.6px !important;
	}
	.tools button {
		display: grid;
		place-items: center;
		min-width: 2.25rem;
		height: 2.25rem;
		padding-inline: 0.5rem;
		border-radius: 999px;
		background: oklch(1 0 0 / 0.15);
		cursor: pointer;
		transition: background-color 150ms ease-out;
	}
	.tools button:not([aria-label]) {
		padding-inline: 0.875rem;
	}
	.tools button:hover {
		background: oklch(1 0 0 / 0.25);
	}
	.pins {
		position: absolute;
	}
	/* The button is wider than its dot, so a thumb can tap it. */
	.pin {
		position: absolute;
		width: 1.75rem;
		height: 1.75rem;
		translate: -50% -50%;
		border-radius: 50%;
		cursor: pointer;
	}
	.pin::before {
		content: '';
		position: absolute;
		inset: 0.5rem;
		border: 2px solid var(--background);
		border-radius: 50%;
		background: var(--label);
	}
	.pin:hover {
		z-index: 2;
	}
	.pin.active {
		z-index: 3;
	}
	.pill {
		position: absolute;
		display: flex;
		align-items: center;
		gap: 0.375rem;
		margin: 0.875rem;
		padding: 0.25rem 0.625rem 0.25rem 0.25rem;
		border-radius: 999px;
		translate: -50% -50%;
		font-family: var(--font-sans);
		font-size: 0.9375rem;
		font-weight: 600;
		line-height: 1;
		white-space: nowrap;
		color: var(--foreground);
		background: var(--background);
		box-shadow: 0 1px 4px oklch(0.24 0.05 240 / 0.35);
	}
	.pin:hover .pill {
		background: var(--card);
	}
	.pin.active .pill {
		padding-right: 0.875rem;
		color: var(--background);
		background: var(--foreground);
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
		width: 66%;
		fill: var(--label-ink);
	}
	b {
		font-family: var(--font-display);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
</style>
