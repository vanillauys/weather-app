<script lang="ts">
	import ListFilterIcon from '@lucide/svelte/icons/list-filter';
	import { Button, buttonVariants } from '$lib/components/ui/button';
	import * as Popover from '$lib/components/ui/popover';
	import * as ToggleGroup from '$lib/components/ui/toggle-group';
	import { CONDITION_NAMES, WAVES, type Filter } from '$lib/surf/filters';
	import { getSurfView } from '$lib/surf/view.svelte';

	interface Props {
		/** The number of beaches that the list shows. */
		count: number;
	}
	let { count }: Props = $props();

	const view = getSurfView();
	const chosen = $derived(view.filters.length);
</script>

{#snippet group(name: string, options: Filter[])}
	<div>
		<p class="mb-2 font-semibold" aria-hidden="true">{name}</p>
		<ToggleGroup.Root
			type="multiple"
			aria-label={name}
			spacing={2}
			class="flex-wrap"
			bind:value={
				() => view.filters.filter((filter) => options.includes(filter)),
				(value) =>
					(view.filters = [
						...view.filters.filter((filter) => !options.includes(filter)),
						...(value as Filter[])
					])
			}
		>
			{#each options as option (option)}
				<ToggleGroup.Item
					value={option}
					class="h-10 gap-2 rounded-full bg-muted px-3.5 text-sm font-semibold data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
				>
					{#if options === WAVES}
						<i class="size-2.5 rounded-full bg-(--label)" data-label={option}></i>
					{/if}
					{option}
				</ToggleGroup.Item>
			{/each}
		</ToggleGroup.Root>
	</div>
{/snippet}

<Popover.Root>
	<Popover.Trigger
		class={[
			buttonVariants({ variant: chosen ? 'default' : 'secondary' }),
			'h-11 min-w-11 gap-1.5 px-3 text-sm font-semibold'
		]}
		aria-label={chosen ? `Filters: ${view.filters.join(', ')}` : 'Filters'}
	>
		<ListFilterIcon class="size-5" aria-hidden="true" />
		{#if chosen}<span class="tabular-nums">{chosen}</span>{/if}
	</Popover.Trigger>
	<!-- The colours of the surf pages are on this element. -->
	<Popover.Content
		align="end"
		sideOffset={8}
		collisionPadding={16}
		portalProps={{ to: '.surf' }}
		class="w-85 max-w-[calc(100vw-2rem)] gap-5 bg-card p-5 text-base text-card-foreground"
		aria-label="Filters"
	>
		{@render group('Waves', WAVES)}
		{@render group('Conditions', CONDITION_NAMES)}
		<div class="flex h-10 items-center justify-between">
			<p class="text-muted-foreground tabular-nums" aria-live="polite">
				{count} {count === 1 ? 'beach' : 'beaches'}
			</p>
			{#if chosen}
				<Button variant="outline" class="h-10 px-4 font-semibold" onclick={() => (view.filters = [])}>
					Clear
				</Button>
			{/if}
		</div>
	</Popover.Content>
</Popover.Root>
