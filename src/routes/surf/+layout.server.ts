import type { LayoutServerLoad } from './$types';

// This load reads the address, so SvelteKit gets the time again for each page.
export const load: LayoutServerLoad = ({ url }) => ({ path: url.pathname, nowMs: Date.now() });
