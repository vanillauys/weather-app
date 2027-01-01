<script lang="ts">
	import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import { MediaQuery } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import SurfAir from '$lib/components/surf-air.svelte';
	import SurfCamera from '$lib/components/surf-camera.svelte';
	import SurfChart from '$lib/components/surf-chart.svelte';
	import SurfCredit from '$lib/components/surf-credit.svelte';
	import SurfDays from '$lib/components/surf-days.svelte';
	import SurfDepths from '$lib/components/surf-depths.svelte';
	import SurfHead from '$lib/components/surf-head.svelte';
	import SurfPlace from '$lib/components/surf-place.svelte';
	import SurfScene from '$lib/components/surf-scene.svelte';
	import SurfWind from '$lib/components/surf-wind.svelte';
	import * as Accordion from '$lib/components/ui/accordion';
	import { Button } from '$lib/components/ui/button';
	import { advise } from '$lib/surf/answer';
	import { SPOTS } from '$lib/surf/spots';
	import { getSurfView, SAST_SECONDS } from '$lib/surf/view.svelte';
	import { surfAt, surfLabel, waveWords } from '$lib/surf/waves';
	import { compass, fmtTime } from '$lib/weather/format';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const view = getSurfView();
	const time = (ms: number) => fmtTime(ms, SAST_SECONDS);

	const spot = $derived(data.spot);
	const hours = $derived(data.beach.hours);
	const at = (ms: number) => surfAt(hours, ms);
	const heightAt = (ms: number) => at(ms).heightM;
	const surf = $derived(at(view.ms));
	const label = $derived(surfLabel(surf.heightM, spot.minLabel));
	const mostM = $derived(Math.max(...view.days.flatMap((day) => day.hours.map(heightAt))));
	const period = $derived(Math.round(surf.periodS));
	const waterC = $derived(Math.round(surf.waterC));

	const advice = $derived(advise(spot, view.day.ahead, at, view.day.inText));
	/** Without good hours on this day, the next day that has some. */
	const better = $derived(
		advice.span
			? null
			: view.days.find((day) => day !== view.day && advise(spot, day.ahead, at, day.inText).span)
	);
	const inSpan = $derived(
		advice.span && view.ms >= advice.span.startMs && view.ms <= advice.span.endMs
	);

	const index = $derived(SPOTS.findIndex(({ id }) => id === spot.id));
	const neighbours = $derived([
		{ way: 'Previous', beach: SPOTS[index - 1], Icon: ChevronLeftIcon },
		{ way: 'Next', beach: SPOTS[index + 1], Icon: ChevronRightIcon }
	]);

	$effect(() => {
		// The list opens at this beach when the user goes back.
		view.activeId = spot.id;
	});

	const wide = new MediaQuery('min-width: 64rem', false);
	let hero = $state({ width: 0, height: 0 });
	/** The height of the text on the sky. */
	let head = $state(0);
	const FRONT = 52;
	/** The place of the surfer, in percent from the left. */
	const place = $derived(wide.current ? 53 : 8);
	/** The biggest wave of the five days has space next to the text, or below it on a phone. */
	const scale = $derived(
		Math.min(
			(hero.height * (wide.current ? 0.7 : 1) - (wide.current ? 0 : head) - FRONT) /
				Math.max(2.6, mostM * 1.1),
			(hero.width * (0.94 - place / 100)) / (0.7 + 1.3 * Math.max(1.6, mostM))
		)
	);

	let start: Touch | null = null;
	function swipe(event: TouchEvent) {
		const end = event.changedTouches[0];
		if (!start) return;
		const [x, y] = [end.clientX - start.clientX, end.clientY - start.clientY];
		start = null;
		if (Math.abs(x) < 60 || Math.abs(y) > Math.abs(x) / 2) return;
		const { beach } = neighbours[x > 0 ? 0 : 1];
		if (beach) void goto(`/surf/${beach.id}`, { replaceState: true });
	}
</script>

<SurfHead
	title={`${spot.name} surf: ${surf.heightM.toFixed(1)} m, ${label.toLowerCase()}`}
	description={`${spot.name}, ${spot.area}. ${waveWords(surf.heightM)}, ${Math.round(surf.windKmh)} km/h of wind, water of ${waterC} °C. ${spot.advice}`}
/>

{#snippet fact(name: string, value: string, words: string)}
	<div class="flex items-baseline justify-between gap-4 py-3">
		<dt class="text-muted-foreground">{name}</dt>
		<dd class="text-right">
			<span class="font-display text-lg font-bold tabular-nums">{value}</span>
			<span class="block text-sm text-muted-foreground">{words}</span>
		</dd>
	</div>
{/snippet}

<!-- A wide screen shows the picture above the chart, and the text at the side. A phone shows one column. -->
<main class="flex flex-col lg:grid lg:h-dvh lg:min-h-240 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_25rem] lg:grid-rows-[minmax(0,1fr)_auto] lg:gap-4 lg:p-4">
	<!-- A swipe goes to the next beach. The arrow buttons do the same. -->
	<div
		class="h-108 lg:h-full"
		role="presentation"
		bind:clientWidth={hero.width}
		bind:clientHeight={hero.height}
		ontouchstart={({ touches }) => (start = touches.length === 1 ? touches[0] : null)}
		ontouchend={swipe}
	>
		<SurfScene
			{spot}
			ms={view.ms}
			now={surf}
			scale={Math.max(0, scale)}
			front={FRONT}
			back={Math.max(24, scale * 0.62)}
			at={place}
			lively
			morph
			class="h-full rounded-b-3xl lg:rounded-3xl"
		>
			<div class="p-4 lg:p-6" bind:clientHeight={head}>
				<nav class="flex items-center gap-2" aria-label="Beaches">
					<Button href="/surf" variant="outline" size="lg" class="mr-auto h-11 bg-background/90 text-base text-foreground">
						<ChevronLeftIcon data-icon="inline-start" />
						All beaches
					</Button>
					{#each neighbours as { way, beach, Icon } (way)}
						<Button
							href={beach ? `/surf/${beach.id}` : undefined}
							disabled={!beach}
							variant="outline"
							size="icon-lg"
							class="size-11 bg-background/90 text-foreground"
							aria-label={beach ? `${way} beach: ${beach.name}` : `No ${way.toLowerCase()} beach`}
							data-sveltekit-replacestate
						>
							<Icon class="size-5" />
						</Button>
					{/each}
				</nav>
				<h1 class="mt-3 font-display text-3xl leading-tight font-bold lg:text-4xl xl:mt-7 xl:text-5xl">{spot.name}</h1>
				<div class="flex flex-wrap items-center gap-x-4 lg:gap-x-6">
					<p class="flex items-center gap-2.5 font-display text-5xl leading-tight font-bold tabular-nums lg:text-6xl xl:gap-4 xl:text-8xl">
						<i class="size-3.5 rounded-full bg-(--label) xl:size-6" data-label={label}></i>
						{surf.heightM.toFixed(1)} m
					</p>
					<p class="leading-tight font-semibold lg:text-xl lg:max-xl:basis-full">{label}<br />{waveWords(surf.heightM)}</p>
				</div>
				<div class="mt-1 flex flex-wrap gap-x-5 font-medium lg:mt-3 lg:text-lg">
					<SurfWind {spot} windKmh={surf.windKmh} windDeg={surf.windDeg} />
					<SurfAir cloudPercent={surf.cloudPercent} airC={surf.airC} uv={surf.uv} />
				</div>
			</div>
			<p
				class="absolute inset-x-0 bottom-0 flex items-center px-4 font-medium text-[#e2f1f1] tabular-nums lg:px-6 lg:text-lg"
				style:height={`${FRONT}px`}
			>
				Sea {waterC}°
			</p>
		</SurfScene>
	</div>

	<div class="max-lg:contents lg:row-span-2 lg:-mr-4 lg:overflow-y-auto lg:pr-4 lg:pl-3 lg:[scrollbar-width:thin]">
		<section class="px-5 pt-6 lg:px-0 lg:pt-3" aria-label={`The best hours ${view.day.inText}`}>
			<h2 class="font-display text-2xl leading-tight font-bold text-balance tabular-nums lg:text-3xl">
				{advice.title}
			</h2>
			<p class="mt-1.5 text-pretty lg:text-lg">{advice.text}</p>
			{#if advice.span && !inSpan}
				{@const { startMs } = advice.span}
				<Button
					variant="outline"
					class="mt-3 h-11 px-4 text-base"
					onclick={() => {
						view.look(startMs);
						view.settle();
					}}
				>
					Show {time(startMs)}
				</Button>
			{:else if better}
				<Button variant="outline" class="mt-3 h-11 px-4 text-base" onclick={() => view.openDay(better)}>
					Show {better.longLabel.split(' ')[0]}
				</Button>
			{/if}
		</section>

		<div class="grid gap-6 px-5 pt-6 pb-6 max-lg:order-last lg:px-0 lg:pb-2">
			<p class="leading-relaxed">
				{spot.advice} <strong>Look at the water before you go in.</strong>
			</p>

			<SurfDepths {spot} heightM={surf.heightM} {mostM} periodS={surf.periodS} sand={data.beach.sand} />

			{#if spot.cameras.length || spot.surfline}
				<div class="grid gap-3">
					{#each spot.cameras as camera (camera.channel)}
						<SurfCamera {camera} />
					{/each}
					{#if spot.surfline}
						<Button
							href={spot.surfline}
							target="_blank"
							rel="noreferrer"
							variant="outline"
							class="h-14 justify-start gap-3 rounded-3xl px-4 text-left text-base"
						>
							<ExternalLinkIcon class="size-5" />
							<span class="grid leading-tight">
								<span class="font-semibold">Surfline</span>
								<span class="text-sm font-normal text-muted-foreground">Another forecast for this beach</span>
							</span>
						</Button>
					{/if}
				</div>
			{/if}

			<dl class="divide-y border-y">
				{@render fact('Between waves', `${period} s`, period >= 12 ? 'Long, strong waves' : 'Short, weaker waves')}
				{@render fact(
					'Wear',
					waterC < 20 ? 'Long wetsuit' : waterC < 23 ? 'Short wetsuit' : 'Swimwear',
					surf.uv >= 3 ? 'And sunscreen' : `For water of ${waterC}°`
				)}
			</dl>

			<SurfPlace {spot} />

			<Accordion.Root type="single">
				<Accordion.Item value="details" class="rounded-3xl">
					<Accordion.Trigger class="min-h-11 px-4 py-3 text-base font-semibold">
						More details
					</Accordion.Trigger>
					<Accordion.Content class="px-4 text-base">
						<dl class="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 tabular-nums [&_dt]:text-muted-foreground">
							<dt>Waves in open sea</dt>
							<dd>{surf.openM.toFixed(1)} m from {compass(surf.fromDeg)}</dd>
							<dt>Wind</dt>
							<dd>From {compass(surf.windDeg)}, gusts of {Math.round(surf.gustKmh)} km/h</dd>
							<dt>Tide</dt>
							<dd>
								{surf.tideM.toFixed(1).replace('-0.0', '0.0')} m, by
								{#if data.beach.saltrPage}
									<a class="underline underline-offset-2" href={data.beach.saltrPage}>Saltr</a>
								{:else}
									Open-Meteo
								{/if}
							</dd>
							<dt>Forecast</dt>
							<dd>From {time(data.beach.updatedMs)}</dd>
						</dl>
						<p class="mt-3 text-sm text-muted-foreground">
							The wave heights are an estimate. The app follows the waves from the open sea to the
							beach, around the land and over the sea floor. The map of the sea floor has one depth
							for each 450 m, so the distances are not exact. The pictures show a typical wave for
							this type of beach. The mountains are the real ones, from height data.
						</p>
					</Accordion.Content>
				</Accordion.Item>
			</Accordion.Root>
			<SurfCredit />
		</div>
	</div>

	<section
		class="mx-3 mt-6 rounded-3xl bg-card p-4 lg:col-start-1 lg:row-start-2 lg:m-0 lg:px-6 lg:pt-4 lg:pb-3"
		aria-label="Day and time"
	>
		<SurfDays {heightAt} minLabel={spot.minLabel} />
		<div class="mt-4">
			<SurfChart {spot} forecast={hours} {heightAt} {mostM} />
		</div>
	</section>
</main>
