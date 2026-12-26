import { HOME } from '$lib/places/featured';
import { getWeatherReport } from '$lib/server/openweather';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	return { report: await getWeatherReport(HOME) };
};
