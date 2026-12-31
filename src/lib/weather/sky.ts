import type { Conditions } from '$lib/entities/weather';

// The sky is the theme. The altitude of the sun and the conditions give one
// set of colours, and the page and the 3D stage both read from it.

/** OKLab: lightness, green-red, blue-yellow. */
type Lab = [number, number, number];
export type Rgb = [number, number, number];

export interface Sky {
	top: Lab;
	mid: Lab;
	low: Lab;
	/** The light of the sun or the moon on the relief, linear RGB x strength. */
	light: Rgb;
	/** The light of the open sky on the relief. */
	ambient: Rgb;
	cloudLit: Rgb;
	cloudShade: Rgb;
	/** 0 is day, 1 is full night. */
	night: number;
}

function lch(l: number, c: number, h: number): Lab {
	const rad = (h * Math.PI) / 180;
	return [l, c * Math.cos(rad), c * Math.sin(rad)];
}

interface Key {
	altitude: number;
	top: Lab;
	mid: Lab;
	low: Lab;
	light: Lab;
	lightPower: number;
	ambient: Lab;
	ambientPower: number;
}

// Clear sky, keyed on the altitude of the sun in degrees.
const KEYS: Key[] = [
	{
		altitude: -16,
		top: lch(0.17, 0.045, 268),
		mid: lch(0.22, 0.05, 262),
		low: lch(0.28, 0.05, 250),
		light: lch(0.8, 0.05, 255),
		lightPower: 0.34,
		ambient: lch(0.5, 0.08, 262),
		ambientPower: 0.42
	},
	{
		altitude: -7,
		top: lch(0.24, 0.07, 270),
		mid: lch(0.31, 0.08, 285),
		low: lch(0.43, 0.09, 330),
		light: lch(0.7, 0.07, 280),
		lightPower: 0.3,
		ambient: lch(0.55, 0.09, 275),
		ambientPower: 0.6
	},
	{
		altitude: -1.5,
		top: lch(0.42, 0.09, 272),
		mid: lch(0.66, 0.1, 20),
		low: lch(0.8, 0.12, 62),
		light: lch(0.74, 0.17, 42),
		lightPower: 1.1,
		ambient: lch(0.62, 0.07, 300),
		ambientPower: 0.75
	},
	{
		altitude: 5,
		top: lch(0.7, 0.07, 250),
		mid: lch(0.83, 0.07, 72),
		low: lch(0.88, 0.09, 72),
		light: lch(0.84, 0.14, 62),
		lightPower: 2.5,
		ambient: lch(0.72, 0.045, 262),
		ambientPower: 0.72
	},
	{
		altitude: 16,
		top: lch(0.73, 0.09, 240),
		mid: lch(0.84, 0.06, 225),
		low: lch(0.92, 0.045, 90),
		light: lch(0.94, 0.07, 82),
		lightPower: 2.45,
		ambient: lch(0.78, 0.05, 245),
		ambientPower: 0.72
	},
	{
		altitude: 40,
		top: lch(0.71, 0.105, 240),
		mid: lch(0.81, 0.08, 230),
		low: lch(0.91, 0.045, 215),
		light: lch(0.98, 0.03, 90),
		lightPower: 2.4,
		ambient: lch(0.8, 0.05, 240),
		ambientPower: 0.74
	}
];

// Overcast colours for full day. The night factor darkens them.
const OVERCAST: Record<Conditions['kind'], [Lab, Lab, Lab]> = {
	clear: [lch(0.74, 0.03, 245), lch(0.81, 0.025, 240), lch(0.88, 0.02, 230)],
	partly: [lch(0.74, 0.03, 245), lch(0.81, 0.025, 240), lch(0.88, 0.02, 230)],
	clouds: [lch(0.74, 0.022, 245), lch(0.81, 0.018, 240), lch(0.87, 0.014, 230)],
	fog: [lch(0.83, 0.012, 235), lch(0.87, 0.01, 230), lch(0.9, 0.01, 220)],
	drizzle: [lch(0.68, 0.028, 240), lch(0.75, 0.024, 235), lch(0.82, 0.02, 225)],
	rain: [lch(0.64, 0.035, 240), lch(0.71, 0.03, 235), lch(0.79, 0.025, 225)],
	snow: [lch(0.82, 0.018, 245), lch(0.87, 0.014, 240), lch(0.92, 0.01, 235)],
	thunder: [lch(0.27, 0.045, 275), lch(0.35, 0.045, 268), lch(0.46, 0.04, 255)]
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixLab = (a: Lab, b: Lab, t: number): Lab => [
	mix(a[0], b[0], t),
	mix(a[1], b[1], t),
	mix(a[2], b[2], t)
];
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export function skyFor(
	sunAltitude: number,
	conditions: Pick<Conditions, 'kind' | 'cloudPercent'>
): Sky {
	const next = KEYS.findIndex((key) => key.altitude >= sunAltitude);
	const b = next === -1 ? KEYS[KEYS.length - 1] : KEYS[next];
	const a = next <= 0 ? b : KEYS[next - 1];
	const t = a === b ? 0 : (sunAltitude - a.altitude) / (b.altitude - a.altitude);

	const night = clamp01((2 - sunAltitude) / 12);
	const { kind } = conditions;
	const thick = kind === 'fog' || kind === 'rain' || kind === 'thunder' || kind === 'snow';
	const cover = thick ? 1 : clamp01((conditions.cloudPercent - 45) / 55);
	// Keep some of the colour of the sky at dusk, also below a full cover.
	const grey = cover * (0.92 - 0.25 * Math.exp(-(((sunAltitude + 1) / 5) ** 2)));
	const dim = mix(1, 0.33, night);
	const overcast = OVERCAST[kind].map(
		([l, aa, bb]): Lab => [l * dim, aa * mix(1, 1.2, night), bb * mix(1, 1.2, night)]
	);

	const lightPower = mix(a.lightPower, b.lightPower, t) * mix(1, 0.3, grey);
	const ambientPower = mix(a.ambientPower, b.ambientPower, t) * mix(1, 1.15, grey);
	const light = mixLab(a.light, b.light, t);
	const ambient = mixLab(a.ambient, b.ambient, t);
	const [top, mid, low] = legible(
		mixLab(mixLab(a.top, b.top, t), overcast[0], grey),
		mixLab(mixLab(a.mid, b.mid, t), overcast[1], grey),
		mixLab(mixLab(a.low, b.low, t), overcast[2], grey)
	);
	const storm = kind === 'thunder' ? 0.42 : kind === 'rain' ? 0.72 : 1;

	return {
		top,
		mid,
		low,
		light: scale(toLinear(mixLab(light, [light[0], 0, 0], grey * 0.8)), lightPower * storm),
		ambient: scale(toLinear(ambient), ambientPower * mix(1, 0.8, 1 - storm)),
		cloudLit: scale(toLinear(mixLab(light, [light[0], 0, 0], 0.35)), mix(1.2, 0.2, night) * storm),
		cloudShade: scale(toLinear(mixLab(ambient, low, 0.35)), mix(0.78, 0.34, night) * storm),
		night
	};
}

/**
 * Near sunset the sky is too light for light ink and too dark for dark ink.
 * Move it to the nearer side, so the text always has a contrast of 4.5 to 1.
 */
function legible(top: Lab, mid: Lab, low: Lab): [Lab, Lab, Lab] {
	const reach = (colour: Lab, dark: boolean, behindText: (colour: Lab) => Lab = (c) => c): Lab => {
		const next: Lab = [...colour];
		const readable = () => {
			const value = luminance(behindText(next));
			return dark ? value > 0.222 : value < 0.165;
		};
		while (!readable() && next[0] > 0 && next[0] < 1) next[0] += dark ? 0.005 : -0.005;
		return next;
	};
	const upperDark = luminance(mixLab(top, mid, 0.5)) > 0.19;
	const upper = reach(top, upperDark);
	const middle = reach(mid, upperDark);
	const lowerDark = luminance(mixLab(middle, low, 0.75)) > 0.19;
	const lower = reach(low, lowerDark);
	return [upper, middle, reach(lower, lowerDark, (colour) => mixLab(middle, colour, 0.5))];
}

function scale(rgb: Rgb, by: number): Rgb {
	return [rgb[0] * by, rgb[1] * by, rgb[2] * by];
}

/** OKLab to linear sRGB, without values below zero. */
export function toLinear([l, a, b]: Lab): Rgb {
	const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return [
		Math.max(0, 4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z),
		Math.max(0, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z),
		Math.max(0, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z)
	];
}

const css = ([l, a, b]: Lab) => `oklab(${l.toFixed(3)} ${a.toFixed(4)} ${b.toFixed(4)})`;

function hex(colour: Lab): string {
	const channels = toLinear(colour).map((value) => {
		const v = Math.min(1, value);
		const encoded = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
		return Math.round(encoded * 255)
			.toString(16)
			.padStart(2, '0');
	});
	return `#${channels.join('')}`;
}

function luminance(colour: Lab): number {
	const [r, g, b] = toLinear(colour).map((channel) => Math.min(1, channel));
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const DARK_INK = { ink: 'oklch(0.2 0.03 255)', luminance: 0.008 };
const LIGHT_INK = { ink: 'oklch(0.985 0.006 250)', luminance: 0.955 };

/** The ink with the better contrast on the worst of the colours behind it. */
function inkOn(...behind: Lab[]): { ink: string; dark: boolean } {
	const values = behind.map(luminance);
	const onDark = (LIGHT_INK.luminance + 0.05) / (Math.max(...values) + 0.05);
	const onLight = (Math.min(...values) + 0.05) / (DARK_INK.luminance + 0.05);
	return onDark > onLight ? { ink: LIGHT_INK.ink, dark: false } : { ink: DARK_INK.ink, dark: true };
}

export interface SkyCss {
	style: string;
	themeColor: string;
	/** The colour of the sky near the horizon. */
	horizon: string;
	/** "day" has dark ink on paper panels. "night" has light ink. */
	tone: 'day' | 'night';
	/** The ink in the upper part of the page, for the 3D stage. */
	darkInk: boolean;
}

export function skyCss(sky: Sky): SkyCss {
	const upper = inkOn(sky.top, sky.mid);
	const lower = inkOn(mixLab(sky.mid, sky.low, 0.5), sky.low);
	return {
		style: [
			`--sky-top:${css(sky.top)}`,
			`--sky-mid:${css(sky.mid)}`,
			`--sky-low:${css(sky.low)}`,
			`--ink-upper:${upper.ink}`,
			`--ink-lower:${lower.ink}`
		].join(';'),
		themeColor: hex(sky.top),
		horizon: css(mixLab(sky.mid, sky.low, 0.5)),
		tone: upper.dark ? 'day' : 'night',
		darkInk: lower.dark
	};
}
