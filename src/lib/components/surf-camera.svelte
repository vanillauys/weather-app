<script lang="ts">
	import PlayIcon from '@lucide/svelte/icons/play';
	import { Button } from '$lib/components/ui/button';
	import type { SurfCamera } from '$lib/surf/spots';

	let { camera }: { camera: SurfCamera } = $props();
	let open = $state(false);
</script>

<!-- The player is heavy, so it loads after a tap. -->
{#if open}
	<figure>
		<iframe
			class="aspect-video w-full rounded-3xl bg-foreground"
			src={`https://www.youtube.com/embed/live_stream?channel=${camera.channel}&autoplay=1`}
			title={`Live camera of ${camera.owner}`}
			allow="autoplay; fullscreen; picture-in-picture"
		></iframe>
		<figcaption class="px-1 pt-1 text-sm text-muted-foreground">
			Live camera by {camera.owner}
		</figcaption>
	</figure>
{:else}
	<Button
		variant="outline"
		class="h-14 justify-start gap-3 rounded-3xl px-4 text-left text-base"
		onclick={() => (open = true)}
	>
		<PlayIcon class="size-5 fill-current" />
		<span class="grid leading-tight">
			<span class="font-semibold">Live camera</span>
			<span class="text-sm font-normal text-muted-foreground">{camera.owner}</span>
		</span>
	</Button>
{/if}
