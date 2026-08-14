import { env } from '$env/dynamic/private';
import type { SceneBackdrop, StationLocation } from '$lib/entities/weather';

// The default keeps a fresh clone useful before any env is set.
const DEFAULT_LOCATIONS = 'cape-town|Cape Town, South Africa|Cape Town,ZA|table-mountain';

const BACKDROPS: SceneBackdrop[] = [
	'table-mountain',
	'farm',
	'wine-farm',
	'city',
	'beachfront',
	'forest'
];

/** Parse the LOCATIONS env var. See .env.example for the entry format. */
export function loadLocations(): StationLocation[] {
	const raw = (env.LOCATIONS ?? '').trim() || DEFAULT_LOCATIONS;
	const parsed = parseLocations(raw);
	return parsed.length > 0 ? parsed : parseLocations(DEFAULT_LOCATIONS);
}

export function findLocation(slug: string): StationLocation | undefined {
	return loadLocations().find((location) => location.slug === slug);
}

function parseLocations(raw: string): StationLocation[] {
	return raw
		.split(';')
		.map(parseEntry)
		.filter((entry): entry is StationLocation => entry !== null);
}

function parseEntry(entry: string): StationLocation | null {
	const fields = entry
		.split('|')
		.map((field) => field.trim())
		.filter((field) => field.length > 0);
	if (fields.length === 0) return null;
	if (fields.length === 1) {
		const [label] = fields;
		return { slug: slugify(label), label, query: label, backdrop: 'table-mountain' };
	}
	if (fields.length === 2) {
		const [label, query] = fields;
		return { slug: slugify(label), label, query, backdrop: 'table-mountain' };
	}
	const [slug, label, query, backdrop] = fields;
	return { slug: slugify(slug), label, query, backdrop: parseBackdrop(backdrop) };
}

function parseBackdrop(field: string | undefined): SceneBackdrop {
	return (BACKDROPS as string[]).includes(field ?? '')
		? (field as SceneBackdrop)
		: 'table-mountain';
}

function slugify(text: string): string {
	return text
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}
