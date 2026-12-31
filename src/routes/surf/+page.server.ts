import { getCoast } from '$lib/server/surf';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({ coast: await getCoast() });
