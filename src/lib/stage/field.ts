import {
	ClampToEdgeWrapping,
	DataTexture,
	DataUtils,
	HalfFloatType,
	LinearFilter,
	RGBAFormat,
	Vector3
} from 'three';
import { GRID, RADIUS_M, type Relief } from '$lib/places/terrain-format';

export interface Field {
	texture: DataTexture;
	/** World height of the ground at the place itself. */
	centreY: number;
	/** The highest point on the disc. Null on flat land. */
	peak: { position: Vector3; elevationM: number } | null;
	highestY: number;
	minKm: number;
	rangeKm: number;
	contourKm: number;
	/** The yaw that puts the high ground at the back of the view. */
	yaw: number;
}

/** The height of the relief on the disc, in world units, for flat land. */
const TARGET_RELIEF = 0.21;

export function buildField(relief: Relief): Field {
	const { heights, water, minM, maxM } = relief;
	const cells = GRID * GRID;
	const range = maxM - minM;
	const scale = Math.min(6, Math.max(1, TARGET_RELIEF / Math.max(1e-6, range / RADIUS_M))) / RADIUS_M;

	const blurred = boxBlur(heights, 7);
	// The water is a grid of yes and no. A blur rounds the steps of the coast.
	const coast = boxBlur(boxBlur(Float32Array.from(water, (depth) => Math.min(1, depth)), 1), 1);
	const data = new Uint16Array(cells * 4);
	let peakIndex = -1;
	let pullX = 0;
	let pullZ = 0;
	for (let i = 0; i < cells; i++) {
		const y = (heights[i] - minM) * scale;
		const relative = Math.min(1, Math.max(0, 0.5 + (heights[i] - blurred[i]) * scale * 18));
		data[i * 4] = DataUtils.toHalfFloat(y);
		data[i * 4 + 1] = DataUtils.toHalfFloat(heights[i] / 1000);
		data[i * 4 + 2] = DataUtils.toHalfFloat(coast[i] < 0.999 ? coast[i] : Math.max(1, water[i] / 2));
		data[i * 4 + 3] = DataUtils.toHalfFloat(relative);

		const x = ((i % GRID) / (GRID - 1)) * 2 - 1;
		const z = (Math.floor(i / GRID) / (GRID - 1)) * 2 - 1;
		const radius = Math.hypot(x, z);
		if (radius > 0.93) continue;
		pullX += y * x;
		pullZ += y * z;
		if (peakIndex === -1 || heights[i] > heights[peakIndex]) peakIndex = i;
	}

	const texture = new DataTexture(data, GRID, GRID, RGBAFormat, HalfFloatType);
	texture.minFilter = LinearFilter;
	texture.magFilter = LinearFilter;
	texture.wrapS = ClampToEdgeWrapping;
	texture.wrapT = ClampToEdgeWrapping;
	texture.needsUpdate = true;

	const centre = (GRID / 2) * GRID + GRID / 2;
	const rangeKm = range / 1000;
	return {
		texture,
		centreY: (heights[centre] - minM) * scale,
		peak:
			range > 140
				? {
						position: new Vector3(
							((peakIndex % GRID) / (GRID - 1)) * 2 - 1,
							(heights[peakIndex] - minM) * scale,
							(Math.floor(peakIndex / GRID) / (GRID - 1)) * 2 - 1
						),
						// The highest point can be in a corner, outside the disc.
						elevationM: heights[peakIndex] === maxM ? relief.peakM : heights[peakIndex]
					}
				: null,
		highestY: range * scale,
		minKm: minM / 1000,
		rangeKm,
		contourKm: rangeKm > 1.6 ? 0.2 : rangeKm > 0.45 ? 0.1 : rangeKm > 0.15 ? 0.04 : 0.01,
		// The camera stands at (sin yaw, cos yaw), opposite the high ground.
		yaw: range > 60 ? Math.atan2(-pullX, -pullZ) : 0
	};
}

/** A flat slab, from which the first place rises. */
export function flatField(): DataTexture {
	const texture = new DataTexture(
		new Uint16Array([0, 0, 0, 0.5].map((value) => DataUtils.toHalfFloat(value))),
		1,
		1,
		RGBAFormat,
		HalfFloatType
	);
	texture.needsUpdate = true;
	return texture;
}

function boxBlur(source: Float32Array, radius: number): Float32Array {
	const pass = (input: Float32Array, stride: number, lineStride: number) => {
		const output = new Float32Array(input.length);
		for (let line = 0; line < GRID; line++) {
			const start = line * lineStride;
			const at = (k: number) => input[start + Math.min(GRID - 1, Math.max(0, k)) * stride];
			let sum = 0;
			for (let k = -radius; k <= radius; k++) sum += at(k);
			for (let k = 0; k < GRID; k++) {
				output[start + k * stride] = sum / (radius * 2 + 1);
				sum += at(k + radius + 1) - at(k - radius);
			}
		}
		return output;
	};
	return pass(pass(source, 1, GRID), GRID, 1);
}
