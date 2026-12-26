<script lang="ts">
	import Seo from '$lib/components/seo.svelte';
	import type { PageProps } from './$types';

	// The root layout draws the report. The page adds its metadata.
	let { data }: PageProps = $props();
</script>

<Seo report={data.report} />
