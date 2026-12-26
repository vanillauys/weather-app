import { redirect } from '@sveltejs/kit';
import { getWeatherReport } from '$lib/server/openweather';
import { placePath } from '$lib/places/featured';
import { resolvePlace } from '$lib/server/places';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const place = await resolvePlace(params.place);
	const path = placePath(place);
	if (path !== `/${params.place}`) redirect(308, path);
	return { report: await getWeatherReport(place) };
};
