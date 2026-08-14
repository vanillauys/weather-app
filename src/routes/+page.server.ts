import { error, redirect } from '@sveltejs/kit';
import { loadLocations } from '$lib/server/locations';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const [first] = loadLocations();
	if (!first) error(500, 'No locations are configured. Set LOCATIONS.');
	// 307: the first location can change with the environment.
	redirect(307, `/${first.slug}`);
};
