<script lang="ts">
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { preloadData } from '$app/navigation';
	import { Button } from '$lib/components/ui/button';
	import * as Collapsible from '$lib/components/ui/collapsible';
	import type { Beach } from '$lib/server/surf';
	import type { SurfSpot } from '$lib/surf/spots';
	import { getSurfView, SAST_SECONDS } from '$lib/surf/view.svelte';
	import { bestHours, bodyHeight, surfAt, surfLabel, tideTurns } from '$lib/surf/waves';
	import { fmtTime } from '$lib/weather/format';
	import SurfAir from './surf-air.svelte';
	import SurfWind from './surf-wind.svelte';
	import WavePicture from './wave-picture.svelte';

	interface Props {
		spot: SurfSpot;
		/** The forecast of this beach at the time on the timeline. */
		now: Record<
			'heightM' | 'windKmh' | 'windDeg' | 'waterC' | 'airC' | 'uv' | 'cloudPercent',
			number
		>;
		/** Pixels for each metre. */
		scale: number;
		/** Pixels of water in front of the surfer. */
		depth: number;
		active: boolean;
		open: boolean;
		onactive: () => void;
	}
	let { spot, now, scale, depth, active, open = $bindable(), onactive }: Props = $props();

	const view = getSurfView();
	const href = $derived(`/surf/${spot.id}`);
	const label = $derived(surfLabel(now.heightM, spot.minLabel));
	const time = (ms: number) => fmtTime(ms, SAST_SECONDS);

	let beach = $state.raw<Beach | null>(null);

	// The page of the beach has the same data, so it also opens at once after this.
	$effect(() => {
		if (!open || beach) return;
		void preloadData(href).then((result) => {
			if (result.type === 'loaded') beach = result.data.beach as Beach;
		});
	});

	const more = $derived.by(() => {
		if (!beach) return null;
		const { hours } = beach;
		const day = view.day.hours;
		return {
			surf: surfAt(hours, view.ms),
			best: bestHours(hours, spot.facingDeg, day[0], day.at(-1)!),
			tide: tideTurns(hours, view.ms)[0]
		};
	});
</script>

<Collapsible.Root
	bind:open
	onmouseenter={onactive}
	onfocusin={onactive}
	data-active={active || undefined}
	class="overflow-hidden rounded-3xl bg-card"
>
	<!-- Each number stands where it is true: in the sky, in the wind, and in the water. -->
	<div class="scene relative h-44 overflow-hidden" style:--cloud={`${now.cloudPercent}%`}>
		<div class="absolute top-0 right-0 left-[53%]" style:bottom={`${depth}px`}>
			<WavePicture heightM={now.heightM} hollow={spot.hollow} {scale} x={18} />
		</div>
		<a
			{href}
			class="absolute inset-0 rounded-3xl px-5 pt-4.5 outline-offset-[-4px]"
			data-sveltekit-preload-data="tap"
		>
			<h3 class="font-display text-lg leading-6 font-bold">{spot.name}</h3>
			<p class="mt-1.5 flex items-center gap-2.5 font-display text-4xl leading-none font-bold tabular-nums">
				<i class="size-3 rounded-full bg-(--label)" data-label={label}></i>
				{now.heightM.toFixed(1)} m
				<span class="sr-only">, {bodyHeight(now.heightM)}, {label}</span>
			</p>
			<div class="mt-3 text-sm font-medium">
				<SurfWind {spot} windKmh={now.windKmh} windDeg={now.windDeg} />
				<div class="absolute top-5 right-5">
					<SurfAir cloudPercent={now.cloudPercent} airC={now.airC} uv={now.uv} />
				</div>
			</div>
			<p
				class="absolute inset-x-0 bottom-0 flex items-center bg-linear-to-b from-[#1b6076] to-[#0e3a52] px-5 text-sm font-medium text-[#e2f1f1] tabular-nums"
				style:height={`${depth}px`}
			>
				Sea {now.waterC}°
			</p>
		</a>
		<Collapsible.Trigger
			class="absolute right-2.5 bottom-0 grid size-11 cursor-pointer place-items-center text-[#e2f1f1] outline-offset-[-6px]"
			aria-label={`${open ? 'Close' : 'Show more of'} ${spot.name}`}
		>
			<span class="grid size-7 place-items-center rounded-full bg-white/15 transition-colors hover:bg-white/25">
				<ChevronDownIcon
					class={['size-4.5 transition-transform duration-300 motion-reduce:transition-none', open && 'rotate-180']}
				/>
			</span>
		</Collapsible.Trigger>
	</div>

	<Collapsible.Content>
		<div class="grid gap-5 p-5">
			<dl class="flex min-h-12 justify-between gap-3 whitespace-nowrap tabular-nums [&_dd]:mt-0.5 [&_dd]:font-semibold [&_dt]:text-sm [&_dt]:text-muted-foreground">
				{#if more}
					<div>
						<dt>Best {view.day.label === 'Today' ? 'today' : view.day.label}</dt>
						<dd>{more.best ? `${time(more.best.startMs)}–${time(more.best.endMs)}` : 'No clean hours'}</dd>
					</div>
					<div>
						<dt>Between waves</dt>
						<dd>{Math.round(more.surf.periodS)} s</dd>
					</div>
					{#if more.tide}
						<div>
							<dt>{more.tide.kind} tide</dt>
							<dd>{time(more.tide.ms)}</dd>
						</div>
					{/if}
				{/if}
			</dl>
			<p class="leading-relaxed">{spot.advice}</p>
			<Button {href} size="lg" class="h-11 w-full text-base">
				Open {spot.name}
				<ChevronRightIcon data-icon="inline-end" />
			</Button>
		</div>
	</Collapsible.Content>
</Collapsible.Root>

<style>
	/* The sky is as grey as the forecast says. */
	.scene {
		background: linear-gradient(
			color-mix(in oklab, #bcc8cf var(--cloud), #a9d8ee),
			color-mix(in oklab, #e2e3df var(--cloud), #f8ecd4) 80%
		);
	}
</style>
