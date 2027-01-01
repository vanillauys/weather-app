<script lang="ts">
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { preloadData } from '$app/navigation';
	import { Button } from '$lib/components/ui/button';
	import * as Collapsible from '$lib/components/ui/collapsible';
	import type { Beach, CoastSpot } from '$lib/server/surf';
	import { goodWind } from '$lib/surf/answer';
	import type { SurfSpot } from '$lib/surf/spots';
	import { getSurfView, SAST_SECONDS } from '$lib/surf/view.svelte';
	import { bodyHeight, longestRun, surfAt, surfLabel, tideTurns } from '$lib/surf/waves';
	import { fmtTime } from '$lib/weather/format';
	import SurfAir from './surf-air.svelte';
	import SurfHours from './surf-hours.svelte';
	import SurfScene from './surf-scene.svelte';
	import SurfWind from './surf-wind.svelte';

	interface Props {
		spot: SurfSpot;
		/** The forecast of this beach at an hour. */
		at: (ms: number) => Record<keyof CoastSpot, number>;
		/** The biggest wave on the coast in five days. All the pictures of one size have one scale. */
		mostM: number;
		small: boolean;
		active: boolean;
		/** The row below the map has no space for an open card. */
		opens: boolean;
		open: boolean;
		onactive: () => void;
	}
	let { spot, at, mostM, small, active, opens, open = $bindable(), onactive }: Props = $props();

	const view = getSurfView();
	let inView = $state(false);
	/** Many cards are not in view. They change only after the user lets the slider go. */
	const ms = $derived(inView ? view.ms : view.settledMs);
	const now = $derived(at(ms));
	const href = $derived(`/surf/${spot.id}`);
	const label = $derived(surfLabel(now.heightM, spot.minLabel));
	const time = (ms: number) => fmtTime(ms, SAST_SECONDS);
	const big = $derived(!small || open);
	const front = $derived(big ? 44 : 24);
	const scale = $derived((big ? 112 : 78) / (1.08 * mostM));

	let beach = $state.raw<Beach | null>(null);

	// The page of the beach has the same data, so it also opens at once after this.
	$effect(() => {
		if (!open || beach) return;
		void preloadData(href).then((result) => {
			if (result.type === 'loaded') beach = result.data.beach as Beach;
		});
	});

	/** The hours with the full colour in the chart. */
	const good = $derived(longestRun(view.day.ahead, (ms) => goodWind(spot, at(ms))));
	const facts = $derived([
		['Good wind', good ? `${time(good.startMs)}–${time(good.endMs)}` : 'No hours'],
		['Between waves', beach && `${Math.round(surfAt(beach.hours, view.ms).periodS)} s`],
		...(beach
			? tideTurns(beach.hours, view.ms)
					.slice(0, 1)
					.map(({ kind, ms }) => [`${kind} tide`, time(ms)])
			: [['Tide', null]])
	]);
</script>

<Collapsible.Root
	bind:open
	onmouseenter={onactive}
	onfocusin={onactive}
	onclickcapture={onactive}
	data-active={active || undefined}
	class="group/card overflow-hidden rounded-3xl bg-card"
>
	<SurfScene
		{spot}
		{ms}
		bind:inView
		{now}
		{scale}
		{front}
		back={big ? 20 : 12}
		at={big ? 55 : 46}
		lively={big || active}
		morph={active}
		class={big ? 'h-48' : 'h-32'}
	>
		<!-- Each number stands where it is true: in the sky, in the wind, and in the water. -->
		<a
			{href}
			class={['absolute inset-0 rounded-3xl outline-offset-[-4px]', big ? 'px-5 pt-4' : 'px-4 pt-3']}
			data-sveltekit-preload-data="tap"
		>
			<h3 class={['font-display font-bold', big ? 'text-lg leading-6' : 'truncate leading-5']}>
				{spot.name}
			</h3>
			<p
				class={[
					'flex items-center font-display leading-none font-bold tabular-nums',
					big ? 'mt-1.5 gap-2.5 text-4xl' : 'mt-1 gap-2 text-2xl'
				]}
			>
				<i class={['rounded-full bg-(--label)', big ? 'size-3' : 'size-2.5']} data-label={label}></i>
				{now.heightM.toFixed(1)} m
				<span class="sr-only">, {bodyHeight(now.heightM)}, {label}</span>
			</p>
			{#if big}
				<div class="mt-2.5 text-sm font-medium">
					<SurfWind {spot} windKmh={now.windKmh} windDeg={now.windDeg} />
					<div class="absolute top-4.5 right-5">
						<SurfAir cloudPercent={now.cloudPercent} airC={now.airC} uv={now.uv} />
					</div>
				</div>
				<p
					class="absolute inset-x-0 bottom-0 flex items-center px-5 text-sm font-medium text-[#e2f1f1] tabular-nums"
					style:height={`${front}px`}
				>
					Sea {now.waterC}°
				</p>
			{/if}
		</a>
		{#if opens}
			<Collapsible.Trigger
				class={[
					'absolute right-0 bottom-0 grid cursor-pointer place-items-center text-[#e2f1f1] outline-offset-[-6px]',
					big ? 'size-12' : 'h-10 w-11'
				]}
				aria-label={`${open ? 'Close' : 'Show more of'} ${spot.name}`}
			>
				<span
					class={[
						'grid place-items-center rounded-full bg-[#0e3a52]/60 transition-colors hover:bg-[#0e3a52]',
						big ? 'size-7' : 'size-6'
					]}
				>
					<ChevronDownIcon
						class={['size-4 transition-transform duration-300 motion-reduce:transition-none', open && 'rotate-180']}
					/>
				</span>
			</Collapsible.Trigger>
		{/if}
	</SurfScene>

	<Collapsible.Content>
		<div class="grid gap-x-8 gap-y-5 p-5 sm:grid-cols-2">
			<SurfHours {spot} {at} class="h-24" />
			<div class="grid content-between gap-4">
				<dl class="flex justify-between gap-3 whitespace-nowrap tabular-nums [&_dd]:mt-0.5 [&_dd]:font-semibold [&_dt]:text-sm [&_dt]:text-muted-foreground">
					{#each facts as [name, value] (name)}
						<div>
							<dt>{name}</dt>
							<dd>{value ?? '…'}</dd>
						</div>
					{/each}
				</dl>
				<p class="leading-snug">{spot.advice}</p>
			</div>
			<Button {href} size="lg" class="h-11 text-base sm:col-span-2">
				Open {spot.name}
				<ChevronRightIcon data-icon="inline-end" />
			</Button>
		</div>
	</Collapsible.Content>
</Collapsible.Root>
