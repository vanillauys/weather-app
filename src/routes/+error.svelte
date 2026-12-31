<script lang="ts">
	import { page } from '$app/state';

	const missing = $derived(page.status === 404);
	const surf = $derived(page.route.id?.startsWith('/surf'));
	const title = $derived(
		missing
			? `This ${surf ? 'beach' : 'place'} is not on the map`
			: `The ${surf ? 'surf forecast' : 'weather'} does not answer`
	);
	const description = $derived(
		!missing
			? 'The weather service has a problem at this moment. Try again in a minute.'
			: surf
				? 'No beach has this address. The surf page shows all the beaches.'
				: 'No place has this address. The home page shows Cape Town, and the search finds other places.'
	);
</script>

<svelte:head>
	<title>{title} | vanillauys weather</title>
	<meta name="description" content={description} />
	<meta name="robots" content="noindex" />
	<meta name="theme-color" content="#1c2c40" />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="vanillauys weather" />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:image" content={`${page.url.origin}/og.jpg`} />
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>

<main>
	<svg viewBox="0 0 600 200" aria-hidden="true">
		<!-- The contour lines of an unknown hill. -->
		<path d="M10 190C90 120 150 60 260 50S470 90 590 190" />
		<path d="M70 190C130 140 180 88 265 80S430 110 520 190" />
		<path d="M130 190C175 155 210 116 270 110S390 130 455 190" />
		<path d="M190 190C215 168 240 144 278 140S350 152 392 190" />
	</svg>
	<h1>{title}</h1>
	<p>{description}</p>
	{#if page.error?.message}<p class="cause">Error {page.status}: {page.error.message}</p>{/if}
	{#if surf}<a href="/surf">Show all beaches</a>{:else}<a href="/">Show Cape Town</a>{/if}
</main>

<style>
	main {
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: flex-start;
		gap: 1rem;
		min-height: 100svh;
		padding: clamp(1.5rem, 6vw, 5rem);
	}
	svg {
		width: min(100%, 34rem);
		margin-bottom: 1rem;
		fill: none;
		stroke: oklch(0.79 0.14 48);
		stroke-width: 2.5;
	}
	h1 {
		max-width: 16ch;
		font-family: var(--font-display);
		font-weight: 700;
		font-size: clamp(2.5rem, 7vw, 5rem);
		line-height: 1;
	}
	p {
		max-width: 48ch;
		font-size: 1.125rem;
		line-height: 1.5;
	}
	.cause {
		font-size: 0.9375rem;
		color: oklch(0.86 0.02 250);
	}
	a {
		margin-top: 0.75rem;
		padding: 0.875rem 1.25rem;
		border-radius: 0.875rem;
		font-weight: 700;
		color: oklch(0.985 0.01 60);
		background: oklch(0.53 0.185 36);
	}
</style>
