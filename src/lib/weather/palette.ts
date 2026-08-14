import type { WeatherKind } from '$lib/entities/weather';

// The weather is the theme. Every condition and time of day gets its own
// hand-tuned OKLCH palette; the scene and the readout both read from it.

export interface ScenePalette {
	skyTop: string;
	skyMid: string;
	skyLow: string;
	hillBack: string;
	hillMid: string;
	hillFront: string;
	tree: string;
	cloud: string;
	cloudOpacity: number;
	halo: string;
	ink: string;
	inkSoft: string;
	chip: string;
	chipBorder: string;
	drop: string;
	inkIsLight: boolean;
}

const LIGHT_INK = {
	ink: 'oklch(0.985 0.005 255)',
	inkSoft: 'oklch(0.95 0.01 255 / 0.72)',
	chip: 'oklch(1 0 0 / 0.09)',
	chipBorder: 'oklch(1 0 0 / 0.15)',
	inkIsLight: true
};

const DARK_INK = {
	ink: 'oklch(0.25 0.03 255)',
	inkSoft: 'oklch(0.32 0.03 255 / 0.74)',
	chip: 'oklch(0.25 0.03 255 / 0.07)',
	chipBorder: 'oklch(0.25 0.03 255 / 0.14)',
	inkIsLight: false
};

const DAY: Record<WeatherKind, ScenePalette> = {
	clear: {
		skyTop: 'oklch(0.58 0.13 247)',
		skyMid: 'oklch(0.74 0.1 236)',
		skyLow: 'oklch(0.9 0.055 95)',
		hillBack: 'oklch(0.66 0.06 180)',
		hillMid: 'oklch(0.5 0.07 170)',
		hillFront: 'oklch(0.33 0.06 165)',
		tree: 'oklch(0.29 0.06 162)',
		cloud: 'oklch(0.97 0.01 250)',
		cloudOpacity: 0.9,
		halo: 'oklch(0.9 0.13 92)',
		drop: 'oklch(0.92 0.02 250 / 0.55)',
		...LIGHT_INK
	},
	partly: {
		skyTop: 'oklch(0.63 0.11 244)',
		skyMid: 'oklch(0.77 0.08 234)',
		skyLow: 'oklch(0.89 0.045 100)',
		hillBack: 'oklch(0.64 0.055 182)',
		hillMid: 'oklch(0.48 0.06 172)',
		hillFront: 'oklch(0.32 0.055 166)',
		tree: 'oklch(0.28 0.055 162)',
		cloud: 'oklch(0.96 0.01 250)',
		cloudOpacity: 0.94,
		halo: 'oklch(0.9 0.12 92)',
		drop: 'oklch(0.92 0.02 250 / 0.55)',
		...LIGHT_INK
	},
	clouds: {
		skyTop: 'oklch(0.66 0.03 252)',
		skyMid: 'oklch(0.74 0.025 248)',
		skyLow: 'oklch(0.82 0.02 240)',
		hillBack: 'oklch(0.6 0.03 200)',
		hillMid: 'oklch(0.46 0.035 190)',
		hillFront: 'oklch(0.31 0.03 182)',
		tree: 'oklch(0.28 0.03 180)',
		cloud: 'oklch(0.87 0.012 250)',
		cloudOpacity: 1,
		halo: 'oklch(0.88 0.03 250)',
		drop: 'oklch(0.92 0.02 250 / 0.55)',
		...LIGHT_INK
	},
	fog: {
		skyTop: 'oklch(0.8 0.012 255)',
		skyMid: 'oklch(0.85 0.01 250)',
		skyLow: 'oklch(0.88 0.008 245)',
		hillBack: 'oklch(0.74 0.015 225)',
		hillMid: 'oklch(0.63 0.02 210)',
		hillFront: 'oklch(0.47 0.025 200)',
		tree: 'oklch(0.43 0.025 198)',
		cloud: 'oklch(0.92 0.006 250)',
		cloudOpacity: 0.55,
		halo: 'oklch(0.9 0.01 250)',
		drop: 'oklch(0.6 0.02 250 / 0.4)',
		...DARK_INK
	},
	drizzle: {
		skyTop: 'oklch(0.56 0.04 252)',
		skyMid: 'oklch(0.66 0.032 247)',
		skyLow: 'oklch(0.75 0.026 240)',
		hillBack: 'oklch(0.53 0.035 205)',
		hillMid: 'oklch(0.41 0.04 195)',
		hillFront: 'oklch(0.28 0.035 188)',
		tree: 'oklch(0.25 0.035 185)',
		cloud: 'oklch(0.79 0.015 250)',
		cloudOpacity: 1,
		halo: 'oklch(0.8 0.02 250)',
		drop: 'oklch(0.9 0.025 240 / 0.5)',
		...LIGHT_INK
	},
	rain: {
		skyTop: 'oklch(0.44 0.045 256)',
		skyMid: 'oklch(0.54 0.04 250)',
		skyLow: 'oklch(0.63 0.032 244)',
		hillBack: 'oklch(0.44 0.04 215)',
		hillMid: 'oklch(0.34 0.04 205)',
		hillFront: 'oklch(0.24 0.035 198)',
		tree: 'oklch(0.21 0.035 195)',
		cloud: 'oklch(0.68 0.02 255)',
		cloudOpacity: 1,
		halo: 'oklch(0.7 0.02 255)',
		drop: 'oklch(0.9 0.03 240 / 0.55)',
		...LIGHT_INK
	},
	snow: {
		skyTop: 'oklch(0.78 0.02 252)',
		skyMid: 'oklch(0.84 0.016 248)',
		skyLow: 'oklch(0.89 0.012 242)',
		hillBack: 'oklch(0.82 0.015 240)',
		hillMid: 'oklch(0.72 0.02 235)',
		hillFront: 'oklch(0.58 0.028 230)',
		tree: 'oklch(0.42 0.035 228)',
		cloud: 'oklch(0.92 0.008 250)',
		cloudOpacity: 0.95,
		halo: 'oklch(0.92 0.01 250)',
		drop: 'oklch(0.99 0.003 250 / 0.92)',
		...DARK_INK
	},
	thunder: {
		skyTop: 'oklch(0.27 0.05 277)',
		skyMid: 'oklch(0.36 0.045 266)',
		skyLow: 'oklch(0.47 0.04 256)',
		hillBack: 'oklch(0.3 0.04 240)',
		hillMid: 'oklch(0.22 0.035 235)',
		hillFront: 'oklch(0.16 0.03 230)',
		tree: 'oklch(0.14 0.03 228)',
		cloud: 'oklch(0.44 0.03 270)',
		cloudOpacity: 1,
		halo: 'oklch(0.5 0.03 270)',
		drop: 'oklch(0.92 0.03 250 / 0.6)',
		...LIGHT_INK
	}
};

const NIGHT: Record<WeatherKind, ScenePalette> = {
	clear: {
		skyTop: 'oklch(0.16 0.045 282)',
		skyMid: 'oklch(0.22 0.05 274)',
		skyLow: 'oklch(0.31 0.045 258)',
		hillBack: 'oklch(0.25 0.03 262)',
		hillMid: 'oklch(0.18 0.028 262)',
		hillFront: 'oklch(0.12 0.022 262)',
		tree: 'oklch(0.1 0.02 262)',
		cloud: 'oklch(0.36 0.02 268)',
		cloudOpacity: 0.7,
		halo: 'oklch(0.93 0.03 95)',
		drop: 'oklch(0.85 0.02 250 / 0.5)',
		...LIGHT_INK
	},
	partly: {
		skyTop: 'oklch(0.17 0.04 280)',
		skyMid: 'oklch(0.23 0.045 272)',
		skyLow: 'oklch(0.31 0.04 258)',
		hillBack: 'oklch(0.24 0.028 262)',
		hillMid: 'oklch(0.17 0.026 262)',
		hillFront: 'oklch(0.12 0.02 262)',
		tree: 'oklch(0.1 0.02 262)',
		cloud: 'oklch(0.34 0.02 268)',
		cloudOpacity: 0.85,
		halo: 'oklch(0.92 0.03 95)',
		drop: 'oklch(0.85 0.02 250 / 0.5)',
		...LIGHT_INK
	},
	clouds: {
		skyTop: 'oklch(0.2 0.025 272)',
		skyMid: 'oklch(0.26 0.025 266)',
		skyLow: 'oklch(0.33 0.022 256)',
		hillBack: 'oklch(0.23 0.022 260)',
		hillMid: 'oklch(0.17 0.02 260)',
		hillFront: 'oklch(0.12 0.018 260)',
		tree: 'oklch(0.1 0.017 260)',
		cloud: 'oklch(0.31 0.016 265)',
		cloudOpacity: 1,
		halo: 'oklch(0.4 0.02 265)',
		drop: 'oklch(0.85 0.02 250 / 0.5)',
		...LIGHT_INK
	},
	fog: {
		skyTop: 'oklch(0.3 0.012 265)',
		skyMid: 'oklch(0.35 0.012 260)',
		skyLow: 'oklch(0.4 0.01 255)',
		hillBack: 'oklch(0.31 0.012 258)',
		hillMid: 'oklch(0.25 0.012 258)',
		hillFront: 'oklch(0.18 0.012 258)',
		tree: 'oklch(0.16 0.012 258)',
		cloud: 'oklch(0.48 0.008 260)',
		cloudOpacity: 0.5,
		halo: 'oklch(0.5 0.01 260)',
		drop: 'oklch(0.75 0.015 255 / 0.4)',
		...LIGHT_INK
	},
	drizzle: {
		skyTop: 'oklch(0.19 0.03 272)',
		skyMid: 'oklch(0.25 0.03 264)',
		skyLow: 'oklch(0.32 0.026 254)',
		hillBack: 'oklch(0.22 0.024 258)',
		hillMid: 'oklch(0.16 0.022 258)',
		hillFront: 'oklch(0.11 0.018 258)',
		tree: 'oklch(0.09 0.017 258)',
		cloud: 'oklch(0.3 0.018 264)',
		cloudOpacity: 1,
		halo: 'oklch(0.38 0.02 264)',
		drop: 'oklch(0.86 0.025 245 / 0.45)',
		...LIGHT_INK
	},
	rain: {
		skyTop: 'oklch(0.15 0.03 274)',
		skyMid: 'oklch(0.21 0.03 266)',
		skyLow: 'oklch(0.28 0.026 256)',
		hillBack: 'oklch(0.19 0.024 258)',
		hillMid: 'oklch(0.14 0.02 258)',
		hillFront: 'oklch(0.1 0.017 258)',
		tree: 'oklch(0.08 0.016 258)',
		cloud: 'oklch(0.27 0.018 264)',
		cloudOpacity: 1,
		halo: 'oklch(0.34 0.02 264)',
		drop: 'oklch(0.86 0.028 245 / 0.5)',
		...LIGHT_INK
	},
	snow: {
		skyTop: 'oklch(0.27 0.025 265)',
		skyMid: 'oklch(0.33 0.022 258)',
		skyLow: 'oklch(0.4 0.02 250)',
		hillBack: 'oklch(0.44 0.02 250)',
		hillMid: 'oklch(0.36 0.022 248)',
		hillFront: 'oklch(0.27 0.024 246)',
		tree: 'oklch(0.18 0.024 245)',
		cloud: 'oklch(0.42 0.014 255)',
		cloudOpacity: 0.95,
		halo: 'oklch(0.5 0.015 255)',
		drop: 'oklch(0.97 0.004 250 / 0.9)',
		...LIGHT_INK
	},
	thunder: {
		skyTop: 'oklch(0.12 0.035 283)',
		skyMid: 'oklch(0.18 0.035 272)',
		skyLow: 'oklch(0.26 0.032 260)',
		hillBack: 'oklch(0.17 0.026 260)',
		hillMid: 'oklch(0.12 0.022 260)',
		hillFront: 'oklch(0.08 0.018 260)',
		tree: 'oklch(0.07 0.016 260)',
		cloud: 'oklch(0.26 0.022 270)',
		cloudOpacity: 1,
		halo: 'oklch(0.32 0.024 270)',
		drop: 'oklch(0.9 0.03 250 / 0.55)',
		...LIGHT_INK
	}
};

export function paletteFor(kind: WeatherKind, isDay: boolean): ScenePalette {
	return (isDay ? DAY : NIGHT)[kind];
}
