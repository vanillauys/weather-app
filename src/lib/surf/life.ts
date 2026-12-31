// What moves in the picture of a beach: the wind, the sea, the light on it, and the spray.
// Each particle is a function of the time, so one frame is also a good still picture.

export interface Life {
	width: number;
	/** The heights on the screen of the horizon and of the water at the surfer. */
	horizonY: number;
	waterY: number;
	height: number;
	/** The wind in km/h: from the land to the sea, which is to the right, and away from the eye. */
	acrossKmh: number;
	awayKmh: number;
	messy: boolean;
	/** The place of the sun in pixels, its height in degrees, and the part of its light below the clouds. */
	sunX: number;
	sunDeg: number;
	sunlight: number;
	/** CSS colours of the sunlight and of the sky at the horizon. */
	sunColour: string;
	skyColour: string;
	/** The crest of the wave, the foot of the wave, and the pixels for one wave height. */
	crestX: number;
	crestY: number;
	footX: number;
	waveSize: number;
	/** The face of a wave of 1 m, from the foot to the lip. */
	face: number[][];
	/** The lit land, for its reflection, and its height on the screen. */
	land: HTMLCanvasElement | null;
	landHeight: number;
	clouds: HTMLCanvasElement[];
	cloudPercent: number;
	seed: number;
}

/** A number from 0 to 1. It is always the same for the same particle. */
function chance(a: number, b: number): number {
	let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}
const wave = (value: number) => Math.max(0, Math.sin(value));

/** The particles of one brightness go into one path, because a path for each one is slow. */
function strokes(ctx: CanvasRenderingContext2D, colour: string, width: number, steps: number) {
	const paths = Array.from({ length: steps }, () => new Path2D());
	return {
		at: (alpha: number) => paths[Math.min(steps - 1, Math.floor(alpha * steps))],
		draw(most: number) {
			ctx.strokeStyle = colour;
			ctx.lineWidth = width;
			paths.forEach((path, i) => {
				ctx.globalAlpha = (most * (i + 0.7)) / steps;
				ctx.stroke(path);
			});
			ctx.globalAlpha = 1;
		}
	};
}

/** Small waves between two lines of the sea. They are wide near the eye, and move with the wind. */
function ripples(ctx: CanvasRenderingContext2D, life: Life, t: number, top: number, bottom: number, from: number) {
	const { width, acrossKmh, sunX, sunDeg, sunlight, seed } = life;
	const deep = bottom - top;
	const count = Math.round(Math.min(280, (width * deep) / 85));
	const steps = 4;
	const [light, dark, glints] = Array.from({ length: 3 }, () =>
		Array.from({ length: steps }, () => new Path2D())
	);
	/** A thin lens, as the light on the side of a small wave. */
	const lens = (paths: Path2D[], seen: number, x: number, y: number, wide: number, tall: number) => {
		const path = paths[Math.min(steps - 1, Math.floor(seen * steps))];
		path.moveTo(x - wide, y);
		path.quadraticCurveTo(x - wide * 0.1, y - tall * 1.6, x + wide, y);
		path.quadraticCurveTo(x + wide * 0.1, y + tall * 0.7, x - wide, y);
	};
	// A low sun makes a narrow path on the water. A high sun lights all of it.
	const spread = width * (0.08 + sunDeg / 130);
	const span = width + 60;
	for (let i = 0; i < count; i++) {
		const near = chance(i, seed) ** 0.8;
		const y = top + 1.5 + near * (deep - 2.5);
		const size = from + near * (1 - from);
		const speed = (acrossKmh * 0.5 + (acrossKmh < 0 ? -3 : 3)) * (0.3 + size);
		const x = ((((chance(i, seed + 1) * span + speed * t) % span) + span) % span) - 30;
		const wide = (3 + 22 * chance(i, seed + 2) ** 2) * (0.35 + size);
		const tall = 0.45 + size * (0.5 + 0.7 * chance(i, seed + 5));
		const phase = chance(i, seed + 3) * 6.28 + t * (0.7 + chance(i, seed + 4));
		const seen = wave(phase);
		if (seen > 0.08) lens(i % 3 ? light : dark, seen * 0.99, x, y, wide, tall);
		const path = Math.exp(-(((x - sunX) / (spread * (0.6 + size))) ** 2));
		const spark = wave(phase * 2.7 + i) ** 2 * (0.12 + 0.88 * path) * sunlight;
		if (spark > 0.1) lens(glints, spark * 0.99, x + wide * 0.3, y - tall, wide * 0.4, tall * 0.9);
	}
	const paint = (paths: Path2D[], colour: string, most: number) => {
		ctx.fillStyle = colour;
		paths.forEach((path, i) => {
			ctx.globalAlpha = (most * (i + 0.7)) / steps;
			ctx.fill(path);
		});
	};
	paint(dark, '#0b4256', 0.42);
	paint(light, life.skyColour, 0.42);
	paint(glints, life.sunColour, 1);
	ctx.globalAlpha = 1;
}

/** Strong wind makes white tops on the sea. */
function whiteTops(ctx: CanvasRenderingContext2D, life: Life, t: number, top: number, bottom: number) {
	const windKmh = Math.hypot(life.acrossKmh, life.awayKmh);
	if (!life.messy && windKmh < 28) return;
	const count = Math.round(((windKmh * life.width) / 620) * 0.9) + 6;
	const foam = strokes(ctx, '#fdfcf8', 1.6, 3);
	for (let i = 0; i < count; i++) {
		const lifeS = 1.8 + 1.6 * chance(i, life.seed + 11);
		const time = t / lifeS + chance(i, life.seed + 12);
		const turn = Math.floor(time);
		const age = time - turn;
		const near = chance(i, turn * 3 + 1);
		const x = chance(i, turn * 3 + 2) * life.width + life.acrossKmh * 0.6 * age * (0.3 + near);
		const y = top + 2 + near * (bottom - top - 3);
		const wide = (3 + 7 * near) * (0.6 + 0.4 * wave(age * 3.14));
		const path = foam.at(wave(age * 3.14) * 0.99);
		path.moveTo(x - wide, y);
		path.quadraticCurveTo(x, y - 1 - 2.4 * near, x + wide, y);
	}
	foam.draw(0.8);
}

/** Lines in the air, and dust. They have the direction and the speed of the wind, also toward the eye. */
function wind(ctx: CanvasRenderingContext2D, life: Life, t: number, front: boolean) {
	const { width, horizonY, waterY, acrossKmh, awayKmh } = life;
	const windKmh = Math.hypot(acrossKmh, awayKmh);
	const seed = life.seed + (front ? 40 : 20);
	const count = Math.round((Math.min(26, 2 + windKmh * 0.6) * width) / 620 / (front ? 2.5 : 1));
	const lines = strokes(ctx, '#ffffff', front ? 1.7 : 1.3, 6);
	const dust = new Path2D();
	const [u, w] = [acrossKmh * 0.019, awayKmh * 0.019];
	const parts = 14;
	for (let i = 0; i < count; i++) {
		const lifeS = 2.6 + 2.2 * chance(i, seed);
		const time = t / lifeS + chance(i, seed + 1);
		const turn = Math.floor(time);
		const age = time - turn;
		const pick = (k: number) => chance(i * 31 + k, turn * 7 + seed);
		const deep = front ? 1.1 + pick(0) : 1.8 + 3 * pick(0);
		const startX = (pick(1) * 1.3 - 0.15) * width;
		const startY = front
			? horizonY + (pick(2) * 1.4 - 0.9) * (waterY - horizonY + 30)
			: horizonY * (0.1 + 0.86 * pick(2));
		const bend = pick(3) * 6.28;
		const place = (s: number) => {
			// Air that moves away from the eye goes to the middle of the horizon.
			const nearer = Math.exp((-w * s) / deep);
			const x = width / 2 + (startX - width / 2) * nearer + (u * width * 0.9 * s) / deep;
			const curl = Math.sin(x * 0.011 + bend) * 11 + Math.sin(x * 0.027 + bend * 2) * 4;
			return [x, horizonY + (startY - horizonY) * nearer ** 0.35 + curl / deep] as const;
		};
		const now = (age - 0.5) * lifeS;
		const seen = wave(age * Math.PI);
		let [x, y] = place(now);
		if (i % 2) dust.arc(x + 14 * bend, y + 18 - 6 * bend, seen * (front ? 1.5 : 1), 0, 6.284);
		dust.closePath();
		for (let k = 1; k <= parts; k++) {
			const [x2, y2] = place(now - (k * 0.95) / parts);
			// The line is thin at both ends.
			const path = lines.at(seen * Math.sin((Math.PI * (k - 0.5)) / parts) ** 0.8 * 0.99);
			path.moveTo(x, y);
			path.lineTo(x2, y2);
			[x, y] = [x2, y2];
		}
	}
	ctx.lineCap = 'butt';
	lines.draw(front ? 0.5 : 0.6);
	ctx.lineCap = 'round';
	ctx.fillStyle = '#ffffff';
	ctx.globalAlpha = 0.7;
	ctx.fill(dust);
	ctx.globalAlpha = 1;
}

/** Two gulls. They glide, and move their wings now and then. */
function gulls(ctx: CanvasRenderingContext2D, life: Life, t: number) {
	const { width, horizonY, seed } = life;
	ctx.strokeStyle = '#22313d';
	ctx.lineCap = 'round';
	for (let i = 0; i < 2; i++) {
		const size = (width > 800 ? 9 : 6) * (1 - i * 0.25);
		const pace = 5 + 3 * chance(i, seed + 61);
		const span = width * 0.44;
		const way = (chance(i, seed + 62) * span * 2 + pace * t) % (span * 2);
		const x = width * 0.5 + (way > span ? 2 * span - way : way);
		const y = horizonY * (0.3 + 0.16 * i + 0.1 * chance(i, seed + 63)) + Math.sin(t * 0.5 + i * 2) * 5;
		const beat = wave(t * 0.45 + i * 2.4) > 0.75 ? Math.sin(t * 13) : 0.35;
		ctx.globalAlpha = 0.72;
		ctx.lineWidth = size * 0.17;
		ctx.beginPath();
		ctx.moveTo(x - size, y - size * 0.42 * beat);
		ctx.quadraticCurveTo(x - size * 0.45, y - size * (0.34 + 0.25 * beat), x, y);
		ctx.quadraticCurveTo(x + size * 0.45, y - size * (0.34 + 0.25 * beat), x + size, y - size * 0.42 * beat);
		ctx.stroke();
	}
	ctx.globalAlpha = 1;
}

/** The wave pulls the water up its face. */
function faceLines(ctx: CanvasRenderingContext2D, life: Life, t: number) {
	const { footX, waterY, waveSize, face } = life;
	if (waveSize < 26) return;
	ctx.strokeStyle = '#d4f3ea';
	ctx.lineWidth = Math.min(1.8, 0.8 + waveSize / 160);
	for (const [k, inside] of [0.07, 0.17, 0.3, 0.45].entries()) {
		const dash = waveSize * (0.16 + 0.1 * (k % 2));
		ctx.setLineDash([dash, dash * 1.7]);
		ctx.lineDashOffset = -(t * waveSize * 0.22 + k * 31);
		ctx.globalAlpha = 0.42 - k * 0.07;
		ctx.beginPath();
		for (const [x, y] of face) {
			if (-y < 0.05 || -y > 0.86 - inside * 0.9) continue;
			ctx.lineTo(footX + (x + inside) * waveSize, waterY + y * waveSize * 0.97);
		}
		ctx.stroke();
	}
	ctx.setLineDash([]);
	ctx.globalAlpha = 1;
}

/** The wind takes drops from the crest. Wind from the land lifts them over the back of the wave. */
function spray(ctx: CanvasRenderingContext2D, life: Life, t: number) {
	const { crestX, crestY, waveSize, acrossKmh, seed } = life;
	const count = Math.round(Math.min(70, 6 + waveSize * 0.12 + Math.abs(acrossKmh) * 1.3));
	const paths = [new Path2D(), new Path2D(), new Path2D()];
	const small = Math.min(1, waveSize / 150);
	for (let i = 0; i < count; i++) {
		const lifeS = 0.8 + 0.9 * chance(i, seed + 81);
		const time = t / lifeS + chance(i, seed + 82);
		const turn = Math.floor(time);
		const age = time - turn;
		const s = age * lifeS;
		const [a, b, c] = [chance(i, turn * 7), chance(i, turn * 7 + 1), chance(i, turn * 7 + 2)];
		const push = acrossKmh * (1.2 + 2.4 * a) * (0.45 + 0.55 * small);
		const x = crestX + (b * 0.36 - 0.08) * waveSize + push * s - 0.12 * waveSize * s;
		const y =
			crestY +
			(b * b * 0.16 - 0.01) * waveSize -
			waveSize * (0.08 + 0.32 * c) * s +
			waveSize * 0.3 * s * s;
		const r = (0.5 + 1.3 * a * a) * (0.5 + 0.7 * small) * (1 - age * 0.4);
		const path = paths[Math.min(2, Math.floor((1 - age) * 3))];
		path.moveTo(x + r, y);
		path.arc(x, y, r, 0, 6.284);
	}
	ctx.fillStyle = '#fdfcf8';
	paths.forEach((path, i) => {
		ctx.globalAlpha = 0.25 + i * 0.3;
		ctx.fill(path);
	});
	ctx.globalAlpha = 1;
}

/** The land in the water. The small waves break it into pieces. */
function reflection(ctx: CanvasRenderingContext2D, { land, landHeight, horizonY, waterY, width }: Life) {
	if (!land) return;
	const deep = Math.min(waterY - horizonY, landHeight * 0.5);
	ctx.save();
	ctx.globalAlpha = 0.2;
	ctx.translate(0, horizonY + 1);
	ctx.scale(1, -1);
	ctx.drawImage(land, 0, -deep, width, deep);
	ctx.restore();
}

/** The clouds, behind the land. The same beach always has the same clouds. */
export function drawSky(ctx: CanvasRenderingContext2D, life: Life, t: number) {
	const { width, horizonY, clouds, cloudPercent, acrossKmh, seed } = life;
	const count = Math.round(cloudPercent / 14);
	const span = width * 1.5;
	for (let i = 0; i < count; i++) {
		// The clouds near the horizon are small and flat.
		const high = 1 - ((i + 0.5 + chance(i, seed + 71) * 0.6) / (count + 0.6)) ** 0.8;
		const wide = Math.min(520, width * 0.75) * (0.3 + 0.6 * high) * (0.75 + 0.5 * chance(i, seed + 72));
		const tall = wide * (0.4 - 0.16 * (1 - high));
		const pace = acrossKmh * 0.09 * (0.35 + high);
		const from = chance(i, seed + 73) * span + (i % 2) * span * 0.45;
		const x = ((((from + pace * t) % span) + span) % span) - width * 0.25;
		const y = horizonY * (0.98 - 0.86 * high);
		ctx.globalAlpha = 0.5 + 0.42 * high;
		ctx.drawImage(clouds[Math.floor(chance(i, seed + 74) * clouds.length)], x - wide / 2, y - tall * 0.75, wide, tall);
	}
	ctx.globalAlpha = 1;
}

/** Behind the wave and the surfer. */
export function drawBehind(ctx: CanvasRenderingContext2D, life: Life, t: number) {
	ctx.lineCap = 'round';
	reflection(ctx, life);
	ripples(ctx, life, t, life.horizonY, life.waterY, 0.05);
	whiteTops(ctx, life, t, life.horizonY, life.waterY);
	wind(ctx, life, t, false);
	if (life.width > 420) gulls(ctx, life, t);
}

/** In front of the wave and the surfer. */
export function drawFront(ctx: CanvasRenderingContext2D, life: Life, t: number) {
	ctx.lineCap = 'round';
	faceLines(ctx, life, t);
	spray(ctx, life, t);
	ctx.globalAlpha = 1;
	ripples(ctx, life, t, life.waterY + 2, life.height, 0.55);
	wind(ctx, life, t, true);
}

type Draw = (t: number, frame: number) => void;
const playing = new Set<Draw>();
let last = 0;
let frame = 0;
function tick(now: number) {
	if (!playing.size) return;
	requestAnimationFrame(tick);
	// Half of the frames is enough for water, and leaves the computer quiet.
	if (now - last < 30) return;
	last = now;
	frame++;
	for (const draw of playing) draw(now / 1000, frame);
}

/** Calls `draw` again and again, with the time in seconds. One clock moves all the pictures. */
export function play(draw: Draw): () => void {
	playing.add(draw);
	if (playing.size === 1) requestAnimationFrame(tick);
	return () => playing.delete(draw);
}
