<script lang="ts">
	import * as ToggleGroup from '$lib/components/ui/toggle-group';
	import { getSurfView } from '$lib/surf/view.svelte';
	import { surfLabel, type SurfLabel } from '$lib/surf/waves';

	interface Props {
		/** The wave height at a moment. With it, each day shows its biggest wave. */
		heightAt?: (ms: number) => number;
		minLabel?: SurfLabel;
	}
	let { heightAt, minLabel }: Props = $props();

	const view = getSurfView();
</script>

<ToggleGroup.Root
	type="single"
	aria-label="Day"
	spacing={1}
	class="w-full"
	bind:value={
		() => view.day.longLabel,
		(label) => {
			const day = view.days.find((day) => day.longLabel === label);
			if (day) view.openDay(day);
		}
	}
>
	{#each view.days as day (day.longLabel)}
		<ToggleGroup.Item
			value={day.longLabel}
			aria-label={day.longLabel}
			class="h-11 min-w-0 flex-1 flex-col gap-0 px-1 text-base leading-tight font-semibold data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
		>
			{day.label}
			{#if heightAt}
				{@const height = Math.max(...day.hours.map(heightAt))}
				<span class="flex items-center gap-1 text-xs font-normal tabular-nums">
					<i class="size-2 rounded-full bg-(--label)" data-label={surfLabel(height, minLabel)}></i>
					{height.toFixed(1)} m
				</span>
			{/if}
		</ToggleGroup.Item>
	{/each}
</ToggleGroup.Root>
