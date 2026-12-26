import {
	BufferAttribute,
	BufferGeometry,
	CanvasTexture,
	CylinderGeometry,
	DoubleSide,
	Group,
	Mesh,
	MeshBasicMaterial,
	PlaneGeometry,
	ShaderMaterial,
	SphereGeometry,
	Vector3,
	type IUniform
} from 'three';
import { CLOUD_DENSITY, FIELD, HASH } from './glsl';

export type Uniforms = Record<string, IUniform>;

/** The thickness of the model below its lowest ground. */
const BASE = 0.13;

/** A square grid, folded into the unit disc with even cells. */
function discGeometry(cells: number): BufferGeometry {
	const side = cells + 1;
	const positions = new Float32Array(side * side * 3);
	for (let j = 0; j < side; j++) {
		for (let i = 0; i < side; i++) {
			const a = (i / cells) * 2 - 1;
			const b = (j / cells) * 2 - 1;
			let radius = 0;
			let angle = 0;
			if (Math.abs(a) > Math.abs(b)) {
				radius = a;
				angle = (Math.PI / 4) * (b / a);
			} else if (b !== 0) {
				radius = b;
				angle = Math.PI / 2 - (Math.PI / 4) * (a / b);
			}
			const k = (j * side + i) * 3;
			positions[k] = radius * Math.cos(angle);
			positions[k + 2] = radius * Math.sin(angle);
		}
	}
	const index = new Uint32Array(cells * cells * 6);
	let k = 0;
	for (let j = 0; j < cells; j++) {
		for (let i = 0; i < cells; i++) {
			const p = j * side + i;
			index.set([p, p + side, p + 1, p + 1, p + side, p + side + 1], k);
			k += 6;
		}
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(positions, 3));
	geometry.setIndex(new BufferAttribute(index, 1));
	return geometry;
}

const SURFACE_VERTEX = /* glsl */ `
${FIELD}
varying vec3 vWorld;
void main() {
	vec3 p = position;
	p.y = fieldAt(p.xz).r;
	vWorld = p;
	gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}
`;

const SURFACE_FRAGMENT = /* glsl */ `
${HASH}
${FIELD}
${CLOUD_DENSITY}
varying vec3 vWorld;
uniform vec3 uLightDir;
uniform vec3 uLight;
uniform vec3 uAmbient;
uniform vec3 uSkyLow;
uniform vec3 uSkyTop;
uniform float uNight;
uniform float uWet;
uniform float uSnowCover;
uniform float uFreezeKm;
uniform float uHighestY;
uniform float uMinKm;
uniform float uRangeKm;
uniform float uContourKm;
uniform float uContour;
uniform float uLush;
uniform vec3 uCity;
uniform vec2 uWind;
uniform float uWindSpeed;
uniform float uCloudFade;

float heightAt(vec2 xz) { return fieldAt(xz).r; }

float sunShadow(vec3 p) {
	if (uLightDir.y < .015) return 0.;
	float lit = 1.;
	float t = .012;
	for (int i = 0; i < SHADOW_STEPS; i++) {
		vec3 q = p + uLightDir * t;
		if (q.y > uHighestY || dot(q.xz, q.xz) > 1.) break;
		lit = min(lit, .5 + 22. * (q.y - heightAt(q.xz)) / t * .5);
		if (lit < .02) return 0.;
		t += .008 + t * .16;
	}
	return smoothstep(0., 1., lit);
}

float cloudShade(vec3 p) {
	vec3 l = vec3(uLightDir.xz, max(uLightDir.y, .22)).xzy;
	float y = mix(uCloudBase, uCloudTop, .3);
	vec3 q = vec3(p.xz + l.xz / l.y * (y - p.y), y).xzy;
	return 1. - .72 * smoothstep(0., .55, cloudDensity(q, false));
}

float waves(vec2 p, float t) {
	float w = noise2(p * 34. - uWind * t * .9) * .6;
	w += noise2(p * 79. + vec2(uWind.y, -uWind.x) * t * .6 - uWind * t * 1.4) * .4;
	return w;
}

void main() {
	vec2 xz = vWorld.xz;
	vec4 f = fieldAt(xz);
	const float e = 2. / 320.;
	vec4 east = fieldAt(xz + vec2(e, 0.)), west = fieldAt(xz - vec2(e, 0.));
	vec4 south = fieldAt(xz + vec2(0., e)), north = fieldAt(xz - vec2(0., e));
	vec3 n = normalize(vec3(west.r - east.r, 2. * e, north.r - south.r));
	float slope = 1. - n.y;
	vec3 view = normalize(cameraPosition - vWorld);
	float shade = cloudShade(vWorld);
	float lit = sunShadow(vWorld + n * .002) * shade;

	// ---- land: the tints of a painted relief model ----
	float grain = noise2(xz * 46.) * .6 + noise2(xz * 150.) * .4;
	float level = clamp((f.g - uMinKm) / max(uRangeKm, .25) + (grain - .5) * .09, 0., 1.);
	vec3 low = mix(vec3(.50, .36, .19), vec3(.125, .205, .085), uLush);
	vec3 middle = mix(vec3(.56, .37, .20), vec3(.27, .28, .13), uLush);
	vec3 high = mix(vec3(.50, .30, .18), vec3(.44, .33, .20), uLush);
	vec3 rock = vec3(.33, .29, .26);
	vec3 land = mix(low, middle, smoothstep(.03, .34, level));
	land = mix(land, high, smoothstep(.34, .95, level));
	land = mix(land, rock, smoothstep(.1, .36, slope) * .75);
	land *= .86 + grain * .28;
	float shore = max(max(east.b, west.b), max(south.b, north.b));
	float sand = smoothstep(0., .6, shore) * .75 + (1. - smoothstep(0., .01, abs(f.g))) * .25;
	land = mix(land, vec3(.50, .42, .28), min(sand, .8) * (1. - smoothstep(.08, .25, slope)));
	land *= 1. - uWet * .3;

	float line = f.g / uContourKm;
	float width = fwidth(line);
	float contour = 1. - smoothstep(width * .6, width * 1.6, abs(fract(line - .5) - .5));
	float index = 1. - smoothstep(width * .3, width * .5, abs(fract(line / 5. - .5) - .5));
	contour *= (1. - smoothstep(.25, .6, width)) * (.6 + .4 * index);
	land *= 1. - contour * uContour * smoothstep(.3, .8, line);

	float snow = smoothstep(uFreezeKm, uFreezeKm + .35, f.g + (grain - .5) * .25);
	snow = max(snow, uSnowCover * smoothstep(.2, .5, uSnowCover + grain * .4));
	snow *= 1. - smoothstep(.3, .62, slope) * .85;
	land = mix(land, vec3(.86, .89, .95), snow);

	float hollow = mix(.5, 1.12, smoothstep(.05, .75, f.a));
	float diffuse = max(dot(n, uLightDir), 0.);
	vec3 colour = land * (uLight * diffuse * lit + uAmbient * (.55 + .45 * n.y) * hollow);
	colour += land * uSkyLow * .1 * pow(1. - max(dot(n, view), 0.), 3.);

	// ---- the lights of the town at night ----
	float reach = length(xz) / uCity.x;
	float town = uCity.y * exp(-reach * reach * 1.4) * smoothstep(.22, .62, noise2(xz * 11. + 3.) * .7 + .3 * uCity.y);
	town *= (1. - smoothstep(.04, .2, slope)) * uNight;
	vec2 cell = xz * 175.;
	vec3 seed = hash32(floor(cell));
	float spot = length(fract(cell) - .5 - (seed.yz - .5) * .74);
	float on = step(seed.x, town * .8) * smoothstep(.3, .02, spot);
	colour += mix(vec3(1., .56, .2), vec3(1., .82, .55), seed.z) * (on * 1.7 + town * .1) * (1. - snow * .3);

	// ---- water ----
	float water = smoothstep(.3, .7, f.b);
	if (water > 0.) {
		float t = uTime * (.25 + uWindSpeed * .5);
		float amplitude = .1 + uWindSpeed * .5 + uWet * .12;
		float c = waves(xz, t);
		vec2 tilt = vec2(waves(xz + vec2(.004, 0.), t) - c, waves(xz + vec2(0., .004), t) - c);
		vec3 wn = normalize(vec3(-tilt.x * amplitude, .42, -tilt.y * amplitude));
		float deep = 1. - exp(-f.b * .11);
		vec3 body = mix(vec3(.10, .34, .33), vec3(.018, .085, .15), deep);
		vec3 seen = body * (uAmbient * .95 + uLight * .42 * lit);
		float fresnel = .03 + .7 * pow(1. - max(dot(wn, view), 0.), 5.);
		seen = mix(seen, mix(uSkyLow, uSkyTop, .35), fresnel);
		float glint = pow(max(dot(wn, normalize(uLightDir + view)), 0.), 260.);
		// From above, a high sun would turn all of the sea white.
		glint *= smoothstep(.14, 1., uCloudFade);
		seen += uLight * glint * 1.6 * shade * step(.0, uLightDir.y);
		float surf = smoothstep(2.6, .7, f.b) * smoothstep(.42, .75, noise2(xz * 60. + t * .4) + .25 * sin(f.b * 3.2 - uTime * .9));
		float caps = smoothstep(.72, .86, c) * smoothstep(.35, .9, uWindSpeed);
		seen += (uAmbient + uLight * .4 * lit) * (surf * .42 + caps * .2);
		colour = mix(colour, seen, water);
	}
	gl_FragColor = vec4(colour, 1.);
}
`;

const WALL_VERTEX = /* glsl */ `
${FIELD}
varying vec3 vWorld;
varying float vRim;
varying float vShore;
void main() {
	vec4 f = fieldAt(position.xz);
	vRim = f.r;
	vShore = f.b;
	vec3 p = vec3(position.x, mix(-${BASE.toFixed(3)}, f.r, position.y), position.z);
	vWorld = p;
	gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}
`;

// The cut edge of the model: water, then soil, then beds of rock.
const WALL_FRAGMENT = /* glsl */ `
${HASH}
varying vec3 vWorld;
varying float vRim;
varying float vShore;
uniform vec3 uLightDir;
uniform vec3 uLight;
uniform vec3 uAmbient;
void main() {
	float angle = atan(vWorld.z, vWorld.x);
	float water = smoothstep(.3, .7, vShore);
	float bed = vRim - water * (.012 + .05 * (1. - exp(-vShore * .09)));
	float wobble = (noise2(vec2(angle * 5., 1.)) - .5) * .035 + (noise2(vec2(angle * 17., 7.)) - .5) * .01;
	float y = vWorld.y + wobble;
	float beds = y * 46.;
	float tone = hash12(vec2(floor(beds), 3.));
	vec3 rock = mix(vec3(.30, .20, .13), vec3(.46, .33, .21), tone);
	rock = mix(rock, vec3(.25, .22, .21), step(.72, hash12(vec2(floor(beds), 9.))));
	rock *= .92 + .16 * noise2(vec2(angle * 90., y * 240.));
	rock *= 1. - .3 * smoothstep(.1, .0, fract(beds));
	float soil = smoothstep(.012, .006, bed - vWorld.y);
	rock = mix(rock, vec3(.15, .10, .065), soil * .8);
	vec3 normal = normalize(vec3(vWorld.x, 0., vWorld.z));
	float diffuse = max(dot(normal, uLightDir), 0.);
	vec3 colour = rock * (uLight * diffuse * .85 + uAmbient * .72);
	if (vWorld.y > bed && water > .5) {
		float down = (vRim - vWorld.y) / .06;
		vec3 body = mix(vec3(.10, .36, .38), vec3(.02, .10, .18), clamp(down, 0., 1.));
		colour = body * (uAmbient * 1.1 + uLight * (.25 + diffuse * .5));
		colour += uAmbient * .35 * smoothstep(.05, .0, down);
	}
	colour *= mix(.62, 1., smoothstep(-${BASE.toFixed(3)}, -.02, vWorld.y));
	gl_FragColor = vec4(colour, 1.);
}
`;

function wallGeometry(segments: number): BufferGeometry {
	const positions = new Float32Array((segments + 1) * 2 * 3);
	const index: number[] = [];
	for (let i = 0; i <= segments; i++) {
		const angle = (i / segments) * Math.PI * 2;
		positions.set([Math.cos(angle), 0, Math.sin(angle), Math.cos(angle), 1, Math.sin(angle)], i * 6);
		if (i < segments) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(positions, 3));
	geometry.setIndex(index);
	return geometry;
}

/** The ticks of the compass around the model. */
function bezelTexture(): CanvasTexture {
	const { pen, texture, size } = canvasTexture(2048);
	const unit = size / 2 / BEZEL_REACH;
	pen.translate(size / 2, size / 2);
	for (let degree = 0; degree < 360; degree += 2.5) {
		const major = degree % 30 === 0;
		const reach = major ? 1.095 : degree % 10 === 0 ? 1.075 : 1.06;
		pen.save();
		pen.rotate((degree * Math.PI) / 180);
		pen.globalAlpha = major ? 1 : degree % 10 === 0 ? 0.8 : 0.45;
		pen.lineWidth = major ? 5 : 3;
		pen.beginPath();
		pen.moveTo(0, -1.035 * unit);
		pen.lineTo(0, -reach * unit);
		pen.stroke();
		pen.restore();
	}
	return texture;
}

/** One compass letter, drawn with the font of the page. */
function letterTexture(letter: string): CanvasTexture {
	const { pen, texture, size } = canvasTexture(128);
	pen.font = `700 ${size * 0.8}px "National Park Variable", sans-serif`;
	pen.fillText(letter, size / 2, size * 0.54);
	return texture;
}

function canvasTexture(size: number) {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = size;
	const pen = canvas.getContext('2d');
	if (!pen) throw new Error('The browser has no 2D canvas.');
	pen.fillStyle = pen.strokeStyle = '#fff';
	pen.textAlign = 'center';
	pen.textBaseline = 'middle';
	const texture = new CanvasTexture(canvas);
	texture.anisotropy = 8;
	return { pen, texture, size };
}

const BEZEL_REACH = 1.12;

export interface ReliefModel {
	/** The four compass letters. They turn with the camera. */
	letters: Mesh<BufferGeometry, MeshBasicMaterial>[];
	group: Group;
	/** Points at the origin of the wind, on the compass. */
	windMarker: Group;
	pin: Group;
	bezelInk: MeshBasicMaterial;
}

export function createRelief(
	uniforms: Uniforms,
	accent: Vector3,
	detail: { cells: number; shadowSteps: number; letter: number }
): ReliefModel {
	const group = new Group();

	const surface = new Mesh(
		discGeometry(detail.cells),
		new ShaderMaterial({
			uniforms,
			defines: { SHADOW_STEPS: detail.shadowSteps },
			vertexShader: SURFACE_VERTEX,
			fragmentShader: SURFACE_FRAGMENT,
			side: DoubleSide
		})
	);
	const wall = new Mesh(
		wallGeometry(1024),
		new ShaderMaterial({
			uniforms,
			vertexShader: WALL_VERTEX,
			fragmentShader: WALL_FRAGMENT,
			side: DoubleSide
		})
	);
	surface.frustumCulled = wall.frustumCulled = false;

	const bezelInk = new MeshBasicMaterial({
		map: bezelTexture(),
		transparent: true,
		depthWrite: false,
		side: DoubleSide
	});
	const bezel = new Mesh(new PlaneGeometry(BEZEL_REACH * 2, BEZEL_REACH * 2), bezelInk);
	bezel.rotation.x = -Math.PI / 2;
	bezel.position.y = -BASE;

	const letterShape = new PlaneGeometry(detail.letter, detail.letter).rotateX(-Math.PI / 2);
	const letters = [...'NESW'].map((letter, i) => {
		const material = bezelInk.clone();
		material.map = letterTexture(letter);
		material.color = bezelInk.color;
		const mesh = new Mesh<BufferGeometry, MeshBasicMaterial>(letterShape, material);
		const angle = (i * Math.PI) / 2;
		mesh.position.set(Math.sin(angle) * 1.16, -BASE, -Math.cos(angle) * 1.16);
		return mesh;
	});

	const accentMaterial = new MeshBasicMaterial();
	accentMaterial.color.setRGB(accent.x, accent.y, accent.z);
	accentMaterial.side = DoubleSide;

	const windMarker = new Group();
	const arrow = new BufferGeometry();
	arrow.setAttribute(
		'position',
		new BufferAttribute(new Float32Array([0, 0, -1.03, 0.045, 0, -1.115, -0.045, 0, -1.115]), 3)
	);
	windMarker.add(new Mesh(arrow, accentMaterial));
	windMarker.position.y = -BASE + 0.002;

	const pin = new Group();
	const stem = new Mesh(new CylinderGeometry(0.0022, 0.0022, 0.11, 6), accentMaterial);
	stem.position.y = 0.055;
	const head = new Mesh(new SphereGeometry(0.0125, 16, 12), accentMaterial);
	head.position.y = 0.115;
	pin.add(stem, head);

	group.add(surface, wall, bezel, ...letters, windMarker, pin);
	return { group, letters, windMarker, pin, bezelInk };
}
