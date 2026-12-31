<script lang="ts">
	import { page } from '$app/state';

	let { title, description }: { title: string; description: string } = $props();

	const url = $derived(page.url.origin + page.url.pathname);
	const image = $derived(`${page.url.origin}/surf/og.jpg`);
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<link rel="canonical" href={url} />
	<meta name="theme-color" content="#f9f5ec" />

	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="vanillauys weather" />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:url" content={url} />
	<meta property="og:locale" content="en_ZA" />
	<meta property="og:image" content={image} />
	<meta property="og:image:type" content="image/jpeg" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta
		property="og:image:alt"
		content="A drawing of a surfer on a board in front of a wave, with Table Mountain behind the sea."
	/>
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={description} />
	<meta name="twitter:image" content={image} />
</svelte:head>
