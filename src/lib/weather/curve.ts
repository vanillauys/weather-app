export interface CurvePoint {
	x: number;
	y: number;
}

/** Tangents that keep the curve between its points (Fritsch-Carlson). */
function tangents(points: CurvePoint[]): number[] {
	const slopes = points.slice(1).map((p, i) => (p.y - points[i].y) / (p.x - points[i].x));
	return points.map((_, i) => {
		if (i === 0) return slopes[0];
		if (i === points.length - 1) return slopes[i - 1];
		const [a, b] = [slopes[i - 1], slopes[i]];
		return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
	});
}

export function curvePath(points: CurvePoint[]): string {
	const m = tangents(points);
	return points.reduce((path, p, i) => {
		if (i === 0) return `M${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
		const from = points[i - 1];
		const third = (p.x - from.x) / 3;
		return `${path}C${(from.x + third).toFixed(2)} ${(from.y + m[i - 1] * third).toFixed(2)} ${(p.x - third).toFixed(2)} ${(p.y - m[i] * third).toFixed(2)} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
	}, '');
}

/** The height of the same curve at x. */
export function curveAt(points: CurvePoint[], x: number): number {
	const m = tangents(points);
	const i = Math.min(points.length - 1, Math.max(1, points.findIndex((p) => p.x >= x)));
	const [a, b] = [points[i - 1], points[i]];
	const h = b.x - a.x;
	const t = Math.min(1, Math.max(0, (x - a.x) / h));
	const s = 1 - t;
	return (
		s * s * (1 + 2 * t) * a.y +
		t * s * s * h * m[i - 1] +
		t * t * (3 - 2 * t) * b.y -
		t * t * s * h * m[i]
	);
}
