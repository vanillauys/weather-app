<script lang="ts">
	import { page } from '$app/state';
	import type { WeatherReport } from '$lib/entities/weather';
	import { HOME, placePath } from '$lib/places/featured';
	import { metaDescription, placeLabel } from '$lib/weather/describe';
	import { skyCss, skyFor } from '$lib/weather/sky';
	import { sunAt } from '$lib/weather/sun';

	let { report }: { report: WeatherReport } = $props();

	const SITE = 'vanillauys weather';
	const place = $derived(report.place);
	// The address gives the name of such a place, so a search engine must not index it.
	const pinned = $derived(typeof place.id === 'string');
	const origin = $derived(page.url.origin);
	const url = $derived(origin + placePath(place));
	const title = $derived(
		`${placeLabel(place)} weather: ${Math.round(report.current.tempC)}°C, ${report.current.description}`
	);
	const description = $derived(metaDescription(report));
	const image = $derived(`${origin}/og.jpg`);
	const themeColor = $derived(
		skyCss(skyFor(sunAt(place, report.fetchedAtEpochMs).altitude, report.current)).themeColor
	);

	const graph = $derived.by(() => {
		const about = {
			'@type': 'Place',
			'@id': `${url}#place`,
			name: place.name,
			sameAs: pinned ? undefined : `https://www.geonames.org/${place.id}`,
			geo: {
				'@type': 'GeoCoordinates',
				latitude: place.lat,
				longitude: place.lon,
				elevation: place.elevationM
			},
			address: {
				'@type': 'PostalAddress',
				addressLocality: place.name,
				addressRegion: place.region || undefined,
				addressCountry: place.countryCode || undefined
			}
		};
		const observed = new Date(report.fetchedAtEpochMs).toISOString();
		const observation = (name: string, value: number, unitCode: string, unitText: string) => ({
			'@type': 'Observation',
			name,
			observationAbout: { '@id': about['@id'] },
			observationDate: observed,
			measuredProperty: { '@type': 'Property', name },
			value: Math.round(value * 10) / 10,
			unitCode,
			unitText
		});
		const { current } = report;
		return {
			'@context': 'https://schema.org',
			'@graph': [
				{
					'@type': 'WebSite',
					'@id': `${origin}/#site`,
					url: `${origin}/`,
					name: SITE,
					inLanguage: 'en'
				},
				{
					'@type': 'WebPage',
					'@id': url,
					url,
					name: title,
					description,
					isPartOf: { '@id': `${origin}/#site` },
					about: { '@id': about['@id'] },
					dateModified: observed,
					primaryImageOfPage: image,
					inLanguage: 'en'
				},
				about,
				observation('Air temperature', current.tempC, 'CEL', '°C'),
				observation('Relative humidity', current.humidityPercent, 'P1', '%'),
				observation('Wind speed', current.windKmh, 'KMH', 'km/h'),
				observation('Atmospheric pressure', current.pressureHpa, 'A97', 'hPa'),
				...(place.id === HOME.id
					? []
					: [
							{
								'@type': 'BreadcrumbList',
								itemListElement: [
									{ '@type': 'ListItem', position: 1, name: SITE, item: `${origin}/` },
									{ '@type': 'ListItem', position: 2, name: placeLabel(place), item: url }
								]
							}
						])
			]
		};
	});
	// "<" cannot end the script element early.
	const jsonLd = $derived(JSON.stringify(graph).replaceAll('<', '\\u003c'));
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<link rel="canonical" href={url} />
	<meta name="theme-color" content={themeColor} />
	<meta name="robots" content={pinned ? 'noindex, follow' : 'index, follow, max-image-preview:large'} />
	<meta name="geo.position" content={`${place.lat};${place.lon}`} />
	<meta name="geo.placename" content={placeLabel(place)} />

	<meta property="og:type" content="website" />
	<meta property="og:site_name" content={SITE} />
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
		content="A 3D relief model of Cape Town and Table Mountain below a sunlit sky, with a compass ring around it."
	/>
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={description} />
	<meta name="twitter:image" content={image} />

	<link rel="alternate" type="text/markdown" href={`${origin}/${place.slug}.md`} title="Markdown" />
	<link
		rel="alternate"
		type="application/json"
		href={`${origin}/api/weather/${place.slug}`}
		title="JSON"
	/>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html `<script type="application/ld+json">${jsonLd}</` + 'script>'}
</svelte:head>
