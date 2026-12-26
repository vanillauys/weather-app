import { resolvePlace } from '$lib/server/places';
import { getTerrain } from '$lib/server/terrain';
import type { RequestHandler } from './$types';

/** GET /api/terrain/cape-town-3369157 - the relief, see terrain-format.ts. */
export const GET: RequestHandler = async ({ params }) => {
	return new Response(await getTerrain(await resolvePlace(params.place)), {
		headers: {
			'content-type': 'application/octet-stream',
			'content-encoding': 'gzip',
			'cache-control': 'public, max-age=2592000'
		}
	});
};
