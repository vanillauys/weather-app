import { getWeatherReport } from '$lib/server/openweather';
import { placePath } from '$lib/places/featured';
import { resolvePlace } from '$lib/server/places';
import { reportMarkdown } from '$lib/weather/describe';
import type { RequestHandler } from './$types';

/** GET /cape-town-3369157.md - the place page as Markdown. */
export const GET: RequestHandler = async ({ params, url }) => {
	const place = await resolvePlace(params.place);
	const report = await getWeatherReport(place);
	return new Response(reportMarkdown(report, url.origin + placePath(place)), {
		headers: {
			'content-type': 'text/markdown; charset=utf-8',
			'cache-control': 'public, max-age=300',
			'access-control-allow-origin': '*'
		}
	});
};
