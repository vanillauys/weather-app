/** "são-paulo" becomes "sao-paulo-3448439". */
export function placeSlug(name: string, id: number): string {
	const text = name
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
	return text ? `${text}-${id}` : String(id);
}

export function distanceKm(latA: number, lonA: number, latB: number, lonB: number): number {
	const rad = Math.PI / 180;
	const a =
		Math.sin(((latB - latA) * rad) / 2) ** 2 +
		Math.cos(latA * rad) * Math.cos(latB * rad) * Math.sin(((lonB - lonA) * rad) / 2) ** 2;
	return 12742 * Math.asin(Math.sqrt(a));
}
