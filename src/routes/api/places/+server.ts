import { json } from '@sveltejs/kit';
import { searchPlaces } from '$lib/server/places';
import type { RequestHandler } from './$types';

/** GET /api/places?q=paris+texas - places that match the text, best match first. */
export const GET: RequestHandler = async ({ url, setHeaders }) => {
	const query = (url.searchParams.get('q') ?? '').trim().slice(0, 80);
	setHeaders({ 'cache-control': 'public, max-age=86400', 'access-control-allow-origin': '*' });
	return json({ places: query.length < 2 ? [] : await searchPlaces(query) });
};
