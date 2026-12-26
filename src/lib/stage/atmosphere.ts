import {
	AdditiveBlending,
	BufferAttribute,
	BufferGeometry,
	DoubleSide,
	Group,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Line,
	Mesh,
	PlaneGeometry,
	Points,
	ShaderMaterial,
	SphereGeometry,
	Vector3
} from 'three';
import type { Place } from '$lib/entities/weather';
import { moonAt, sunAt, type SkyPosition } from '$lib/weather/sun';
import { DAY_MS, HOUR_MS } from '$lib/weather/timeline';
import { FULLSCREEN_VERTEX, fullscreenGeometry } from './clouds';
import { FIELD, HASH, OKLAB } from './glsl';
import type { Uniforms } from './relief';

/** Put a direction on the arc of the sun. The arc is low, to fit the view. */
export function onOrbit(from: Vector3, out: Vector3): Vector3 {
	return out.set(from.x * 1.27, from.y * 1.02, from.z * 1.27);
}

/** North is -Z, east is +X. */
export function direction({ altitude, azimuth }: SkyPosition, out = new Vector3()): Vector3 {
	const alt = (altitude * Math.PI) / 180;
	const az = (azimuth * Math.PI) / 180;
	return out.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt));
}

export function createBackdrop(uniforms: Uniforms): Mesh {
	const mesh = new Mesh(
		fullscreenGeometry(),
		new ShaderMaterial({
			uniforms,
			vertexShader: FULLSCREEN_VERTEX,
			fragmentShader: /* glsl */ `
				${HASH}
				${OKLAB}
				varying vec2 vUv;
				uniform mat4 uInverseViewProjection;
				uniform vec3 uCamera;
				uniform vec3 uLabTop;
				uniform vec3 uLabMid;
				uniform vec3 uLabLow;
				uniform vec3 uSunScreen;
				uniform vec3 uLight;
				uniform float uAspect;
				uniform float uStars;
				uniform float uStarScale;
				uniform float uTime;
				void main() {
					float y = 1. - vUv.y;
					vec3 lab = y < .5 ? mix(uLabTop, uLabMid, y * 2.) : mix(uLabMid, uLabLow, y * 2. - 1.);
					vec3 colour = oklabToLinear(lab);
					vec2 toSun = (vUv - uSunScreen.xy) * vec2(uAspect, 1.);
					colour += uLight * .055 * uSunScreen.z * exp(-dot(toSun, toSun) * 7.);
					if (uStars > .01) {
						vec4 far = uInverseViewProjection * vec4(vUv * 2. - 1., 1., 1.);
						vec3 d = normalize(far.xyz / far.w - uCamera);
						// Stars in cells of a 3D grid do not stretch near the zenith.
						vec3 grid = d * 34.;
						vec3 cell = floor(grid);
						vec3 seed = hash32(cell.xy + cell.z * 71.7);
						vec3 at = normalize(cell + .5 + (seed - .5) * .5);
						float apart = distance(d, at) * uStarScale;
						float bright = hash12(cell.zy + cell.x * 37.3);
						float star = smoothstep(mix(.7, 1.5, bright), 0., apart) * step(.8, bright);
						float twinkle = .75 + .25 * sin(uTime * (1. + seed.x * 2.) + seed.y * 40.);
						colour += vec3(.85, .9, 1.) * star * twinkle * uStars * mix(.25, 1., seed.z * seed.z);
					}
					gl_FragColor = vec4(colour, 1.);
				}
			`,
			depthTest: false,
			depthWrite: false
		})
	);
	mesh.frustumCulled = false;
	mesh.renderOrder = -10;
	return mesh;
}

export interface Luminaries {
	group: Group;
	/** Draw the path of the sun for one local day. */
	setDay(place: Place, startMs: number): void;
	/** Draw the path of the moon around a moment. */
	setMoon(place: Place, ms: number): void;
	update(sun: Vector3, moon: Vector3, camera: Vector3, cloudCover: number, darkInk: boolean): void;
}

const PATH_SAMPLES = 144;
/** The moon needs this time to come back to the same part of the sky. */
const LUNAR_DAY_MS = 24.84 * HOUR_MS;

/** A path through the sky. It fades out below the horizon. */
function createPath(uInk: { value: Vector3 }, dashes: number) {
	const geometry = new BufferGeometry();
	const position = new BufferAttribute(new Float32Array((PATH_SAMPLES + 1) * 3), 3);
	const along = Float32Array.from({ length: PATH_SAMPLES + 1 }, (_, i) => i / PATH_SAMPLES);
	geometry.setAttribute('position', position);
	geometry.setAttribute('aAlong', new BufferAttribute(along, 1));
	const uOpacity = { value: 0 };
	const line = new Line(
		geometry,
		new ShaderMaterial({
			uniforms: { uInk, uOpacity, uDashes: { value: dashes } },
			transparent: true,
			depthWrite: false,
			vertexShader: /* glsl */ `
				attribute float aAlong;
				varying float vUp;
				varying float vAlong;
				void main() {
					vUp = smoothstep(-.14, .02, position.y);
					vAlong = aAlong;
					gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
				}`,
			fragmentShader: /* glsl */ `
				varying float vUp;
				varying float vAlong;
				uniform vec3 uInk;
				uniform float uOpacity;
				uniform float uDashes;
				void main() {
					if (fract(vAlong * uDashes) > .55) discard;
					gl_FragColor = vec4(uInk, uOpacity * vUp);
				}`
		})
	);
	line.frustumCulled = false;
	const point = new Vector3();
	return {
		line,
		uOpacity,
		trace(at: (share: number) => SkyPosition) {
			for (let i = 0; i <= PATH_SAMPLES; i++) {
				onOrbit(direction(at(i / PATH_SAMPLES), point), point);
				position.setXYZ(i, point.x, point.y, point.z);
			}
			position.needsUpdate = true;
		}
	};
}

export function createLuminaries(uniforms: Uniforms): Luminaries {
	const group = new Group();

	const uInk = { value: new Vector3() };
	const sunPath = createPath(uInk, 0);
	const moonPath = createPath(uInk, 90);
	const hours = new BufferGeometry();
	hours.setAttribute('position', new BufferAttribute(new Float32Array(24 * 3), 3));
	const hourInk = new ShaderMaterial({
		uniforms: { uInk, uRatio: uniforms.uRatio },
		transparent: true,
		depthWrite: false,
		vertexShader: /* glsl */ `
			uniform float uRatio;
			void main() {
				gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
				gl_PointSize = position.y < -.02 ? 0. : 4.5 * uRatio;
			}`,
		fragmentShader: /* glsl */ `
			uniform vec3 uInk;
			void main() {
				float edge = smoothstep(.5, .3, length(gl_PointCoord - .5));
				gl_FragColor = vec4(uInk, edge * .7);
			}`
	});
	const dots = new Points(hours, hourInk);
	dots.frustumCulled = false;

	const sunMaterial = new ShaderMaterial({
		uniforms: { uLight: uniforms.uLight, uVeil: { value: 1 }, uUp: { value: 1 } },
		transparent: true,
		depthWrite: false,
		blending: AdditiveBlending,
		vertexShader: /* glsl */ `
			varying vec2 vUv;
			void main() {
				vUv = uv * 2. - 1.;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
			}`,
		fragmentShader: /* glsl */ `
			varying vec2 vUv;
			uniform vec3 uLight;
			uniform float uVeil;
			uniform float uUp;
			void main() {
				float r = length(vUv);
				vec3 tint = uLight / max(max(uLight.r, uLight.g), max(uLight.b, .001));
				float core = smoothstep(.105, .09, r);
				float halo = exp(-r * 5.2) * (1. - smoothstep(.7, 1., r));
				vec3 colour = mix(tint, vec3(1.), .55) * core * 1.7 * mix(.06, 1., uVeil) + tint * halo * .85 * uVeil;
				gl_FragColor = vec4(colour * uUp, 1.);
			}`
	});
	const sunMesh = new Mesh(new PlaneGeometry(0.92, 0.92), sunMaterial);

	const moonMaterial = new ShaderMaterial({
		uniforms: { uSun: { value: new Vector3() }, uDark: { value: 0 } },
		transparent: true,
		vertexShader: /* glsl */ `
			varying vec3 vNormal2;
			void main() {
				vNormal2 = normalize(mat3(modelMatrix) * normal);
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
			}`,
		fragmentShader: /* glsl */ `
			${HASH}
			varying vec3 vNormal2;
			uniform vec3 uSun;
			uniform float uDark;
			void main() {
				float lit = smoothstep(-.05, .3, dot(vNormal2, uSun));
				float seas = noise2(vNormal2.xy * 4. + 7.) * .3 + noise2(vNormal2.yz * 9.) * .12;
				vec3 colour = vec3(.98, .95, .87) * (1. - seas) * (lit * 1.1 + .035);
				// By day, only the lit part of the moon shows.
				gl_FragColor = vec4(colour, mix(lit, max(lit, .55), uDark));
			}`
	});
	const moonMesh = new Mesh(new SphereGeometry(0.04, 32, 24), moonMaterial);
	group.add(sunPath.line, moonPath.line, dots, sunMesh, moonMesh);

	const point = new Vector3();
	return {
		group,
		setMoon(place, ms) {
			// The gap between the two ends is far from the moon.
			moonPath.trace((share) => moonAt(place, ms + (share - 0.5) * LUNAR_DAY_MS));
		},
		setDay(place, startMs) {
			sunPath.trace((share) => sunAt(place, startMs + share * DAY_MS));
			const dot3 = hours.getAttribute('position');
			for (let hour = 0; hour < 24; hour++) {
				onOrbit(direction(sunAt(place, startMs + (hour / 24) * DAY_MS), point), point);
				dot3.setXYZ(hour, point.x, point.y, point.z);
			}
			dot3.needsUpdate = true;
		},
		update(sun, moon, camera, cloudCover, darkInk) {
			onOrbit(sun, sunMesh.position);
			sunMesh.lookAt(camera);
			sunMaterial.uniforms.uVeil.value = 1 - cloudCover * 0.8;
			const up = Math.min(1, Math.max(0, (sun.y + 0.035) / 0.05));
			sunMaterial.uniforms.uUp.value = up;
			sunMesh.visible = up > 0;
			onOrbit(moon, moonMesh.position);
			// The camera does not stand on the ground, so light the ball from
			// the side that gives the real phase.
			const view = point.subVectors(camera, moonMesh.position).normalize();
			const elongation = sun.dot(moon);
			const side = new Vector3().copy(sun).addScaledVector(view, -sun.dot(view)).normalize();
			(moonMaterial.uniforms.uSun.value as Vector3)
				.copy(view)
				.multiplyScalar(-elongation)
				.addScaledVector(side, Math.sqrt(Math.max(0, 1 - elongation * elongation)));
			moonMaterial.uniforms.uDark.value = Math.min(1, Math.max(0, (0.12 - sun.y) / 0.2));
			moonMesh.visible = moon.y > -0.03;
			const ink = darkInk ? 0.03 : 0.95;
			uInk.value.set(ink, ink, ink);
			sunPath.uOpacity.value = darkInk ? 0.4 : 0.34;
			moonPath.uOpacity.value = darkInk ? 0.55 : 0.6;
		}
	};
}

/** Falling rain or snow: one instanced quad for each drop. */
export function createPrecipitation(
	uniforms: Uniforms,
	max: number,
	snow: boolean
): { mesh: Mesh; setAmount(amount: number): void } {
	const geometry = new InstancedBufferGeometry();
	geometry.setAttribute(
		'position',
		new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)
	);
	geometry.setIndex([0, 1, 2, 0, 2, 3]);
	const seeds = Float32Array.from({ length: max * 4 }, () => Math.random());
	geometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 4));
	const material = new ShaderMaterial({
		uniforms,
		defines: snow ? { SNOW: 1 } : {},
		transparent: true,
		depthWrite: false,
		side: DoubleSide,
		vertexShader: /* glsl */ `
			${FIELD}
			attribute vec4 aSeed;
			uniform float uTime;
			uniform float uCloudBase;
			uniform vec2 uWind;
			uniform float uWindSpeed;
			varying vec2 vQuad;
			varying float vFade;
			void main() {
				vQuad = vec2(position.x, position.y);
				float ceiling = uCloudBase + .06;
				float angle = aSeed.y * 6.2831853;
				vec2 column = vec2(cos(angle), sin(angle)) * sqrt(aSeed.x);
				#ifdef SNOW
					float t = fract(aSeed.z + uTime * mix(.09, .15, aSeed.w));
					vec3 fall = normalize(vec3(uWind.x, 0., uWind.y) * uWindSpeed * 1.8 + vec3(0., -1., 0.));
				#else
					float t = fract(aSeed.z + uTime * mix(1.5, 2.1, aSeed.w));
					vec3 fall = normalize(vec3(uWind.x, 0., uWind.y) * uWindSpeed * .75 + vec3(0., -1., 0.));
				#endif
				float y = ceiling * (1. - t);
				vec2 p = column + fall.xz / -fall.y * (ceiling * .5 - y);
				#ifdef SNOW
					p += vec2(sin(uTime * .9 + aSeed.w * 40.), cos(uTime * .7 + aSeed.x * 40.)) * .012;
				#endif
				float ground = fieldAt(p).r;
				float inside = step(length(p), .975) * step(ground, y);
				vFade = inside * smoothstep(0., .12, t);
				vec3 world = vec3(p.x, y, p.y);
				#ifdef SNOW
					vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
					vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
					float size = mix(.0032, .0062, aSeed.w);
					world += right * position.x * size + up * (position.y * 2. - 1.) * size;
				#else
					vec3 side = normalize(cross(fall, normalize(cameraPosition - world)));
					world += side * position.x * .00095 - fall * position.y * mix(.04, .075, aSeed.w);
				#endif
				gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.) * inside;
			}`,
		fragmentShader: /* glsl */ `
			varying vec2 vQuad;
			varying float vFade;
			uniform vec3 uAmbient;
			uniform vec3 uSkyLow;
			uniform float uNight;
			void main() {
				vec3 tint = mix(vec3(.92, .96, 1.), uSkyLow * 1.5 + .22, uNight);
				#ifdef SNOW
					float alpha = smoothstep(1., .35, length(vec2(vQuad.x, vQuad.y * 2. - 1.))) * .95;
				#else
					float alpha = (1. - vQuad.y) * smoothstep(0., .15, vQuad.y) * .62;
				#endif
				gl_FragColor = vec4(tint, alpha * vFade);
			}`
	});
	const mesh = new Mesh(geometry, material);
	mesh.frustumCulled = false;
	mesh.visible = false;
	return {
		mesh,
		setAmount(amount) {
			geometry.instanceCount = Math.floor(max * amount);
			mesh.visible = geometry.instanceCount > 0;
		}
	};
}

/** Thin streaks that follow the ground and show the wind. */
export function createWind(uniforms: Uniforms, count: number): Mesh {
	const SEGMENTS = 28;
	const positions: number[] = [];
	const index: number[] = [];
	for (let i = 0; i <= SEGMENTS; i++) {
		positions.push(i / SEGMENTS, -1, 0, i / SEGMENTS, 1, 0);
		if (i < SEGMENTS) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
	}
	const geometry = new InstancedBufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
	geometry.setIndex(index);
	const seeds = Float32Array.from({ length: count * 4 }, () => Math.random());
	geometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 4));
	geometry.instanceCount = count;
	const mesh = new Mesh(
		geometry,
		new ShaderMaterial({
			uniforms,
			transparent: true,
			depthWrite: false,
			side: DoubleSide,
			vertexShader: /* glsl */ `
				${FIELD}
				attribute vec4 aSeed;
				uniform float uTime;
				uniform vec2 uWind;
				uniform float uWindSpeed;
				varying float vAlpha;
				vec3 along(float u, float lane) {
					vec2 across = vec2(-uWind.y, uWind.x);
					float bend = sin(u * 3.1 + aSeed.w * 30.) * .035 + sin(u * 7.3 + aSeed.x * 20.) * .012;
					vec2 p = uWind * u + across * (lane + bend);
					// The air flows over the hills in a smooth curve.
					float ground = 0.;
					for (int i = -2; i <= 2; i++) ground += fieldAt(p + uWind * float(i) * .05).r * .2;
					return vec3(p.x, ground + .035 + aSeed.y * .15, p.y);
				}
				void main() {
					float lane = (aSeed.x * 2. - 1.) * .94;
					float lengthOf = mix(.16, .46, aSeed.y) * (.55 + uWindSpeed);
					float head = fract(aSeed.z + uTime * mix(.06, .1, aSeed.w) * (.35 + uWindSpeed * 2.6)) * 2.7 - 1.15;
					float u = head - position.x * lengthOf;
					vec3 p = along(u, lane);
					vec3 q = along(u + .012, lane);
					vec3 side = normalize(cross(q - p, cameraPosition - p));
					float r = length(p.xz);
					vAlpha = (1. - position.x) * smoothstep(0., .12, position.x + .02)
						* (1. - smoothstep(.82, .97, r)) * smoothstep(.12, .5, uWindSpeed);
					p += side * position.y * .0011 * (1. - position.x * .6);
					gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
				}`,
			fragmentShader: /* glsl */ `
				varying float vAlpha;
				uniform float uNight;
				void main() {
					gl_FragColor = vec4(vec3(mix(1., .72, uNight)), vAlpha * mix(.7, .42, uNight));
				}`
		})
	);
	mesh.frustumCulled = false;
	return mesh;
}

export interface Bolt {
	mesh: Mesh;
	/** Make a new path from the cloud to the ground, seen from the camera. */
	strike(from: Vector3, to: Vector3, camera: Vector3): void;
	setGlow(glow: number): void;
}

export function createBolt(): Bolt {
	const MAX_SEGMENTS = 64;
	const geometry = new BufferGeometry();
	const positions = new BufferAttribute(new Float32Array(MAX_SEGMENTS * 6 * 3), 3);
	geometry.setAttribute('position', positions);
	const material = new ShaderMaterial({
		uniforms: { uGlow: { value: 0 } },
		transparent: true,
		depthWrite: false,
		blending: AdditiveBlending,
		side: DoubleSide,
		vertexShader: `void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
		fragmentShader: `uniform float uGlow; void main() { gl_FragColor = vec4(vec3(2.4, 2.6, 3.2) * uGlow, 1.); }`
	});
	const mesh = new Mesh(geometry, material);
	mesh.frustumCulled = false;
	mesh.visible = false;

	return {
		mesh,
		strike(from, to, camera) {
			const side = new Vector3().subVectors(to, from).cross(new Vector3().subVectors(camera, from)).normalize();
			let used = 0;
			const branch = (start: Vector3, end: Vector3, steps: number, width: number, forks: boolean) => {
				let previous = start.clone();
				for (let i = 1; i <= steps && used < MAX_SEGMENTS; i++) {
					const t = i / steps;
					const next = new Vector3().lerpVectors(start, end, t);
					if (i < steps) next.addScaledVector(side, (Math.random() - 0.5) * 0.07);
					const a = side.clone().multiplyScalar(width * (1 - t * 0.6));
					const corners = [
						previous.clone().add(a),
						previous.clone().sub(a),
						next.clone().add(a),
						next.clone().add(a),
						previous.clone().sub(a),
						next.clone().sub(a)
					];
					corners.forEach((corner, k) => positions.setXYZ(used * 6 + k, corner.x, corner.y, corner.z));
					used++;
					if (forks && i > 2 && i < steps - 1 && Math.random() < 0.4) {
						const tip = next
							.clone()
							.addScaledVector(side, (Math.random() - 0.5) * 0.3)
							.add(new Vector3(0, -0.1, 0));
						branch(next, tip, 5, width * 0.45, false);
					}
					previous = next;
				}
			};
			branch(from, to, 14, 0.0032, true);
			geometry.setDrawRange(0, used * 6);
			positions.needsUpdate = true;
		},
		setGlow(glow) {
			material.uniforms.uGlow.value = glow;
			mesh.visible = glow > 0.01;
		}
	};
}
