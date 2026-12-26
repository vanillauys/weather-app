import type { Place } from '$lib/entities/weather';
import { placeContext, sentenceCase } from '$lib/weather/describe';
import { distanceKm, pinSlug, plainName } from './geo';

export interface FoundPlace {
	id: Place['id'];
	slug: string;
	name: string;
	/** One line that tells two places with the same name apart. */
	context: string;
}

interface Famous extends FoundPlace {
	lat: number;
	lon: number;
}

const WIKIPEDIA_URL = 'https://en.wikipedia.org/w/api.php';

/**
 * Search the whole globe. GeoNames knows each town and park by name.
 * Wikipedia knows landmarks, regions, and other names of a place.
 */
export async function findPlaces(query: string, signal: AbortSignal): Promise<FoundPlace[]> {
	const [named, famous] = await Promise.all([
		searchGeoNames(query, signal),
		searchWikipedia(query, 'title', signal)
	]);
	const found = merge(famous, named);
	return found.length > 0 ? found : searchWikipedia(query, 'text', signal);
}

async function searchGeoNames(query: string, signal: AbortSignal): Promise<Place[]> {
	const response = await fetch(`/api/places?q=${encodeURIComponent(query)}`, { signal });
	if (!response.ok) throw new Error(`The place search answered ${response.status}.`);
	return ((await response.json()) as { places: Place[] }).places;
}

/** The browser asks Wikipedia itself, because the request limit counts for each visitor. */
async function searchWikipedia(
	query: string,
	mode: 'title' | 'text',
	signal: AbortSignal
): Promise<Famous[]> {
	const params = new URLSearchParams({
		action: 'query',
		format: 'json',
		formatversion: '2',
		origin: '*',
		redirects: '1',
		prop: 'coordinates|description',
		coprop: 'globe',
		colimit: 'max',
		...(mode === 'title'
			? { generator: 'prefixsearch', gpssearch: query, gpslimit: '10' }
			: { generator: 'search', gsrsearch: query, gsrlimit: '10' })
	});
	let pages: WikipediaPage[] = [];
	try {
		const response = await fetch(`${WIKIPEDIA_URL}?${params}`, {
			signal: AbortSignal.any([signal, AbortSignal.timeout(2500)])
		});
		if (response.ok) pages = ((await response.json()) as WikipediaAnswer).query?.pages ?? [];
	} catch (cause) {
		// GeoNames still answers when Wikipedia does not.
		if (signal.aborted) throw cause;
	}

	const typed = plainName(query).split('-');
	return pages
		.sort((a, b) => a.index - b.index)
		.filter(({ index, title, description = '', coordinates }) => {
			if (coordinates?.[0].globe !== 'earth') return false;
			// "1995 terrorist attack" is an event, not a place.
			if (/^\d{4}\b/.test(description)) return false;
			// Without a description, nobody can tell this place from the others.
			if (!description && index > 1) return false;
			const words = plainName(mode === 'title' ? title : `${title} ${description}`).split('-');
			return index === 1 || typed.every((part) => words.some((word) => word.startsWith(part)));
		})
		.slice(0, 4)
		.map(({ title, description = '', coordinates }) => {
			const [{ lat, lon }] = coordinates!;
			// "Worcester, South Africa" and "Mercury (planet)" have a name and an addition.
			const name = title.replace(/\s*[,(].*$/, '');
			const slug = pinSlug(name, lat, lon);
			return { id: slug, slug, name, context: sentenceCase(description), lat, lon };
		});
}

/** Famous places first. A place that both sources have keeps its GeoNames address. */
function merge(famous: Famous[], named: Place[]): FoundPlace[] {
	const rest = [...named];
	const found = famous.map((item): FoundPlace => {
		const twin = rest.findIndex(
			(place) =>
				plainName(place.name) === plainName(item.name) &&
				distanceKm(place.lat, place.lon, item.lat, item.lon) < 60
		);
		if (twin === -1) return item;
		const [{ id, slug, name }] = rest.splice(twin, 1);
		return { id, slug, name, context: item.context };
	});
	for (const place of rest) {
		const area = placeContext(place);
		const kind = place.kind === 'town' ? '' : sentenceCase(place.kind);
		found.push({
			id: place.id,
			slug: place.slug,
			name: place.name,
			context: kind && area ? `${kind} in ${area}` : kind || area
		});
	}
	return [...new Map(found.map((item) => [item.id, item])).values()].slice(0, 10);
}

interface WikipediaPage {
	index: number;
	title: string;
	description?: string;
	coordinates?: { lat: number; lon: number; globe: string }[];
}

interface WikipediaAnswer {
	query?: { pages?: WikipediaPage[] };
}
