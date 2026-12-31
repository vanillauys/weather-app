<script lang="ts">
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { Button } from '$lib/components/ui/button';
	import type { Coast } from '$lib/server/surf';
	import { advise, beginnerChoices, momentOf, type Choice } from '$lib/surf/answer';
	import { regionOf } from '$lib/surf/coast-map';
	import { SPOTS, type SurfSpot } from '$lib/surf/spots';
	import { getSurfView, SAST_SECONDS } from '$lib/surf/view.svelte';
	import { surfLabel, waveWords } from '$lib/surf/waves';
	import { fmtTime } from '$lib/weather/format';
	import SurfAir from './surf-air.svelte';
	import SurfHours from './surf-hours.svelte';
	import SurfScene from './surf-scene.svelte';
	import SurfWind from './surf-wind.svelte';

	interface Props {
		coast: Coast;
		spots: SurfSpot[];
		/** The beaches for a beginner on the open day. The best one is first. */
		choices: Choice[];
		/** The list does not have this beach, so the map selects this panel. */
		listed: boolean;
		onselect: (id: string) => void;
	}
	let { coast, spots, choices, listed, onselect }: Props = $props();

	const view = getSurfView();
	const time = (ms: number) => fmtTime(ms, SAST_SECONDS);
	const best = $derived(choices.at(0));
	const day = $derived(view.day.inText);
	/** Without an answer: the nearest day with one, and the best beach outside of this part of the coast. */
	const later = $derived.by(() => {
		if (best) return null;
		const from = view.days.indexOf(view.day);
		return view.days
			.map((other, i) => ({ other, far: Math.abs(i - from), choice: beginnerChoices(coast, spots, other.hours)[0] }))
			.filter(({ choice }) => choice)
			.sort((a, b) => a.far - b.far)[0];
	});
	const elsewhere = $derived(
		best || spots === SPOTS ? null : beginnerChoices(coast, SPOTS, view.day.hours)[0]
	);
	const at = $derived((ms: number) => momentOf(coast, best!.spot.id, ms));
</script>

{#if best}
	{@const { spot } = best}
	{@const now = at(view.ms)}
	{@const advice = advise(spot, view.day.hours, at, day)}
	<!-- The mouse and the keyboard select a beach, as on the cards. -->
	<section
		class="overflow-hidden rounded-3xl bg-card"
		data-id={listed ? spot.id : undefined}
		aria-label="The best beach for a beginner"
		onmouseenter={() => (view.activeId = spot.id)}
		onfocusin={() => (view.activeId = spot.id)}
		onclickcapture={() => (view.activeId = spot.id)}
	>
		<SurfScene
			{spot}
			ms={view.ms}
			{now}
			scale={52}
			front={48}
			back={34}
			at={56}
			lively
			morph={listed && view.activeId === spot.id}
			class="h-64 lg:h-72"
		>
			<a
				href={`/surf/${spot.id}`}
				class="absolute inset-0 rounded-3xl px-5 pt-4.5 outline-offset-[-4px] lg:px-6 lg:pt-5"
				data-sveltekit-preload-data="tap"
			>
				<p class="font-semibold">Best for beginners {day}</p>
				<h2 class="font-display text-3xl leading-tight font-bold lg:text-4xl">{spot.name}</h2>
				<div class="mt-1.5 flex flex-wrap items-center gap-x-4">
					<p class="flex items-center gap-2.5 font-display text-5xl leading-none font-bold tabular-nums">
						<i
							class="size-3.5 rounded-full bg-(--label)"
							data-label={surfLabel(now.heightM, spot.minLabel)}
						></i>
						{now.heightM.toFixed(1)} m
					</p>
					<p class="font-semibold max-sm:hidden">{waveWords(now.heightM)}</p>
				</div>
				<div class="mt-3 font-medium">
					<SurfWind {spot} windKmh={now.windKmh} windDeg={now.windDeg} />
				</div>
				<div
					class="absolute right-5 bottom-0 flex h-12 items-center font-medium text-[#e2f1f1] @lg:top-5 @lg:right-6 @lg:bottom-auto @lg:h-auto @lg:text-inherit"
				>
					<SurfAir cloudPercent={now.cloudPercent} airC={now.airC} uv={now.uv} />
				</div>
				<p class="absolute inset-x-0 bottom-0 flex h-12 items-center px-5 font-medium text-[#e2f1f1] tabular-nums lg:px-6">
					Sea {now.waterC}°
				</p>
			</a>
		</SurfScene>
		<div class="grid items-end gap-x-8 gap-y-4 p-5 sm:grid-cols-[1fr_1.1fr] lg:p-6">
			<div>
				<p class="font-display text-2xl leading-tight font-bold text-balance tabular-nums">{advice.title}</p>
				<p class="mt-1 text-pretty text-muted-foreground">{advice.text}</p>
			</div>
			<SurfHours {spot} {at} class="h-20" />
			<div class="flex flex-wrap items-center gap-x-4 gap-y-2 sm:col-span-2">
				<Button href={`/surf/${spot.id}`} size="lg" class="h-11 px-5 text-base max-sm:w-full">
					Open {spot.name}
					<ChevronRightIcon data-icon="inline-end" />
				</Button>
				{#if choices.length > 1}
					<p class="text-muted-foreground tabular-nums">
						Also good:
						{#each choices.slice(1, 3) as { spot: other, span: hours }, i (other.id)}
							{i ? ', ' : ''}<button
								type="button"
								class="cursor-pointer py-2 font-semibold text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground"
								onclick={() => onselect(other.id)}>{other.name}</button>
							{time(hours.startMs)}–{time(hours.endMs)}{/each}
					</p>
				{/if}
			</div>
		</div>
	</section>
{:else}
	<section class="rounded-3xl bg-card p-6" aria-label="The best beach for a beginner">
		<h2 class="font-display text-2xl font-bold">No beach for a beginner {day}</h2>
		<p class="mt-1 text-muted-foreground">The waves are too big, or the wind is too strong.</p>
		{#if elsewhere || later}
			<div class="mt-4 flex flex-wrap gap-2">
				{#if elsewhere}
					<Button class="h-11 px-5 text-base" onclick={() => onselect(elsewhere.spot.id)}>
						Show {elsewhere.spot.name}, {regionOf(elsewhere.spot)}
					</Button>
				{/if}
				{#if later}
					<Button
						variant={elsewhere ? 'outline' : 'default'}
						class="h-11 px-5 text-base"
						onclick={() => view.openDay(later.other)}
					>
						Show {later.choice.spot.name} {later.other.inText}
					</Button>
				{/if}
			</div>
		{/if}
	</section>
{/if}
