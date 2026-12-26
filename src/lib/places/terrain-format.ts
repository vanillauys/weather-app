// The binary relief format that the server sends and the stage reads:
//   Float32 x 3          lowest and highest height of the grid, and the
//                        real elevation of the highest point, in metres
//   Uint16 x GRID^2      height, 0..65535 between the first two values
//   Uint8 x GRID^2       water: 0 is land, else 2 x the distance to the
//                        shore in cells
// Row 0 is the north edge. Column 0 is the west edge.

export const HEADER = 12;
export const GRID = 320;

/** Half the width of the square that the grid covers. */
export const RADIUS_M = 13_000;

export interface Relief {
	minM: number;
	maxM: number;
	/** The highest elevation, before the smooth pass lowers it. */
	peakM: number;
	/** Elevation in metres. */
	heights: Float32Array;
	water: Uint8Array;
}

export function readRelief(buffer: ArrayBuffer): Relief {
	const cells = GRID * GRID;
	const [minM, maxM, peakM] = new Float32Array(buffer, 0, 3);
	const packed = new Uint16Array(buffer, HEADER, cells);
	const heights = Float32Array.from(packed, (value) => minM + (value / 65535) * (maxM - minM));
	return { minM, maxM, peakM, heights, water: new Uint8Array(buffer, HEADER + cells * 2, cells) };
}
