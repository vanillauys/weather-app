import {
	BufferAttribute,
	BufferGeometry,
	LinearFilter,
	Mesh,
	OrthographicCamera,
	RepeatWrapping,
	RGBAFormat,
	Scene,
	ShaderMaterial,
	UnsignedByteType,
	WebGL3DRenderTarget,
	type WebGLRenderer,
	type WebGLRenderTarget
} from 'three';
import { CLOUD_DENSITY, FIELD } from './glsl';
import type { Uniforms } from './relief';

const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

export const FULLSCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
	vUv = position.xy * .5 + .5;
	gl_Position = vec4(position.xy, 1., 1.);
}
`;

/** One triangle that covers the screen. */
export function fullscreenGeometry(): BufferGeometry {
	const geometry = new BufferGeometry();
	geometry.setAttribute(
		'position',
		new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
	);
	return geometry;
}

export class FullscreenPass {
	readonly material: ShaderMaterial;
	private readonly scene = new Scene();
	private readonly mesh: Mesh;

	constructor(uniforms: Uniforms, fragmentShader: string, defines: Record<string, number> = {}) {
		this.material = new ShaderMaterial({
			uniforms,
			defines,
			vertexShader: FULLSCREEN_VERTEX,
			fragmentShader,
			depthTest: false,
			depthWrite: false
		});
		this.mesh = new Mesh(fullscreenGeometry(), this.material);
		this.mesh.frustumCulled = false;
		this.scene.add(this.mesh);
	}

	render(renderer: WebGLRenderer, target: WebGLRenderTarget | WebGL3DRenderTarget | null, layer = 0) {
		renderer.setRenderTarget(target, layer);
		renderer.render(this.scene, camera);
	}

	dispose() {
		this.mesh.geometry.dispose();
		this.material.dispose();
	}
}

// R: billows (gradient noise shaped with cells). G: soft cell noise.
// Both repeat, so the wind can move them without an end.
const NOISE_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform float uSlice;
vec3 hash33(vec3 p) {
	uvec3 q = uvec3(ivec3(p)) * uvec3(1597334673U, 3812015801U, 2798796415U);
	q = (q.x ^ q.y ^ q.z) * uvec3(1597334673U, 3812015801U, 2798796415U);
	return -1. + 2. * vec3(q) * (1. / 4294967295.);
}
float gradientNoise(vec3 x, float freq) {
	vec3 i = floor(x), f = fract(x);
	vec3 u = f * f * f * (f * (f * 6. - 15.) + 10.);
	float v[8];
	for (int k = 0; k < 8; k++) {
		vec3 o = vec3(k & 1, (k >> 1) & 1, (k >> 2) & 1);
		v[k] = dot(hash33(mod(i + o, freq)), f - o);
	}
	return mix(
		mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y),
		mix(mix(v[4], v[5], u.x), mix(v[6], v[7], u.x), u.y), u.z);
}
float cells(vec3 uv, float freq) {
	vec3 i = floor(uv), f = fract(uv);
	float best = 10.;
	for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
		vec3 o = vec3(x, y, z);
		vec3 d = o + hash33(mod(i + o, freq)) * .5 + .5 - f;
		best = min(best, dot(d, d));
	}
	return 1. - best;
}
float cellFbm(vec3 p, float freq) {
	return cells(p * freq, freq) * .625 + cells(p * freq * 2., freq * 2.) * .25 + cells(p * freq * 4., freq * 4.) * .125;
}
void main() {
	vec3 p = vec3(vUv, uSlice);
	float g = 0., amplitude = 1., freq = 4.;
	for (int o = 0; o < 5; o++) {
		g += amplitude * gradientNoise(p * freq, freq);
		freq *= 2.;
		amplitude *= .55;
	}
	g = mix(1., g * .5 + .5, .9);
	float w = cellFbm(p, 4.);
	float billow = clamp((g - (w - 1.)) / (2. - w) * 1. , 0., 1.);
	billow = clamp((billow - .42) / .5, 0., 1.);
	gl_FragColor = vec4(billow, clamp(cellFbm(p, 6.) * 1.15 - .1, 0., 1.), 0., 1.);
}
`;

/** Draw the noise volume on the GPU. This takes a few milliseconds. */
export function createNoise(renderer: WebGLRenderer, size: number): WebGL3DRenderTarget {
	const target = new WebGL3DRenderTarget(size, size, size, {
		format: RGBAFormat,
		type: UnsignedByteType,
		depthBuffer: false,
		minFilter: LinearFilter,
		magFilter: LinearFilter
	});
	target.texture.wrapS = target.texture.wrapT = target.texture.wrapR = RepeatWrapping;
	const uniforms = { uSlice: { value: 0 } };
	const pass = new FullscreenPass(uniforms, NOISE_FRAGMENT);
	for (let slice = 0; slice < size; slice++) {
		uniforms.uSlice.value = (slice + 0.5) / size;
		pass.render(renderer, target, slice);
	}
	renderer.setRenderTarget(null);
	pass.dispose();
	return target;
}

export const CLOUD_FRAGMENT = /* glsl */ `
${FIELD}
${CLOUD_DENSITY}
varying vec2 vUv;
uniform sampler2D uDepth;
uniform mat4 uInverseViewProjection;
uniform vec3 uCamera;
uniform vec3 uLightDir;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform float uCloudDensity;
uniform float uCloudFade;
uniform float uFog;
uniform vec4 uFlash;
uniform float uFrame;

float fogDensity(vec3 p) {
	if (uFog <= .005) return 0.;
	vec2 w = p.xz - uDrift * .6;
	float n = texture(uNoise, vec3(w.x * .55, p.y * .9 + uTime * .006, w.y * .55)).g;
	float ground = p.y - fieldAt(p.xz).r;
	float r = length(p.xz);
	float high = p.y * (1. + 2.2 * r * r) + (n - .5) * .12;
	float body = smoothstep(.34, .0, high) * smoothstep(.15, .7, n + .3 * (1. - high * 3.));
	return uFog * body * smoothstep(-.01, .03, ground) * (1. - smoothstep(.86, 1., r + (n - .5) * .2));
}

float phase(float c) {
	float g = .62;
	float forward = (1. - g * g) / pow(1. + g * g - 2. * g * c, 1.5);
	return .72 + forward * .16;
}

void main() {
	vec4 ndc = vec4(vUv * 2. - 1., 1., 1.);
	vec4 far = uInverseViewProjection * ndc;
	vec3 rd = normalize(far.xyz / far.w - uCamera);

	// The ray meets the cylinder that holds the clouds.
	float a = dot(rd.xz, rd.xz);
	float b = dot(uCamera.xz, rd.xz);
	float q = b * b - a * (dot(uCamera.xz, uCamera.xz) - 1.);
	if (q <= 0.) { gl_FragColor = vec4(0.); return; }
	q = sqrt(q);
	float t0 = (-b - q) / a;
	float t1 = (-b + q) / a;
	float bottom = uFog > .005 ? 0. : uCloudBase;
	float top = uCoverage > .01 ? uCloudTop : .34;
	float y0 = (bottom - uCamera.y) / rd.y;
	float y1 = (top - uCamera.y) / rd.y;
	t0 = max(max(t0, min(y0, y1)), 0.);
	t1 = min(t1, max(y0, y1));

	float z = texture2D(uDepth, vUv).r;
	if (z < 1.) {
		vec4 hit = uInverseViewProjection * vec4(vUv * 2. - 1., z * 2. - 1., 1.);
		t1 = min(t1, distance(hit.xyz / hit.w, uCamera));
	}
	if (t1 <= t0) { gl_FragColor = vec4(0.); return; }

	float stride = (t1 - t0) / float(CLOUD_STEPS);
	float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uFrame * .618034);
	float t = t0 + stride * jitter;
	float scatter = phase(dot(rd, uLightDir));
	vec3 light = normalize(vec3(uLightDir.x, max(uLightDir.y, .12), uLightDir.z));
	vec3 sum = vec3(0.);
	float through = 1.;
	for (int i = 0; i < CLOUD_STEPS; i++) {
		vec3 p = uCamera + rd * t;
		float d = cloudDensity(p, true) * uCloudFade;
		float fog = fogDensity(p);
		float extinction = d * uCloudDensity + fog * 8.;
		if (extinction > .01) {
			float depth = 0.;
			float s = .018;
			for (int k = 0; k < LIGHT_STEPS; k++) {
				depth += cloudDensity(p + light * s, false) * s;
				s *= 1.9;
			}
			float h = clamp((p.y - uCloudBase) / (uCloudTop - uCloudBase), 0., 1.);
			float beam = exp(-depth * 42.) * .8 + exp(-depth * 9.) * .3;
			float powder = 1. - .55 * exp(-d * 7.);
			vec3 colour = uCloudLit * beam * powder * scatter + uCloudShade * (.62 + .5 * h);
			colour = mix(colour, uCloudShade * 1.05 + uCloudLit * .28, fog * 8. / extinction);
			vec3 toFlash = p - uFlash.xyz;
			colour += vec3(.72, .8, 1.) * uFlash.w * exp(-dot(toFlash, toFlash) * 14.);
			float step = exp(-extinction * stride);
			sum += through * (1. - step) * colour;
			through *= step;
			if (through < .02) { through = 0.; break; }
		}
		t += stride;
	}
	gl_FragColor = vec4(sum, 1. - through);
}
`;

// Lay the clouds over the scene. The clouds have fewer pixels than the
// scene, so nine taps make them soft.
export const COMPOSITE_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uClouds;
uniform vec2 uCloudTexel;
uniform vec4 uFlash;
void main() {
	vec4 clouds = texture2D(uClouds, vUv) * .25;
	for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
		if (x == 0 && y == 0) continue;
		float weight = (x == 0 || y == 0) ? .125 : .0625;
		clouds += texture2D(uClouds, vUv + vec2(x, y) * uCloudTexel) * weight;
	}
	vec3 colour = texture2D(uScene, vUv).rgb * (1. - clouds.a) + clouds.rgb;
	colour += vec3(.5, .58, .8) * uFlash.w * .035;
	// Roll off the highlights only. The page and the canvas share the sky colours.
	colour = mix(colour, 1. - exp(-(colour - .8) * 5.) * .2, step(.8, colour));
	gl_FragColor = vec4(colour, 1.);
	#include <colorspace_fragment>
	float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
	gl_FragColor.rgb += (dither - .5) / 255.;
}
`;
