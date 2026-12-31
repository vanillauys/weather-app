import { error } from '@sveltejs/kit';
import { getBeach } from '$lib/server/surf';
import { findSpot } from '$lib/surf/spots';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const spot = findSpot(params.spot);
	if (!spot) error(404, 'No surf spot has this address.');
	return { spot, beach: await getBeach(spot) };
};
