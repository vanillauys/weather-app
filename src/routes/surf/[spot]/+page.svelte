<script lang="ts">
	import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import SunriseIcon from '@lucide/svelte/icons/sunrise';
	import { goto } from '$app/navigation';
	import SurfAir from '$lib/components/surf-air.svelte';
	import SurfCamera from '$lib/components/surf-camera.svelte';
	import SurfCredit from '$lib/components/surf-credit.svelte';
	import SurfTimeline from '$lib/components/surf-timeline.svelte';
	import SurfWind from '$lib/components/surf-wind.svelte';
	import * as Accordion from '$lib/components/ui/accordion';
	import { Button } from '$lib/components/ui/button';
	import * as Item from '$lib/components/ui/item';
	import WavePicture from '$lib/components/wave-picture.svelte';
	import { placeOf, SPOTS } from '$lib/surf/spots';
	import { getSurfView, SAST_SECONDS } from '$lib/surf/view.svelte';
	import {
		bestHours,
		breakerHeight,
		surfAt,
		surfLabel,
		tideTurns,
		waveWords
	} from '$lib/surf/waves';
	import { compass, fmtTime } from '$lib/weather/format';
	import { skyCss, skyFor } from '$lib/weather/sky';
	import { sunAt } from '$lib/weather/sun';
	import { conditionsAt } from '$lib/weather/timeline';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const view = getSurfView();
	const time = (ms: number) => fmtTime(ms, SAST_SECONDS);

	const spot = $derived(data.spot);
	const hours = $derived(data.beach.hours);
	const heightAt = (ms: number) => {
		const { openM, periodS, fromDeg } = surfAt(hours, ms);
		return breakerHeight(openM, periodS, fromDeg, spot.facingDeg);
	};
	const surf = $derived(surfAt(hours, view.ms));
	const height = $derived(heightAt(view.ms));
	const label = $derived(surfLabel(height, spot.minLabel));
	const wear = $derived(
		[
			surf.waterC < 20 ? 'Long wetsuit' : surf.waterC < 23 ? 'Short wetsuit' : 'Swimwear',
			surf.uv >= 3 ? ' and sunscreen' : ''
		].join('')
	);
	const tides = $derived(tideTurns(hours, view.ms).slice(0, 2));
	const best = $derived(
		bestHours(hours, spot.facingDeg, view.day.hours[0], view.day.hours.at(-1)!)
	);
	const day = $derived(view.day.label === 'Today' ? 'today' : `on ${view.day.longLabel.split(' ')[0]}`);
	const sky = $derived(
		skyCss(skyFor(sunAt(placeOf(spot), view.ms).altitude, conditionsAt(data.weather, view.ms)))
	);

	const at = $derived(SPOTS.indexOf(SPOTS.find(({ id }) => id === spot.id)!));
	const neighbours = $derived([
		{ way: 'Previous', beach: SPOTS[at - 1], Icon: ChevronLeftIcon },
		{ way: 'Next', beach: SPOTS[at + 1], Icon: ChevronRightIcon }
	]);

	$effect(() => {
		// The list opens at this beach when the user goes back.
		view.activeId = spot.id;
	});

	let hero = $state({ width: 0, height: 0 });
	/** The height of the text on the sky. */
	let head = $state(0);
	const WATER = 56;
	const most = $derived(Math.max(...view.days.flatMap((day) => day.hours.map(heightAt))));
	/** The biggest wave of the five days fills the space below the text. */
	const scale = $derived((hero.height - head - WATER) / Math.max(2.8, most * 1.08));

	let start: Touch | null = null;
	function swipe(event: TouchEvent) {
		const end = event.changedTouches[0];
		if (!start) return;
		const [x, y] = [end.clientX - start.clientX, end.clientY - start.clientY];
		start = null;
		if (Math.abs(x) < 60 || Math.abs(y) > Math.abs(x) / 2) return;
		const { beach } = neighbours[x > 0 ? 0 : 1];
		if (beach) void goto(`/surf/${beach.id}`);
	}
</script>

<svelte:head>
	<title>{spot.name} surf: {height.toFixed(1)} m, {label.toLowerCase()}</title>
	<meta
		name="description"
		content={`${spot.name}, ${spot.area}. ${waveWords(height)}, ${Math.round(surf.windKmh)} km/h of wind, water of ${Math.round(surf.waterC)} °C. ${spot.advice}`}
	/>
</svelte:head>

{#snippet fact(name: string, value: string, words = '')}
	<div class="grid grid-cols-[8.5rem_1fr] items-baseline py-4">
		<dt class="text-muted-foreground">{name}</dt>
		<dd>
			<span class="font-display text-xl font-bold tabular-nums">{value}</span>
			<span class="block text-sm">{words}</span>
		</dd>
	</div>
{/snippet}

<main class="grid h-dvh grid-rows-[minmax(0,1fr)_auto]">
	<div class="overflow-y-auto lg:grid lg:grid-cols-[minmax(0,1fr)_30rem] lg:overflow-hidden">
		<!-- A swipe goes to the next beach. The arrow buttons do the same. -->
		<div
			class="relative h-104 overflow-hidden bg-linear-to-b from-(--sky-top) via-(--sky-mid) to-(--sky-low) text-(--ink-upper) lg:h-full"
			style={sky.style}
			role="presentation"
			bind:clientWidth={hero.width}
			bind:clientHeight={hero.height}
			ontouchstart={(event) => (start = event.touches[0])}
			ontouchend={swipe}
		>
			{#if hero.height}
				<div class="absolute inset-x-0 top-0" style:bottom={`${WATER}px`}>
					<WavePicture heightM={height} hollow={spot.hollow} {scale} x={hero.width * 0.25} />
				</div>
			{/if}
			<div class="relative p-4 lg:p-6" bind:clientHeight={head}>
				<nav class="flex items-center gap-2" aria-label="Beaches">
					<Button href="/surf" variant="outline" size="lg" class="mr-auto h-11 text-base text-foreground">
						<ChevronLeftIcon data-icon="inline-start" />
						All beaches
					</Button>
					{#each neighbours as { way, beach, Icon } (way)}
						<Button
							href={beach ? `/surf/${beach.id}` : undefined}
							disabled={!beach}
							variant="outline"
							size="icon-lg"
							class="size-11 text-foreground"
							aria-label={beach ? `${way} beach: ${beach.name}` : `No ${way.toLowerCase()} beach`}
							data-sveltekit-replacestate
						>
							<Icon class="size-5" />
						</Button>
					{/each}
				</nav>
				<h1 class="mt-3 font-display text-3xl leading-tight font-bold lg:mt-8 lg:text-5xl">
					{spot.name}
				</h1>
				<div class="flex flex-wrap items-center gap-x-4 lg:gap-x-6">
					<p class="flex items-center gap-2.5 font-display text-5xl leading-tight font-bold tabular-nums lg:text-8xl">
						<i class="size-3.5 rounded-full bg-(--label) lg:size-6" data-label={label}></i>
						{height.toFixed(1)} m
					</p>
					<p class="leading-tight font-semibold lg:text-2xl">
						{label}<br />{waveWords(height)}
					</p>
				</div>
				<div class="mt-1 flex flex-wrap gap-x-5 font-medium lg:mt-3 lg:text-xl">
					<SurfWind {spot} windKmh={surf.windKmh} windDeg={surf.windDeg} />
					<SurfAir cloudPercent={surf.cloudPercent} airC={surf.airC} uv={surf.uv} />
				</div>
			</div>
			<p
				class="absolute inset-x-0 bottom-0 flex items-center bg-linear-to-b from-[#1b6076] to-[#0e3a52] px-4 font-medium text-[#e2f1f1] tabular-nums lg:px-6 lg:text-xl"
				style:height={`${WATER}px`}
			>
				Sea {Math.round(surf.waterC)}°
			</p>
		</div>

		<div class="grid auto-rows-max content-start gap-6 px-5 py-6 lg:overflow-y-auto lg:p-8 lg:[scrollbar-width:thin]">
			<Item.Root variant="muted" class="rounded-3xl bg-muted">
				<Item.Media variant="icon"><SunriseIcon class="size-6" /></Item.Media>
				<Item.Content>
					{#if best}
						<Item.Title class="text-base font-semibold">
							Best {day}: {time(best.startMs)}–{time(best.endMs)}
						</Item.Title>
						<Item.Description class="text-sm">The wind is clean, so the waves are smooth.</Item.Description>
					{:else}
						<Item.Title class="text-base font-semibold">No good hours {day}</Item.Title>
						<Item.Description class="text-sm">The wind makes the waves messy. Try another day.</Item.Description>
					{/if}
				</Item.Content>
				{#if best && (view.ms < best.startMs || view.ms > best.endMs)}
					<Item.Actions>
						<Button
							class="h-11 px-4 text-base"
							onclick={() => {
								view.look(best.startMs);
								view.settle();
							}}
						>
							Show
						</Button>
					</Item.Actions>
				{/if}
			</Item.Root>

			<p class="text-lg leading-relaxed">
				{spot.advice} <strong>Look at the water before you go in.</strong>
			</p>

			<dl class="divide-y border-y">
				{@render fact('Between waves', `${Math.round(surf.periodS)} s`, Math.round(surf.periodS) >= 12 ? 'Long, strong waves' : 'Short, weaker waves')}
				{#if tides.length === 2}
					{@render fact(
						'Tide',
						tides[0].kind === 'High' ? 'Rising' : 'Falling',
						`${tides[0].kind} at ${time(tides[0].ms)}, ${tides[1].kind.toLowerCase()} at ${time(tides[1].ms)}`
					)}
				{/if}
				{@render fact('Wear', wear)}
			</dl>

			{#if spot.cameras.length}
				<div class="grid gap-3">
					{#each spot.cameras as camera (camera.channel)}
						<SurfCamera {camera} />
					{/each}
				</div>
			{/if}

			<Accordion.Root type="single">
				<Accordion.Item value="details" class="rounded-3xl">
					<Accordion.Trigger class="min-h-11 px-4 py-3 text-base font-semibold">
						More details
					</Accordion.Trigger>
					<Accordion.Content class="px-4 text-base">
						<dl class="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 tabular-nums [&_dt]:text-muted-foreground">
							{#if data.beach.saltr}
								<dt>Saltr score</dt>
								<dd>
									<a class="underline underline-offset-2" href={data.beach.saltr.page}>
										{data.beach.saltr.score}, {data.beach.saltr.rating}
									</a> at {time(data.beach.saltr.updatedMs)}
								</dd>
							{/if}
							<dt>Waves in open water</dt>
							<dd>{surf.openM.toFixed(1)} m from {compass(surf.fromDeg)}</dd>
							<dt>Wind</dt>
							<dd>From {compass(surf.windDeg)}, gusts of {Math.round(surf.gustKmh)} km/h</dd>
							<dt>Tide</dt>
							<dd>{surf.tideM.toFixed(1)} m, by {data.beach.tideSource}</dd>
							<dt>Forecast</dt>
							<dd>From {time(data.beach.updatedMs)}</dd>
						</dl>
						<p class="mt-3 text-sm text-muted-foreground">
							The wave height is an estimate for the beach, from the forecast for open water. The
							picture shows a typical wave for this type of beach. No data exists for the sea floor.
						</p>
					</Accordion.Content>
				</Accordion.Item>
			</Accordion.Root>
			<SurfCredit />
		</div>
	</div>

	<div class="border-t px-4 pt-2 pb-2 lg:px-6 lg:pt-3">
		<SurfTimeline {heightAt} minLabel={spot.minLabel} {best} />
	</div>
</main>
