import { error } from '@sveltejs/kit';
import { getWeatherReport } from '$lib/server/openweather';
import { getBeach } from '$lib/server/surf';
import { findSpot, placeOf } from '$lib/surf/spots';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const spot = findSpot(params.spot);
	if (!spot) error(404, 'No surf spot has this address.');
	// The root layout draws the weather station for "report", so this name is "weather".
	const [beach, weather] = await Promise.all([getBeach(spot), getWeatherReport(placeOf(spot))]);
	return { spot, beach, weather };
};
