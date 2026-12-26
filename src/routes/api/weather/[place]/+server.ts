import { json } from '@sveltejs/kit';
import { getWeatherReport } from '$lib/server/openweather';
import { resolvePlace } from '$lib/server/places';
import type { RequestHandler } from './$types';

/** GET /api/weather/cape-town-3369157 - the complete report as JSON. */
export const GET: RequestHandler = async ({ params, setHeaders }) => {
	const report = await getWeatherReport(await resolvePlace(params.place));
	setHeaders({ 'cache-control': 'public, max-age=300', 'access-control-allow-origin': '*' });
	return json(report);
};
