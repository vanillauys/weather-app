<script lang="ts">
	import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
	import ListIcon from '@lucide/svelte/icons/list';
	import MapIcon from '@lucide/svelte/icons/map';
	import { onMount, tick } from 'svelte';
	import { flip } from 'svelte/animate';
	import { MediaQuery } from 'svelte/reactivity';
	import CoastMap from '$lib/components/coast-map.svelte';
	import SurfAnswer from '$lib/components/surf-answer.svelte';
	import SurfCard from '$lib/components/surf-card.svelte';
	import SurfCredit from '$lib/components/surf-credit.svelte';
	import SurfRegions from '$lib/components/surf-regions.svelte';
	import SurfTimeline from '$lib/components/surf-timeline.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as ToggleGroup from '$lib/components/ui/toggle-group';
	import { motionOk } from '$lib/motion/gsap';
	import { beginnerChoices, momentOf } from '$lib/surf/answer';
	import { regionOf, spotsIn } from '$lib/surf/coast-map';
	import { findSpot, SPOTS, type SurfSpot } from '$lib/surf/spots';
	import { getSurfView } from '$lib/surf/view.svelte';
	import { surfLabel, type SurfLabel } from '$lib/surf/waves';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const view = getSurfView();

	const heights = $derived(
		Object.fromEntries(SPOTS.map(({ id }) => [id, momentOf(data.coast, id, view.ms).heightM]))
	);
	const mostM = $derived(Math.max(...Object.values(data.coast.spots).flatMap(({ heightM }) => heightM)));
	let openId = $state<string | null>(null);

	/** The same condition as the variant `wide` in layout.css. */
	const wide = new MediaQuery('(width >= 64rem) or ((width >= 40rem) and (height < 32rem))', false);
	const hover = new MediaQuery('hover: hover', false);
	/** The row to swipe, below the map of a phone. */
	const strip = $derived(!wide.current && view.mode === 'map');

	const spots = $derived(spotsIn(view.region));
	const choices = $derived(beginnerChoices(data.coast, spots, view.day.hours));
	/** The answer shows this beach, so the list does not show it again. */
	const answerId = $derived(strip || view.order === 'coast' ? null : choices[0]?.spot.id);

	const NOTES: Record<SurfLabel, string> = {
		Gentle: 'Small waves, best for a beginner',
		Medium: 'For surfers with some practice',
		Powerful: 'For experienced surfers only'
	};
	interface Item {
		id: string;
		title: string;
		note?: string;
		label?: SurfLabel;
		spot?: SurfSpot;
		small?: boolean;
		full?: boolean;
	}
	const items = $derived.by((): Item[] => {
		const rows = spots
			.filter((spot) => spot.id !== answerId)
			.map((spot) => {
				const height = momentOf(data.coast, spot.id, view.settledMs).heightM;
				return { spot, height, label: surfLabel(height, spot.minLabel) };
			});
		// The neighbour of a beach on the map is also its neighbour in the row.
		if (strip) return rows.map(({ spot }) => ({ id: spot.id, title: spot.name, spot }));
		const groups: [Omit<Item, 'id'>, typeof rows][] =
			view.order === 'size'
				? (Object.keys(NOTES) as SurfLabel[]).map((label) => [
						{ title: label, note: NOTES[label], label },
						rows.filter((row) => row.label === label).sort((a, b) => a.height - b.height)
					])
				: [...new Set(spots.map((spot) => spot.area))].map((area) => [
						{ title: area },
						rows.filter((row) => row.spot.area === area)
					]);
		return groups
			.filter(([, inside]) => inside.length)
			.flatMap(([heading, inside]) => [
				{ id: `group-${heading.title}`, ...heading },
				...inside.map(({ spot, label }, i) => {
					// This page is for beginners, so a beach for experts gets less space.
					const small = view.order === 'size' && label === 'Powerful';
					// An odd number of pictures starts with a wide one, so no hole stays in the grid.
					return { id: spot.id, title: spot.name, spot, small, full: !small && !i && inside.length % 2 === 1 };
				})
			]);
	});
	const activeId = $derived(
		view.activeId ?? answerId ?? choices[0]?.spot.id ?? items.find((item) => item.spot)!.id
	);

	let list: HTMLElement;
	let settling: ReturnType<typeof setTimeout>;

	function show(id: string, behavior: ScrollBehavior) {
		const item = list.querySelector<HTMLElement>(`[data-id="${id}"]`);
		if (!item) return;
		const space = list.clientHeight - item.offsetHeight;
		list.scrollTo({ left: item.offsetLeft - 16, top: item.offsetTop - space / 2, behavior });
	}

	/** After a swipe, the map goes to the first beach in view. A mouse selects with the pointer. */
	function follow() {
		clearTimeout(settling);
		if (wide.current ? hover.current : !strip) return;
		settling = setTimeout(() => {
			const gap = (el: HTMLElement) =>
				wide.current
					? Math.abs(el.offsetTop + el.offsetHeight / 2 - list.scrollTop - list.clientHeight / 2)
					: Math.abs(el.offsetLeft - 16 - list.scrollLeft);
			const nearest = [...list.querySelectorAll<HTMLElement>('[data-id]')].reduce((best, el) =>
				gap(el) < gap(best) ? el : best
			);
			view.activeId = nearest.dataset.id!;
		}, 120);
	}

	async function select(id: string) {
		const spot = findSpot(id)!;
		if (!spots.includes(spot)) view.openRegion(regionOf(spot));
		view.activeId = id;
		await tick();
		show(id, motionOk() ? 'smooth' : 'instant');
	}

	async function setOpen(id: string | null) {
		openId = id;
		if (!id) return;
		await tick();
		show(id, motionOk() ? 'smooth' : 'instant');
	}

	async function setMode(mode: typeof view.mode) {
		view.mode = mode;
		await tick();
		show(activeId, 'instant');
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

<!-- A phone shows the list, or the map with a row to swipe. A wide screen shows the map and the list. -->
<main
	class={[
		'grid h-dvh grid-cols-[minmax(0,1fr)] wide:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] wide:grid-rows-[auto_minmax(0,1fr)_auto]',
		view.mode === 'map' ? 'grid-rows-[auto_minmax(0,1fr)_auto_auto]' : 'grid-rows-[auto_minmax(0,1fr)_auto]'
	]}
>
	<header class="flex items-center gap-3 px-4 py-3 wide:col-start-2 wide:row-start-1 wide:gap-4 wide:px-7 wide:pt-5">
		<Button
			href="/"
			variant="outline"
			size="lg"
			class="h-11 text-base narrow:size-11 narrow:px-0"
			aria-label="Weather"
		>
			<ChevronLeftIcon class="size-5" />
			<span class="narrow:hidden">Weather</span>
		</Button>
		<h1 class="mr-auto font-display text-3xl font-bold">Surf</h1>
		<div class="wide:hidden">
			{@render choice(
				'View',
				[['list', 'List', ListIcon], ['map', 'Map', MapIcon]],
				() => view.mode,
				(mode) => setMode(mode as typeof view.mode)
			)}
		</div>
	</header>

	<div
		class={[
			'min-h-0 px-4 pb-3 wide:col-start-1 wide:row-span-2 wide:row-start-1 wide:py-4 wide:pr-0',
			view.mode === 'list' && 'narrow:hidden'
		]}
	>
		<CoastMap {heights} {activeId} {openId} onselect={select} />
	</div>

	<div
		bind:this={list}
		onscroll={follow}
		class={[
			'list @container relative min-w-0 overscroll-contain px-4 wide:col-start-2 wide:row-start-2 wide:px-7',
			(strip || wide.current) && 'next-to-map',
			strip
				? 'snap-x snap-mandatory scroll-pl-4 overflow-x-auto overflow-y-hidden pt-1.5 pb-4 [scrollbar-width:none]'
				: 'overflow-x-hidden overflow-y-auto pb-8 [scrollbar-width:thin]'
		]}
	>
		{#if !strip}
			<div class="regions -mx-4 mb-4 wide:hidden">
				<SurfRegions class="px-4" />
			</div>
			<SurfAnswer coast={data.coast} {spots} {choices} listed={!!answerId} onselect={select} />
			<div class="mt-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<h2 class="font-display text-2xl font-bold">
					{view.region === 'Whole coast' ? 'All beaches' : view.region}
				</h2>
				{@render choice(
					'Order of the beaches',
					[['size', 'Small first'], ['coast', 'Along the coast']],
					() => view.order,
					(order) => (view.order = order as typeof view.order)
				)}
			</div>
		{/if}
		<ul class={strip ? 'flex w-max gap-3' : 'grid grid-cols-12 items-start gap-3 @lg:gap-4'}>
			{#each items as item (item.id)}
				<li
					class={!item.spot
						? 'sticky top-0 z-10 col-span-full -mx-4 -mb-1 flex items-baseline gap-2.5 bg-background px-4 pt-5 pb-2.5 wide:-mx-7 wide:px-7'
						: strip
							? 'w-[min(20rem,100vw-5rem)] flex-none snap-start'
							: item.full || openId === item.id
								? 'col-span-full'
								: item.small
									? 'col-span-6 @lg:col-span-4 @4xl:col-span-3'
									: 'col-span-full @lg:col-span-6'}
					data-id={item.spot?.id}
					animate:flip={{ duration: () => (motionOk() ? 300 : 0) }}
				>
					{#if item.spot}
						{@const id = item.spot.id}
						<SurfCard
							spot={item.spot}
							at={(ms) => momentOf(data.coast, id, ms)}
							{mostM}
							small={!!item.small}
							active={id === view.activeId}
							opens={!strip}
							bind:open={() => openId === id, (open) => setOpen(open ? id : null)}
							onactive={() => (view.activeId = id)}
						/>
					{:else}
						{#if item.label}
							<i class="size-2.5 rounded-full bg-(--label)" data-label={item.label}></i>
						{/if}
						<h3 class="font-display text-lg font-bold">{item.title}</h3>
						<span class="text-sm text-muted-foreground">{item.note}</span>
					{/if}
				</li>
			{/each}
			<!-- The last beach can also stop at the left side of a phone. -->
			{#if strip}<li class="w-12 flex-none" aria-hidden="true"></li>{/if}
		</ul>
	</div>

	<div class="border-t px-4 pt-3 pb-2 wide:col-span-2 wide:px-7">
		<SurfTimeline />
		<SurfCredit />
	</div>
</main>

<style>
	.regions {
		--chip: var(--muted);
		--chip-hover: oklch(0.89 0.02 85);
		--chip-on: var(--foreground);
		--chip-ink: var(--background);
	}
	/* The beach that the map shows. The list of a phone has no map next to it. */
	.next-to-map :global([data-active]) {
		outline: 2px solid var(--foreground);
		outline-offset: 3px;
	}
</style>
