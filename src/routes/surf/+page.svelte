<script lang="ts">
	import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
	import ListIcon from '@lucide/svelte/icons/list';
	import MapIcon from '@lucide/svelte/icons/map';
	import { onMount, tick, untrack } from 'svelte';
	import { flip } from 'svelte/animate';
	import { MediaQuery } from 'svelte/reactivity';
	import CoastMap from '$lib/components/coast-map.svelte';
	import SurfAnswer from '$lib/components/surf-answer.svelte';
	import SurfCard from '$lib/components/surf-card.svelte';
	import SurfCredit from '$lib/components/surf-credit.svelte';
	import SurfFilters from '$lib/components/surf-filters.svelte';
	import SurfHead from '$lib/components/surf-head.svelte';
	import SurfRegions from '$lib/components/surf-regions.svelte';
	import SurfTimeline from '$lib/components/surf-timeline.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as ToggleGroup from '$lib/components/ui/toggle-group';
	import { motionOk } from '$lib/motion/gsap';
	import { beginnerChoices, momentOf } from '$lib/surf/answer';
	import { regionOf, spotsIn } from '$lib/surf/coast-map';
	import { fits } from '$lib/surf/filters';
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
	/** A small phone. The map needs the space of the large cards. */
	const short = new MediaQuery('height < 40rem', false);
	const hover = new MediaQuery('hover: hover', false);
	/** The row to swipe, below the map of a phone. */
	const strip = $derived(!wide.current && view.mode === 'map');

	const matches = $derived(
		SPOTS.filter((spot) => fits(view.filters, spot, momentOf(data.coast, spot.id, view.settledMs)))
	);
	const spots = $derived(spotsIn(view.region));
	const shown = $derived(spots.filter((spot) => matches.includes(spot)));
	const choices = $derived(beginnerChoices(data.coast, spots, view.day.ahead));
	/** The answer shows this beach, so the list does not show it again. With a filter, the list is complete. */
	const answerId = $derived(
		strip || view.order === 'coast' || view.filters.length ? null : choices[0]?.spot.id
	);

	const NOTES: Record<SurfLabel, string> = {
		Gentle: 'Small waves, best for a beginner',
		Medium: 'For surfers with some practice',
		Powerful: 'For experienced surfers only'
	};
	interface Group {
		title: string;
		note?: string;
		label?: SurfLabel;
		spots: SurfSpot[];
	}
	const groups = $derived.by((): Group[] => {
		const rows = shown
			.filter((spot) => spot.id !== answerId)
			.map((spot) => {
				const height = momentOf(data.coast, spot.id, view.settledMs).heightM;
				return { spot, height, label: surfLabel(height, spot.minLabel) };
			});
		// The neighbour of a beach on the map is also its neighbour in the row.
		if (strip && rows.length) return [{ title: 'Beaches', spots: rows.map(({ spot }) => spot) }];
		const all =
			view.order === 'size'
				? (Object.keys(NOTES) as SurfLabel[]).map((label) => ({
						title: label,
						note: NOTES[label],
						label,
						spots: rows
							.filter((row) => row.label === label)
							.sort((a, b) => a.height - b.height)
							.map(({ spot }) => spot)
					}))
				: [...new Set(spots.map((spot) => spot.area))].map((area) => ({
						title: area,
						spots: rows.filter(({ spot }) => spot.area === area).map(({ spot }) => spot)
					}));
		return all.filter((group) => group.spots.length);
	});
	const activeId = $derived.by(() => {
		const best = choices[0]?.spot.id;
		const inView = shown.map(({ id }) => id);
		// The row of a phone has no answer above it.
		if (best && !strip) inView.push(best);
		return (
			[view.activeId, best].find((id) => id && inView.includes(id)) ?? groups[0]?.spots[0].id
		);
	});

	/** The filter button on the map of a phone. */
	let corner = $state({ width: 0, height: 0 });
	let list: HTMLElement;
	let settling: ReturnType<typeof setTimeout>;

	function show(id: string | undefined, behavior: ScrollBehavior) {
		const item = list.querySelector<HTMLElement>(`[data-id="${id}"]`);
		if (!item) return;
		const space = list.clientHeight - item.offsetHeight;
		list.scrollTo({ left: item.offsetLeft - 16, top: item.offsetTop - space / 2, behavior });
		showing = true;
		follow();
	}

	/** The list moves to a beach that the user selected, so the selection must not change. */
	let showing = false;

	/** After a swipe, the map goes to the first beach in view. A mouse selects with the pointer. */
	function follow() {
		clearTimeout(settling);
		settling = setTimeout(() => {
			const selected = showing;
			showing = false;
			if (selected || (wide.current ? hover.current : !strip)) return;
			const gap = (el: HTMLElement) =>
				wide.current
					? Math.abs(el.offsetTop + el.offsetHeight / 2 - list.scrollTop - list.clientHeight / 2)
					: Math.abs(el.offsetLeft - 16 - list.scrollLeft);
			const items = [...list.querySelectorAll<HTMLElement>('[data-id]')];
			if (!items.length) return;
			const nearest = items.reduce((best, el) => (gap(el) < gap(best) ? el : best));
			view.activeId = nearest.dataset.id!;
		}, 120);
	}

	async function select(id: string) {
		const spot = findSpot(id)!;
		if (!spots.includes(spot)) view.openRegion(regionOf(spot));
		if (!matches.includes(spot)) view.filters = [];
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

	// When the row gets other beaches, it goes back to the open one.
	$effect(() => {
		shown;
		untrack(() => strip && show(activeId, 'instant'));
	});

	onMount(() => {
		if (view.activeId) show(view.activeId, 'instant');
		return () => clearTimeout(settling);
	});
</script>

<SurfHead
	title="Surf in South Africa: how big are the waves?"
	description="See how big the waves are at 26 surf beaches in South Africa, next to a surfer."
/>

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
			'relative min-h-0 px-4 pb-3 wide:col-start-1 wide:row-span-2 wide:row-start-1 wide:py-4 wide:pr-0',
			view.mode === 'list' && 'narrow:hidden'
		]}
	>
		<CoastMap
			{heights}
			{matches}
			{activeId}
			{openId}
			onselect={select}
			corner={{ width: corner.width && corner.width + 16, height: corner.height && corner.height + 16 }}
		/>
		<div
			class="absolute top-3 right-7 wide:hidden"
			bind:clientWidth={corner.width}
			bind:clientHeight={corner.height}
		><SurfFilters count={shown.length} /></div>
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
				<div class="flex items-center justify-between gap-2 max-@lg:w-full">
					{@render choice(
						'Order of the beaches',
						[['size', 'Small first'], ['coast', 'Along the coast']],
						() => view.order,
						(order) => (view.order = order as typeof view.order)
					)}
					<SurfFilters count={shown.length} />
				</div>
			</div>
		{/if}
		{#if strip}<h2 class="sr-only">Beaches</h2>{/if}
		{#if !shown.length}
			<div class={['rounded-3xl bg-card p-6', !strip && 'mt-5']}>
				<p class="font-display text-xl font-bold">No beach fits these filters</p>
				<p class="mt-1 text-muted-foreground">Remove a filter, or choose another time.</p>
				<Button class="mt-4 h-11 px-5 text-base" onclick={() => (view.filters = [])}>Clear the filters</Button>
			</div>
		{/if}
		{#each groups as { title, note, label, spots: inside } (title)}
			<!-- This page is for beginners, so a beach for experts gets less space. -->
			{@const small = label === 'Powerful'}
			<section aria-label={title}>
				{#if !strip}
					<div class="sticky top-0 z-10 -mx-4 flex items-baseline gap-2.5 bg-background px-4 pt-5 pb-3 wide:-mx-7 wide:px-7">
						{#if label}
							<i class="size-2.5 rounded-full bg-(--label)" data-label={label}></i>
						{/if}
						<h3 class="font-display text-lg font-bold">{title}</h3>
						<span class="text-sm text-muted-foreground">{note}</span>
					</div>
				{/if}
				<ul
					class={strip
						? 'flex w-max gap-3'
						: 'grid grid-flow-dense grid-cols-12 items-start gap-3 pb-3 @lg:gap-4 @lg:pb-4'}
				>
					{#each inside as spot, i (spot.id)}
						{@const { id } = spot}
						<li
							class={strip
								? 'w-[min(20rem,100vw-5rem)] flex-none snap-start'
								: openId === id
									? 'col-span-full'
									: small
										? 'col-span-6 @lg:col-span-4 @4xl:col-span-3'
										: // An odd number of pictures starts with a wide one, so no hole stays in the grid.
											!i && inside.length % 2
											? 'col-span-full'
											: 'col-span-full @lg:col-span-6'}
							data-id={id}
							animate:flip={{ duration: () => (motionOk() ? 300 : 0) }}
						>
							<SurfCard
								{spot}
								at={(ms) => momentOf(data.coast, id, ms)}
								{mostM}
								small={small || (strip && short.current)}
								active={id === (strip ? activeId : view.activeId)}
								opens={!strip}
								bind:open={() => openId === id, (open) => setOpen(open ? id : null)}
								onactive={() => (view.activeId = id)}
							/>
						</li>
					{/each}
					<!-- The last beach can also stop at the left side of a phone. -->
					{#if strip}<li class="w-[max(3.25rem,100vw-21.75rem)] flex-none" aria-hidden="true"></li>{/if}
				</ul>
			</section>
		{/each}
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
