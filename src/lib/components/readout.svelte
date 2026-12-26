<script lang="ts">
	import { EASE_ARRIVE, gsap, motionOk } from '$lib/motion/gsap';
	import { getStation } from '$lib/state/station.svelte';
	import { sentenceCase, windSentence } from '$lib/weather/describe';
	import { fmtDayLong, fmtTime } from '$lib/weather/format';

	const station = getStation();
	const conditions = $derived(station.conditions);
	const tz = $derived(station.report.timezoneOffsetSeconds);

	// The number runs to its new value. The server sends the real value.
	const target = $derived(conditions.tempC);
	const shown = $state({ temp: 0 });
	let counted = $state(false);
	const degrees = $derived(Math.round(counted ? shown.temp : target));
	// Heavy strokes for hot air, thin strokes for cold air.
	const weight = $derived(Math.round(Math.min(800, Math.max(200, 300 + (counted ? shown.temp : target) * 13))));

	$effect(() => {
		const to = target;
		if (!motionOk()) {
			shown.temp = to;
			return;
		}
		if (!counted) shown.temp = to - 9;
		counted = true;
		const tween = gsap.to(shown, { temp: to, duration: 0.9, ease: EASE_ARRIVE });
		return () => {
			tween.kill();
		};
	});
</script>

<div class="readout">
	<p class="when">
		<time datetime={new Date(station.clockMs).toISOString()}>
			{fmtDayLong(station.clockMs, tz)}, {fmtTime(station.clockMs, tz)}
		</time>
		{#if !station.live}
			<button type="button" onclick={() => station.backToNow()}>Back to now</button>
		{/if}
	</p>
	<p class="temp" style:font-weight={weight}>
		{degrees}<span class="unit" aria-hidden="true">°</span><span class="sr-only"> degrees Celsius</span>
	</p>
	<p class="condition">{sentenceCase(conditions.description)}</p>
	<p class="detail">
		Feels like {Math.round(conditions.feelsLikeC)}°. {windSentence(conditions)}
	</p>
</div>

<style>
	.readout {
		max-width: 21rem;
		color: var(--ink-upper);
		transition: color 400ms ease;
	}
	.when {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 0.75rem;
		min-height: 2rem;
		font-size: 1rem;
		font-variant-numeric: tabular-nums;
	}
	.when button {
		pointer-events: auto;
		padding: 0.25rem 0.75rem;
		border-radius: 0.5rem;
		font-weight: 650;
		font-size: 0.875rem;
		color: oklch(0.985 0.01 60);
		background: var(--accent-strong);
		cursor: pointer;
	}
	.temp {
		font-family: var(--font-display);
		font-size: clamp(7.5rem, 5rem + 11vw, 15rem);
		line-height: 0.82;
		letter-spacing: -0.045em;
		margin: 0.75rem 0 1rem -0.05em;
		font-variant-numeric: tabular-nums;
	}
	.unit {
		letter-spacing: 0;
		margin-left: 0.02em;
	}
	.condition {
		font-family: var(--font-display);
		font-weight: 600;
		font-size: 1.75rem;
		line-height: 1.1;
	}
	.detail {
		margin-top: 0.5rem;
		font-size: 1rem;
		line-height: 1.45;
		max-width: 30ch;
	}
	@media (max-width: 899px) {
		.temp {
			font-size: clamp(6rem, 30vw, 9rem);
			margin-block: 0.25rem 0.5rem;
		}
		.condition {
			font-size: 1.375rem;
		}
		.detail {
			max-width: 36ch;
			font-size: 0.9375rem;
			margin-top: 0.25rem;
		}
	}
	@media (max-height: 700px) and (min-width: 900px) {
		.temp {
			font-size: clamp(6rem, 24vh, 10rem);
		}
	}
</style>
