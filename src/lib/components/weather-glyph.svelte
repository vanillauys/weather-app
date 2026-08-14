<script lang="ts">
	import type { WeatherKind } from '$lib/entities/weather';

	let {
		kind,
		isDay = true,
		size = 18
	}: { kind: WeatherKind; isDay?: boolean; size?: number } = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.6"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#if kind === 'clear'}
		{#if isDay}
			<circle cx="12" cy="12" r="4.2" />
			<path
				d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"
			/>
		{:else}
			<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
		{/if}
	{:else if kind === 'partly'}
		{#if isDay}
			<circle cx="8.5" cy="7.5" r="2.8" />
			<path d="M8.5 2.6v1.2M3.6 7.5h1.2M4.9 3.9l0.9 0.9" />
		{:else}
			<path d="M11.5 6.8A4.2 4.2 0 0 1 6.6 2.2a4.2 4.2 0 1 0 4.9 4.6Z" />
		{/if}
		<path d="M7 19.5h9.5a3.5 3.5 0 0 0 .6-6.95A5 5 0 0 0 7.5 11.6 4 4 0 0 0 7 19.5Z" />
	{:else if kind === 'clouds'}
		<path d="M6.5 18h11a3.5 3.5 0 0 0 .6-6.95A5 5 0 0 0 8.5 10 4 4 0 0 0 6.5 18Z" />
	{:else if kind === 'fog'}
		<path d="M4 10h16M6 13.5h13M4.5 17h12" />
	{:else if kind === 'drizzle'}
		<path d="M6.5 14h11a3.5 3.5 0 0 0 .6-6.95A5 5 0 0 0 8.5 6 4 4 0 0 0 6.5 14Z" />
		<path d="M9 17l-.4 1.3M13 17l-.4 1.3M17 17l-.4 1.3" />
	{:else if kind === 'rain'}
		<path d="M6.5 14h11a3.5 3.5 0 0 0 .6-6.95A5 5 0 0 0 8.5 6 4 4 0 0 0 6.5 14Z" />
		<path d="M9 16.5 8 20M13 16.5 12 20M17 16.5 16 20" />
	{:else if kind === 'snow'}
		<path d="M6.5 14h11a3.5 3.5 0 0 0 .6-6.95A5 5 0 0 0 8.5 6 4 4 0 0 0 6.5 14Z" />
		<path d="M9 17.5h.01M12.5 19h.01M16 17.5h.01" />
	{:else}
		<path d="M6.5 13h11a3.5 3.5 0 0 0 .6-6.95A5 5 0 0 0 8.5 5 4 4 0 0 0 6.5 13Z" />
		<path d="M13 13l-2.4 4h3L11 21" />
	{/if}
</svg>
