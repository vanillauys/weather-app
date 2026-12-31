<script lang="ts" module>
	// Google counts each new map as one load, so the app makes one map and keeps it.
	interface GoogleMap {
		setCenter(at: { lat: number; lng: number }): void;
		setZoom(zoom: number): void;
	}
	interface Maps {
		Map: new (el: HTMLElement, options: Record<string, unknown>) => GoogleMap;
	}
	let loading: Promise<Maps> | null = null;
	let kept: { el: HTMLDivElement; map: GoogleMap } | null = null;

	function loadMaps(key: string): Promise<Maps> {
		loading ??= new Promise((resolve, reject) => {
			const page = window as unknown as Record<string, unknown>;
			page.surfMapReady = () => resolve((page.google as { maps: Maps }).maps);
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
	import NavigationIcon from '@lucide/svelte/icons/navigation';
	import SatelliteIcon from '@lucide/svelte/icons/satellite';
	import { env } from '$env/dynamic/public';
	import { Button } from '$lib/components/ui/button';
	import { onMap, PICTURES } from '$lib/surf/coast-map';
	import { SPOTS, type SurfSpot } from '$lib/surf/spots';

	let { spot }: { spot: SurfSpot } = $props();

	const pictures = PICTURES.map(({ file, west, east, north, south, zoom }) => {
		const from = onMap({ lat: north, lon: west });
		const to = onMap({ lat: south, lon: east });
		return { file, zoom, ...from, w: to.x - from.x, h: to.y - from.y };
	});
	const here = $derived(onMap(spot));
	/** The last picture that has the beach also has the most detail. */
	const picture = $derived(
		pictures.findLast(
			({ x, y, w, h }) => here.x > x + 12 && here.x < x + w - 12 && here.y > y + 8 && here.y < y + h - 8
		)!
	);
	/** Screen pixels for each pixel of the first picture. A picture with less detail stays smaller. */
	const size = $derived(Math.min(9, 1.5 * 2 ** (picture.zoom - PICTURES[0].zoom)));
	const others = $derived(
		SPOTS.filter((other) => other !== spot).map((other) => {
			const { x, y } = onMap(other);
			return { id: other.id, name: other.name, x: (x - here.x) * size, y: (y - here.y) * size };
		})
	);

	/** The beach that shows the photo from above. Another beach starts with the map again. */
	let openId = $state<string | null>(null);
	let failed = $state(false);
	const open = $derived(openId === spot.id);

	function satellite(host: HTMLElement) {
		let gone = false;
		failed = false;
		const center = { lat: spot.lat, lng: spot.lon };
		loadMaps(env.PUBLIC_GOOGLE_MAPS_API_KEY!).then(
			(maps) => {
				if (gone) return;
				if (!kept) {
					const el = document.createElement('div');
					el.style.cssText = 'width:100%;height:100%';
					const map = new maps.Map(el, {
						center,
						zoom: 16,
						mapTypeId: 'satellite',
						disableDefaultUI: true,
						zoomControl: true,
						gestureHandling: 'cooperative',
						backgroundColor: '#1f6a80'
					});
					kept = { el, map };
				}
				host.append(kept.el);
				kept.map.setCenter(center);
				kept.map.setZoom(16);
			},
			() => (failed = true)
		);
		return () => {
			gone = true;
			kept?.el.remove();
		};
	}
</script>

<section aria-label={`The place of ${spot.name}`}>
	{#if open}
		<!-- The name of Google and the credits stay in view, so these corners are not round. -->
		<div class="h-64 overflow-hidden rounded-t-3xl bg-[#1f6a80]" {@attach satellite}>
			{#if failed}<p class="p-6 text-[#e2f1f1]">The photo did not load.</p>{/if}
		</div>
	{:else}
		<div class="relative h-44 overflow-hidden rounded-3xl bg-[#1f6a80]" aria-hidden="true">
			<div class="absolute top-1/2 left-1/2">
				<img
					src={`/surf/${picture.file}.webp`}
					alt=""
					loading="lazy"
					class="absolute max-w-none"
					style:left={`${(picture.x - here.x) * size}px`}
					style:top={`${(picture.y - here.y) * size}px`}
					style:width={`${picture.w * size}px`}
					style:height={`${picture.h * size}px`}
				/>
				{#each others as { id, x, y } (id)}
					<i
						class="absolute size-2.5 -translate-1/2 rounded-full border-2 border-background bg-foreground/60"
						style:left={`${x}px`}
						style:top={`${y}px`}
					></i>
				{/each}
				<i class="absolute size-5 -translate-1/2 rounded-full border-[3px] border-background bg-(--time) shadow-md"></i>
			</div>
		</div>
	{/if}
	<div class="mt-3 flex flex-wrap gap-2">
		<Button
			href={`https://www.google.com/maps/dir/?api=1&destination=${spot.lat},${spot.lon}`}
			target="_blank"
			rel="noreferrer"
			variant="outline"
			class="h-11 flex-1 text-base"
		>
			<NavigationIcon data-icon="inline-start" />
			Directions
		</Button>
		{#if env.PUBLIC_GOOGLE_MAPS_API_KEY}
			<Button
				variant="outline"
				class="h-11 flex-1 text-base"
				aria-pressed={open}
				onclick={() => (openId = open ? null : spot.id)}
			>
				<SatelliteIcon data-icon="inline-start" />
				{open ? 'Show the map' : 'See from above'}
			</Button>
		{/if}
	</div>
</section>
