<script lang="ts">
	import textFont from '@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2?url';
	import titleFont from '@fontsource-variable/national-park/files/national-park-latin-wght-normal.woff2?url';
	import { onNavigate } from '$app/navigation';
	import { motionOk } from '$lib/motion/gsap';
	import { setSurfView, SurfView } from '$lib/surf/view.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	// The day, the time, and the order stay the same from page to page.
	setSurfView(new SurfView(() => data.nowMs));

	// The picture of a beach grows from its card to its page, and goes back again.
	onNavigate((navigation) => {
		if (!document.startViewTransition || !motionOk()) return;
		return new Promise((resolve) => {
			document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
			});
		});
	});
</script>

<svelte:head>
	{#each [titleFont, textFont] as font (font)}
		<link rel="preload" href={font} as="font" type="font/woff2" crossorigin="anonymous" />
	{/each}
</svelte:head>

<div class="surf bg-background text-foreground">{@render children()}</div>

<style>
	/* The shadcn colours, on the paper of the weather pages. */
	.surf {
		color-scheme: light;
		--background: oklch(0.972 0.012 85);
		--foreground: oklch(0.24 0.03 255);
		--card: oklch(0.995 0.004 85);
		--card-foreground: var(--foreground);
		--primary: var(--foreground);
		--primary-foreground: var(--background);
		--secondary: oklch(0.925 0.016 85);
		--secondary-foreground: var(--foreground);
		--muted: var(--secondary);
		--muted-foreground: oklch(0.45 0.03 255);
		--accent: var(--secondary);
		--accent-foreground: var(--foreground);
		--border: oklch(0.24 0.03 255 / 0.16);
		--input: oklch(0.24 0.03 255 / 0.2);
		--ring: oklch(0.45 0.09 230);
		--time: oklch(0.53 0.185 36);
	}
	/* A tap during the transition goes to the page. */
	:global(::view-transition) {
		pointer-events: none;
	}
	:global(::view-transition-group(beach)) {
		animation-duration: 450ms;
		animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
	}
	:global(::view-transition-old(beach)),
	:global(::view-transition-new(beach)) {
		height: 100%;
		object-fit: cover;
		object-position: left bottom;
	}
	/* --bar is a darker step for a bar on white. */
	.surf :global([data-label='Gentle']) {
		--label: oklch(0.8 0.12 190);
		--label-ink: var(--foreground);
		--bar: oklch(0.67 0.115 195);
	}
	.surf :global([data-label='Medium']) {
		--label: oklch(0.84 0.15 85);
		--label-ink: var(--foreground);
		--bar: oklch(0.76 0.155 72);
	}
	.surf :global([data-label='Powerful']) {
		--label: oklch(0.57 0.2 27);
		--label-ink: #fff;
		--bar: oklch(0.55 0.2 27);
	}
</style>
