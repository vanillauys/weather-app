import type { Handle } from '@sveltejs/kit';
import { HOME } from '$lib/places/featured';

/** Send the Markdown version of a place page to a client that asks for it. */
export const handle: Handle = async ({ event, resolve }) => {
	const isPlacePage = event.route.id === '/' || event.route.id === '/[place]';
	if (!isPlacePage || event.isDataRequest) return resolve(event);

	if (event.request.headers.get('accept')?.includes('text/markdown')) {
		const response = await event.fetch(`/${event.params.place ?? HOME.slug}.md`);
		response.headers.set('vary', 'accept');
		return response;
	}
	const response = await resolve(event);
	response.headers.append('vary', 'accept');
	return response;
};
