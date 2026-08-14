import { error } from '@sveltejs/kit';
import { findLocation } from '$lib/server/locations';
import { getWeatherReport } from '$lib/server/openweather';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const location = findLocation(params.slug);
	if (!location) error(404, `No station is configured for "${params.slug}".`);
	return { report: await getWeatherReport(location) };
};
