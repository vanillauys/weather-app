/** "São Paulo" becomes "sao-paulo". */
export function plainName(name: string): string {
	return name
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

/** "São Paulo" becomes "sao-paulo-3448439". */
export function placeSlug(name: string, id: number): string {
	const text = plainName(name);
	return text ? `${text}-${id}` : String(id);
}

/** The slug of a place that GeoNames does not have, e.g. "eiffel-tower@48.858,2.294". */
export function pinSlug(name: string, lat: number, lon: number): string {
	return `${plainName(name)}@${Number(lat.toFixed(3))},${Number(lon.toFixed(3))}`;
}

export function distanceKm(latA: number, lonA: number, latB: number, lonB: number): number {
	const rad = Math.PI / 180;
	const a =
		Math.sin(((latB - latA) * rad) / 2) ** 2 +
		Math.cos(latA * rad) * Math.cos(latB * rad) * Math.sin(((lonB - lonA) * rad) / 2) ** 2;
	return 12742 * Math.asin(Math.sqrt(a));
}
