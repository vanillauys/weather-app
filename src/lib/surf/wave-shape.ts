// The profile of a wave while it breaks. X points to the beach and Y points up,
// both in wave heights. Y is 0 at the still water. Each stage has the same 21
// points: the back of the wave, the crest, the lip and its underside, the wall
// of the tube, the foot, and the trough. The 3D scene and the flat picture
// both read from here.

type Point = [x: number, y: number];

/** The points as an SVG path without its first letter. Short steps make the page small. */
export function pathThrough(points: number[][], digits: number): string {
	const unit = 10 ** digits;
	const whole = points.map((point) => point.map((v) => Math.round(v * unit)));
	const text = (v: number) => (v / unit).toFixed(digits).replace(/\.?0+$/, '').replace(/^(-?)0\./, '$1.') || '0';
	return whole
		.map(([x, y], i) => (i ? [x - whole[i - 1][0], y - whole[i - 1][1]] : [x, y]).map(text).join(' '))
		.join('l');
}

interface Stage {
	/** The age of the break. 0 is the moment the lip starts to fall, and at 1 it lands. */
	age: number;
	points: Point[];
}

/** The place of each point on calm water. The foam texture stretches from here. */
export const REST = [
	-3.2, -2.4, -1.75, -1.2, -0.8, -0.45, -0.18, 0.05, 0.25, 0.42, 0.57, 0.7, 0.83, 0.97, 1.12, 1.28,
	1.45, 1.65, 1.9, 2.2, 2.6
];
export const POINTS = REST.length;

const SWELL: Stage = {
	age: -5,
	points: REST.map((x) => {
		const edge = 1 - Math.min(1, Math.max(0, (Math.abs(x) - 1.5) / 1.1)) ** 2;
		return [x, (1.02 / Math.cosh(1.15 * x) ** 2 - 0.2) * edge];
	})
};

const STEEP: Stage = {
	age: -1.6,
	points: [
		[-3.2, 0], [-2.4, 0.03], [-1.75, 0.14], [-1.2, 0.33], [-0.8, 0.52], [-0.45, 0.69], [-0.18, 0.79],
		[0.04, 0.82], [0.21, 0.79], [0.34, 0.71], [0.44, 0.61], [0.53, 0.49], [0.62, 0.37], [0.72, 0.25],
		[0.84, 0.13], [0.98, 0.02], [1.15, -0.08], [1.38, -0.15], [1.7, -0.18], [2.1, -0.12], [2.6, 0]
	]
};

/** The back of the wave stays about the same while the front falls. */
const back = (lift = 1): Point[] => [
	[-3.2, 0], [-2.4, 0.04 * lift], [-1.7, 0.16 * lift], [-1.12, 0.36 * lift], [-0.72, 0.54 * lift]
];

const TROUGH: Point[] = [[1.6, -0.19], [2.05, -0.13], [2.6, 0]];

const BORE: Stage[] = [
	{
		age: 3.4,
		points: [
			[-3.2, 0], [-2.4, 0.05], [-1.7, 0.14], [-1.1, 0.25], [-0.6, 0.35], [-0.15, 0.43], [0.25, 0.49],
			[0.6, 0.52], [0.9, 0.51], [1.15, 0.47], [1.35, 0.4], [1.49, 0.31], [1.59, 0.21], [1.67, 0.11],
			[1.74, 0.02], [1.81, -0.05], [1.9, -0.09], [2.0, -0.11], [2.14, -0.1], [2.33, -0.06], [2.6, 0]
		]
	},
	{
		age: 10,
		points: [
			[-3.2, 0], [-2.4, 0.03], [-1.7, 0.08], [-1.1, 0.14], [-0.6, 0.2], [-0.15, 0.25], [0.25, 0.29],
			[0.6, 0.31], [0.9, 0.31], [1.15, 0.29], [1.35, 0.25], [1.5, 0.2], [1.61, 0.14], [1.7, 0.08],
			[1.78, 0.02], [1.86, -0.02], [1.94, -0.04], [2.03, -0.05], [2.16, -0.05], [2.34, -0.03], [2.6, 0]
		]
	}
];

/** The lip falls from the top in a curve, as a thrown ball does. */
export const HOLLOW: Stage[] = [
	SWELL,
	STEEP,
	{
		age: 0,
		points: [
			...back(1.04), [-0.36, 0.7], [-0.09, 0.8], [0.13, 0.84], [0.31, 0.83], [0.45, 0.78], [0.52, 0.7],
			[0.5, 0.62], [0.46, 0.53], [0.43, 0.42], [0.43, 0.3], [0.49, 0.16], [0.62, 0.02], [0.86, -0.11],
			...withFront(1.22, -0.18)
		]
	},
	{
		age: 0.5,
		points: [
			...back(1.02), [-0.34, 0.69], [-0.04, 0.8], [0.23, 0.84], [0.5, 0.82], [0.76, 0.73], [0.96, 0.55],
			[0.86, 0.62], [0.68, 0.69], [0.49, 0.68], [0.34, 0.57], [0.27, 0.37], [0.34, 0.14], [0.58, -0.05],
			...withFront(1.05, -0.17)
		]
	},
	{
		age: 1,
		points: [
			...back(0.98), [-0.34, 0.66], [-0.04, 0.77], [0.27, 0.81], [0.62, 0.75], [0.98, 0.52], [1.34, -0.02],
			[1.17, 0.18], [0.94, 0.46], [0.68, 0.62], [0.43, 0.58], [0.28, 0.38], [0.31, 0.13], [0.55, -0.07],
			...withFront(1.0, -0.17)
		]
	},
	{
		age: 1.7,
		points: [
			...back(0.86), [-0.3, 0.57], [0.02, 0.65], [0.34, 0.68], [0.7, 0.66], [1.04, 0.58], [1.34, 0.44],
			[1.5, 0.3], [1.58, 0.18], [1.62, 0.09], [1.66, 0.01], [1.71, -0.05], [1.77, -0.1], [1.86, -0.13],
			[2.02, -0.13], [2.27, -0.08], [2.6, 0]
		]
	},
	...BORE
];

/** The crest crumbles, and the foam slides down the face. */
export const SOFT: Stage[] = [
	SWELL,
	STEEP,
	{
		age: 0,
		points: [
			...back(1), [-0.4, 0.7], [-0.14, 0.81], [0.06, 0.84], [0.21, 0.81], [0.32, 0.73], [0.41, 0.63],
			[0.49, 0.53], [0.57, 0.42], [0.66, 0.31], [0.77, 0.2], [0.89, 0.1], [1.03, 0], [1.22, -0.09],
			...withFront(1.5, -0.16)
		]
	},
	{
		age: 0.5,
		points: [
			...back(0.98), [-0.38, 0.69], [-0.1, 0.79], [0.12, 0.82], [0.29, 0.8], [0.43, 0.72], [0.52, 0.61],
			[0.57, 0.52], [0.62, 0.43], [0.69, 0.33], [0.79, 0.21], [0.91, 0.1], [1.05, 0], [1.24, -0.1],
			...withFront(1.5, -0.16)
		]
	},
	{
		age: 1,
		points: [
			...back(0.94), [-0.36, 0.66], [-0.06, 0.75], [0.18, 0.78], [0.39, 0.76], [0.56, 0.68], [0.68, 0.56],
			[0.76, 0.45], [0.82, 0.35], [0.88, 0.26], [0.96, 0.16], [1.06, 0.06], [1.18, -0.03], [1.34, -0.11],
			...withFront(1.56, -0.15)
		]
	},
	{
		age: 1.9,
		points: [
			...back(0.82), [-0.3, 0.55], [0.02, 0.63], [0.32, 0.66], [0.6, 0.64], [0.84, 0.57], [1.02, 0.46],
			[1.14, 0.35], [1.23, 0.24], [1.31, 0.14], [1.4, 0.05], [1.5, -0.03], [1.62, -0.09], [1.76, -0.12],
			[1.95, -0.13], [2.24, -0.08], [2.6, 0]
		]
	},
	...BORE
];

/** The last three points, with the trough in front of the foot. */
function withFront(x: number, y: number): Point[] {
	return [[x, y], [(x + TROUGH[1][0]) / 2 + 0.05, -0.15], TROUGH[2]];
}

/** Hermite interpolation through uneven steps, without a jump in the slope. */
function hermite(at: number, places: number[], values: number[]): number {
	const last = places.length - 1;
	const x = Math.min(places[last], Math.max(places[0], at));
	const i = Math.min(last, Math.max(1, places.findIndex((place) => place >= x)));
	const slope = (k: number) =>
		k === 0 || k === last
			? 0
			: (values[k + 1] - values[k - 1]) / (places[k + 1] - places[k - 1]);
	const step = places[i] - places[i - 1];
	const t = (x - places[i - 1]) / step;
	const [t2, t3] = [t * t, t * t * t];
	return (
		(2 * t3 - 3 * t2 + 1) * values[i - 1] +
		(t3 - 2 * t2 + t) * step * slope(i - 1) +
		(3 * t2 - 2 * t3) * values[i] +
		(t3 - t2) * step * slope(i)
	);
}

/** One point of a profile. `along` runs from 0 at the back to 1 at the front. */
export function profileAt(along: number, age: number, hollow: number): Point {
	const spline = (stages: Stage[]): Point => {
		const at = Math.min(POINTS - 1.0001, Math.max(0, along * (POINTS - 1)));
		const i = Math.floor(at);
		const t = at - i;
		const ages = stages.map((stage) => stage.age);
		const axis = (k: 0 | 1) => {
			const p = [-1, 0, 1, 2].map((d) => {
				const point = Math.min(POINTS - 1, Math.max(0, i + d));
				return hermite(age, ages, stages.map((stage) => stage.points[point][k]));
			});
			// Catmull-Rom between the points.
			return (
				0.5 *
				(2 * p[1] +
					(p[2] - p[0]) * t +
					(2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * t * t +
					(3 * p[1] - p[0] - 3 * p[2] + p[3]) * t * t * t)
			);
		};
		return [axis(0), axis(1)];
	};
	const [a, b] = [spline(SOFT), spline(HOLLOW)];
	return [a[0] + (b[0] - a[0]) * hollow, a[1] + (b[1] - a[1]) * hollow];
}
