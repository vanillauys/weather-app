import { FEATURED, placePath } from '$lib/places/featured';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url }) => {
	const urls = FEATURED.map(
		(place) =>
			`\t<url><loc>${url.origin}${placePath(place)}</loc><changefreq>hourly</changefreq></url>`
	);
	const body = [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
		...urls,
		'</urlset>',
		''
	].join('\n');
	return new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
};
