<script lang="ts">
	import CloudIcon from '@lucide/svelte/icons/cloud';
	import CloudSunIcon from '@lucide/svelte/icons/cloud-sun';
	import SunIcon from '@lucide/svelte/icons/sun';

	interface Props {
		cloudPercent: number;
		airC: number;
		uv: number;
	}
	let { cloudPercent, airC, uv }: Props = $props();

	const Icon = $derived(cloudPercent < 30 ? SunIcon : cloudPercent < 75 ? CloudSunIcon : CloudIcon);
</script>

<p class="flex items-center gap-1.5 tabular-nums">
	<Icon class="size-4.5" aria-hidden="true" />
	<span><span class="sr-only">Air:</span> {Math.round(airC)}°</span>
	UV {Math.round(uv)}
</p>
