import { FEATURED, HOME } from '$lib/places/featured';
import { placeLabel } from '$lib/weather/describe';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url }) => {
	const { origin } = url;
	const body = `# vanillauys weather

> This site shows the live weather of any place in the world on a 3D model of its real terrain. The home page shows ${placeLabel(HOME)}. Each page is also available as Markdown and as JSON. No key and no account are necessary.

Each place has a slug: the name and the GeoNames id, for example \`${HOME.slug}\`. The id alone is also valid. For a position that has no GeoNames id, write a name of your choice, \`@\`, the latitude, a comma, and the longitude, for example \`eiffel-tower@48.858,2.294\`. All temperatures are in degrees Celsius, wind is in km/h, and rain is in mm/h. All times in JSON are Unix epoch milliseconds in UTC. The server updates each report every 10 minutes.

## Find the weather of a place

1. Search for the place: \`GET ${origin}/api/places?q=worcester+south+africa\`. A region or a country after the name is optional. Read \`slug\` from the best match. If you know the position, you can write the slug yourself.
2. Get the weather as Markdown: \`GET ${origin}/{slug}.md\`.
3. Or get the weather as JSON: \`GET ${origin}/api/weather/{slug}\`.

If you request a place page with the header \`Accept: text/markdown\`, the server sends the Markdown version.

## API

- [OpenAPI description](${origin}/openapi.json): all endpoints, parameters, and response fields
- [Place search](${origin}/api/places?q=cape+town): towns, parks, and mountains that match the \`q\` text, best match first
- [Nearest town](${origin}/api/places/nearest?lat=-33.92&lon=18.42): the town at a latitude and a longitude
- [Weather as JSON](${origin}/api/weather/${HOME.slug}): current conditions, 5 days in steps of 3 hours, 7 daily forecasts, and air quality

## Places

${FEATURED.map((place) => `- [${placeLabel(place)}](${origin}/${place.slug}.md): current weather and forecast`).join('\n')}

## Optional

- [Sitemap](${origin}/sitemap.xml): the pages of the suggested places
`;
	return new Response(body, {
		headers: { 'content-type': 'text/plain; charset=utf-8', 'access-control-allow-origin': '*' }
	});
};
