import { loadLocations } from '$lib/server/locations';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = () => {
	return { locations: loadLocations() };
};
