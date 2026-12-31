<script lang="ts">
	import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
	import ListIcon from '@lucide/svelte/icons/list';
	import MapIcon from '@lucide/svelte/icons/map';
	import { onMount, tick } from 'svelte';
	import { flip } from 'svelte/animate';
	import { MediaQuery } from 'svelte/reactivity';
	import SurfCredit from '$lib/components/surf-credit.svelte';
	import SurfMap from '$lib/components/surf-map.svelte';
	import SurfRow from '$lib/components/surf-row.svelte';
	import SurfTimeline from '$lib/components/surf-timeline.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as ToggleGroup from '$lib/components/ui/toggle-group';
	import { motionOk } from '$lib/motion/gsap';
	import { SPOTS, type SurfSpot } from '$lib/surf/spots';
	import { getSurfView } from '$lib/surf/view.svelte';
	import { surfLabel, type SurfLabel } from '$lib/surf/waves';
	import { HOUR_MS } from '$lib/weather/timeline';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const view = getSurfView();

	const at = (ms: number) => Math.round((ms - data.coast.firstMs) / HOUR_MS);
	/** The forecast of each beach at the time on the timeline. */
	const now = $derived.by(() => {
		const hour = at(view.ms);
		return Object.fromEntries(
			Object.entries(data.coast.spots).map(([id, lists]) => [
				id,
				Object.fromEntries(
					Object.entries(lists).map(([name, values]) => [name, values[hour]])
				) as Record<keyof typeof lists, number>
			])
		);
	});

	const WATER = 44;
	/** The height of a picture in pixels, without the water and the line of text at the top. */
	const WAVE_SPACE = 176 - WATER - 40;
	// All the pictures have one scale for all five days, so a bigger wave always looks bigger.
	const scale = $derived(
		WAVE_SPACE /
			(1.08 * Math.max(...Object.values(data.coast.spots).flatMap(({ heightM }) => heightM)))
	);
	let openId = $state<string | null>(null);

	const wide = new MediaQuery('min-width: 64rem', false);
	const hover = new MediaQuery('hover: hover', false);

	const NOTES: Record<SurfLabel, string> = {
		Gentle: 'Small waves. Best for a beginner.',
		Medium: 'For surfers with some practice.',
		Powerful: 'For experienced surfers only.'
	};
	type Item = { id: string; title: string; note?: string; label?: SurfLabel; spot?: SurfSpot };
	const items = $derived.by((): Item[] => {
		const rows = SPOTS.map((spot) => {
			const height = data.coast.spots[spot.id].heightM[at(view.settledMs)];
			return { spot, height, label: surfLabel(height, spot.minLabel) };
		});
		const groups: [Omit<Item, 'id'>, typeof rows][] =
			view.order === 'size'
				? (Object.keys(NOTES) as SurfLabel[]).map((label) => [
						{ title: label, note: NOTES[label], label },
						rows.filter((row) => row.label === label).sort((a, b) => a.height - b.height)
					])
				: [...new Set(SPOTS.map((spot) => spot.area))].map((area) => [
						{ title: area },
						rows.filter((row) => row.spot.area === area)
					]);
		return groups
			.filter(([, inside]) => inside.length)
			.flatMap(([heading, inside]) => [
				{ id: `group-${heading.title}`, ...heading },
				...inside.map(({ spot }) => ({ id: spot.id, title: spot.name, spot }))
			]);
	});
	const firstId = $derived(items.find((item) => item.spot)!.id);
	const activeId = $derived(view.activeId ?? firstId);

	let list: HTMLUListElement;
	let settling: ReturnType<typeof setTimeout>;

	function show(id: string, behavior: ScrollBehavior) {
		const item = list.querySelector<HTMLElement>(`[data-id="${id}"]`)!;
		const space = list.clientHeight - item.offsetHeight;
		list.scrollTo({ left: item.offsetLeft - 16, top: item.offsetTop - space / 2, behavior });
	}

	/** After a swipe, the map goes to the first beach in view. A mouse selects with the pointer. */
	function follow() {
		clearTimeout(settling);
		if (wide.current ? hover.current : view.mode === 'list') return;
		settling = setTimeout(() => {
			const spots = [...list.querySelectorAll<HTMLElement>('[data-id]')];
			const gap = (el: HTMLElement) =>
				wide.current
					? Math.abs(el.offsetTop + el.offsetHeight / 2 - list.scrollTop - list.clientHeight / 2)
					: Math.abs(el.offsetLeft - 16 - list.scrollLeft);
			const nearest = spots.reduce((best, el) => (gap(el) < gap(best) ? el : best));
			view.activeId = nearest.dataset.id!;
		}, 120);
	}

	function select(id: string) {
		view.activeId = id;
		show(id, motionOk() ? 'smooth' : 'instant');
	}

	async function setMode(mode: typeof view.mode) {
		view.mode = mode;
		await tick();
		show(activeId, 'instant');
	}

	function setOrder(order: typeof view.order) {
		view.order = order;
		view.activeId = null;
		list.scrollTo({ left: 0, top: 0 });
	}

	onMount(() => {
		if (view.activeId) show(view.activeId, 'instant');
		return () => clearTimeout(settling);
	});
</script>

<svelte:head>
	<title>Surf in South Africa: how big are the waves?</title>
	<meta
		name="description"
		content="See how big the waves are at 26 surf beaches in South Africa, next to a surfer."
	/>
</svelte:head>

{#snippet choice(
	name: string,
	options: [string, string, typeof ListIcon?][],
	get: () => string,
	set: (value: string) => void
)}
	<ToggleGroup.Root
		type="single"
		aria-label={name}
		spacing={1}
		class="rounded-4xl bg-muted p-0.5"
		bind:value={get, (value) => value && set(value)}
	>
		{#each options as [value, text, Icon] (value)}
			<ToggleGroup.Item
				{value}
				class="h-10 gap-1.5 px-3.5 text-sm font-semibold data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
			>
				{#if Icon}<Icon class="size-4" aria-hidden="true" />{/if}
				{text}
			</ToggleGroup.Item>
		{/each}
	</ToggleGroup.Root>
{/snippet}
{#snippet orderChoice()}
	{@render choice(
		'Order of the beaches',
		[['size', 'Small first'], ['coast', 'Along the coast']],
		() => view.order,
		(order) => setOrder(order as typeof view.order)
	)}
{/snippet}

<!-- A phone shows the list, or the map with a row to swipe. A wide screen shows the map and the list. -->
<main
	class={[
		'grid h-dvh grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-[auto_minmax(0,1fr)_auto]',
		view.mode === 'map' ? 'grid-rows-[auto_minmax(0,1fr)_auto_auto]' : 'grid-rows-[auto_minmax(0,1fr)_auto]'
	]}
>
	<header class="flex items-center gap-3 px-4 py-3 lg:col-start-2 lg:row-start-1 lg:gap-4 lg:px-7 lg:pt-5">
		<Button
			href="/"
			variant="outline"
			size="lg"
			class="h-11 text-base max-lg:size-11 max-lg:px-0"
			aria-label="Weather"
		>
			<ChevronLeftIcon class="size-5" />
			<span class="max-lg:hidden">Weather</span>
		</Button>
		<h1 class="mr-auto font-display text-3xl font-bold">Surf</h1>
		<div class="lg:hidden">
			{@render choice(
				'View',
				[['list', 'List', ListIcon], ['map', 'Map', MapIcon]],
				() => view.mode,
				(mode) => setMode(mode as typeof view.mode)
			)}
		</div>
		<div class="max-lg:hidden">{@render orderChoice()}</div>
	</header>

	<div
		class={[
			'min-h-0 px-4 pb-3 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:py-4 lg:pr-0',
			view.mode === 'list' && 'max-lg:hidden'
		]}
	>
		<SurfMap
			{now}
			{activeId}
			{openId}
			shown={wide.current || view.mode === 'map'}
			overview={wide.current && !view.activeId}
			onselect={select}
		/>
	</div>

	<ul
		bind:this={list}
		onscroll={follow}
		class={[
			'list relative grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] content-start items-start gap-4 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-8 [scrollbar-width:thin] lg:col-start-2 lg:row-start-2 lg:px-7',
			view.mode === 'map' &&
				'strip max-lg:flex max-lg:snap-x max-lg:snap-mandatory max-lg:scroll-pl-4 max-lg:overflow-x-auto max-lg:overflow-y-hidden max-lg:pt-1.5 max-lg:pb-4 max-lg:[scrollbar-width:none]'
		]}
	>
		<li class="col-span-full pt-1 lg:hidden [.strip>&]:hidden">{@render orderChoice()}</li>
		{#each items as item (item.id)}
			<li
				class={item.spot
					? 'min-w-0 max-lg:[.strip>&]:w-[min(20rem,calc(100%-3rem))] max-lg:[.strip>&]:flex-none max-lg:[.strip>&]:snap-start'
					: 'sticky top-0 z-10 col-span-full -mx-4 flex items-baseline gap-2.5 bg-background px-4 pt-5 pb-3 -mb-2 lg:-mx-7 lg:px-7 max-lg:[.strip>&]:hidden'}
				data-id={item.spot?.id}
				animate:flip={{ duration: () => (motionOk() ? 300 : 0) }}
			>
				{#if item.spot}
					{@const id = item.spot.id}
					<SurfRow
						spot={item.spot}
						now={now[id]}
						{scale}
						depth={WATER}
						active={id === activeId}
						bind:open={() => openId === id, (open) => (openId = open ? id : null)}
						onactive={() => (view.activeId = id)}
					/>
				{:else}
					{#if item.label}
						<i class="size-2.5 rounded-full bg-(--label)" data-label={item.label}></i>
					{/if}
					<h2 class="font-display text-lg font-bold">{item.title}</h2>
					<span class="text-sm text-muted-foreground">{item.note}</span>
				{/if}
			</li>
		{/each}
		<!-- The last beach can also stop at the left side of a phone. -->
		<li class="hidden w-12 flex-none max-lg:[.strip>&]:block" aria-hidden="true"></li>
	</ul>

	<div class="border-t px-4 pt-3 pb-2 lg:col-span-2 lg:px-7">
		<SurfTimeline />
		<SurfCredit />
	</div>
</main>

<style>
	/* The beach that the map shows. The list of a phone has no map next to it. */
	.list :global([data-active]) {
		outline: 2px solid var(--foreground);
		outline-offset: 3px;
	}
	@media (width < 64rem) {
		.list:not(.strip) :global([data-active]) {
			outline: none;
		}
	}
</style>
