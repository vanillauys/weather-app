import { error, json } from '@sveltejs/kit';
import { townNameAt } from '$lib/server/openweather';
import { nearestNamed } from '$lib/server/places';
import type { RequestHandler } from './$types';

/** GET /api/places/nearest?lat=-33.92&lon=18.42 - the town at a position. */
export const GET: RequestHandler = async ({ url }) => {
	const lat = Number(url.searchParams.get('lat') ?? NaN);
	const lon = Number(url.searchParams.get('lon') ?? NaN);
	if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) {
		error(400, 'Give "lat" and "lon" in decimal degrees.');
	}
	return json({ place: await nearestNamed(await townNameAt(lat, lon), lat, lon) });
};
